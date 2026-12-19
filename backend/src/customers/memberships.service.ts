import { HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { TenantPrismaService } from '../common/tenancy/tenant-prisma.service';
import { AppException } from '../common/filters/app.exception';
import { ModuleRef } from '@nestjs/core';
import { BillingService } from '../billing/billing.service';
import { PayRecurringService } from '../payments/pay-recurring.service';
import { CreateMembershipPlanDto } from './dto/create-membership-plan.dto';
import { CreateMembershipDto } from './dto/create-membership.dto';
import { MEMBERSHIP_ERROR_CODES } from './memberships.constants';
import { MembershipStatus, Prisma } from '@prisma/client';

/** Membership depth fix (UPD-INT-007) — real interval math shared by cash enrollment and renewal. */
function nextPeriodEnd(from: Date, interval: 'monthly' | 'yearly'): Date {
  const next = new Date(from);
  if (interval === 'yearly') next.setFullYear(next.getFullYear() + 1);
  else next.setMonth(next.getMonth() + 1);
  return next;
}

/**
 * Membership plans (UPD-BE-025) — a customer-level recurring subscription, separate from the
 * business's own Stripe billing plan. `method: 'cash'` memberships are real and immediate (the
 * business collects payment manually each period, same trust level as CashRegister elsewhere) —
 * "charges on schedule" for cash means a real `currentPeriodEnd` due date plus a real lapse job
 * (`CrmJobsProcessor.runMembershipExpiry`) and a real `renewCash()` action, since there's no
 * gateway to auto-charge cash. `method: 'online'` memberships create a real Stripe subscription
 * Checkout session on the business's OWN connected Stripe account (Payments & Billing); its
 * Connect webhook (`/webhooks/stripe-connect`) activates it and keeps `currentPeriodEnd` in sync
 * on every renewal. Memberships created earlier on the platform account still renew through
 * `/webhooks/stripe` (legacy). `POST /memberships/:id/activate` still exists as a manual
 * fallback for a business without webhooks configured.
 */
@Injectable()
export class MembershipsService {
  constructor(
    private readonly tenantPrisma: TenantPrismaService,
    private readonly billing: BillingService,
    private readonly moduleRef: ModuleRef,
  ) {}

  /** Payments & Billing runs online memberships on the business's own Stripe account (resolved lazily). */
  private recurring(): PayRecurringService | null {
    try {
      return this.moduleRef.get(PayRecurringService, { strict: false });
    } catch {
      return null;
    }
  }

  createPlan(dto: CreateMembershipPlanDto) {
    return this.tenantPrisma.client.membershipPlan.create({
      data: {
        name: dto.name,
        price: dto.price,
        interval: dto.interval,
        benefits: dto.benefits,
        stripePriceId: dto.stripePriceId,
      } as Prisma.MembershipPlanUncheckedCreateInput,
    });
  }

  listPlans() {
    return this.tenantPrisma.client.membershipPlan.findMany({
      orderBy: { createdAt: 'desc' },
    });
  }

  async create(businessId: string, dto: CreateMembershipDto) {
    const plan = await this.findPlan(dto.planId);
    const customer = await this.tenantPrisma.client.customer.findUnique({
      where: { id: dto.customerId },
    });
    if (!customer) {
      throw new NotFoundException('Customer not found');
    }
    // LEDGER L6: one live membership per customer and plan (MRR used to count both).
    const live = await this.tenantPrisma.client.membership.findFirst({
      where: {
        customerId: dto.customerId,
        planId: dto.planId,
        status: { in: [MembershipStatus.active, MembershipStatus.pending] },
      },
      select: { id: true },
    });
    if (live) {
      throw new AppException(
        MEMBERSHIP_ERROR_CODES.ALREADY_MEMBER,
        'This customer already has this membership',
        HttpStatus.CONFLICT,
      );
    }

    if (dto.method === 'cash') {
      // Membership depth fix (UPD-INT-007) — cash memberships have no gateway to auto-charge,
      // so "charges on schedule" for them means an honest renewal-due date, real enough to drive
      // a real lapse job (`MembershipRenewalProcessor`), rather than staying "active" forever
      // with zero indication a renewal payment was ever due.
      const membership = await this.tenantPrisma.client.membership.create({
        data: {
          businessId,
          planId: dto.planId,
          customerId: dto.customerId,
          status: MembershipStatus.active,
          method: 'cash',
          currentPeriodEnd: nextPeriodEnd(new Date(), plan.interval),
        },
      });
      // LEDGER L4: the first period's cash, taken at the counter, is a real payment too (only
      // renewals used to reach Payments and the ledger). Best-effort, as for renewCash.
      try {
        await this.recurring()?.recordCashRenewal(
          membership.id,
          membership.currentPeriodEnd,
        );
      } catch {
        // the projector picks it up on the next run
      }
      return { membership, checkoutUrl: null as string | null };
    }

    if (!dto.successUrl || !dto.cancelUrl) {
      throw new AppException(
        MEMBERSHIP_ERROR_CODES.ONLINE_NOT_CONFIGURED,
        'successUrl and cancelUrl are required for an online membership',
        HttpStatus.BAD_REQUEST,
      );
    }
    const recurring = this.recurring();
    if (!recurring) {
      throw new AppException(
        MEMBERSHIP_ERROR_CODES.ONLINE_NOT_CONFIGURED,
        'Online memberships need Payments & Billing — use cash for now',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }

    // Online memberships bill on the business's OWN connected Stripe account (Payments &
    // Billing creates the product/price/customer there) — never on Noxtill's platform account.
    const membership = await this.tenantPrisma.client.membership.create({
      data: {
        businessId,
        planId: dto.planId,
        customerId: dto.customerId,
        status: MembershipStatus.pending,
        method: 'online',
      },
    });
    try {
      const url = await recurring.startMembershipCheckout(
        membership,
        plan,
        {
          id: customer.id,
          name: customer.name,
          email: customer.email,
          phone: customer.phone,
        },
        dto.successUrl,
        dto.cancelUrl,
      );
      return { membership, checkoutUrl: url };
    } catch (e) {
      // No half-created pending membership when there is no provider to collect it.
      await this.tenantPrisma.client.membership.delete({
        where: { id: membership.id },
      });
      throw e;
    }
  }

  listMemberships(customerId?: string) {
    return this.tenantPrisma.client.membership.findMany({
      where: { customerId },
      orderBy: { createdAt: 'desc' },
      include: { plan: true, customer: true },
    });
  }

  async activate(id: string) {
    const membership = await this.findMembership(id);
    if (membership.status !== MembershipStatus.pending) {
      throw new AppException(
        MEMBERSHIP_ERROR_CODES.ALREADY_TERMINAL,
        `Membership is "${membership.status}", expected "pending"`,
        HttpStatus.CONFLICT,
      );
    }
    return this.tenantPrisma.client.membership.update({
      where: { id },
      data: { status: MembershipStatus.active },
    });
  }

  /** Membership depth fix — a cash membership's real renewal action: staff collects the next
   * period's cash payment and records it here, extending the real due date. Also reactivates a
   * membership the expiry job already lapsed, since a late cash payment still counts. */
  async renewCash(id: string) {
    const membership = await this.tenantPrisma.client.membership.findUnique({
      where: { id },
      include: { plan: true },
    });
    if (!membership) {
      throw new NotFoundException('Membership not found');
    }
    if (membership.method !== 'cash') {
      throw new AppException(
        MEMBERSHIP_ERROR_CODES.ALREADY_TERMINAL,
        'Only a cash membership can be renewed this way — an online membership renews automatically via Stripe',
        HttpStatus.BAD_REQUEST,
      );
    }
    if (membership.status === MembershipStatus.cancelled) {
      throw new AppException(
        MEMBERSHIP_ERROR_CODES.ALREADY_TERMINAL,
        'This membership was cancelled and cannot be renewed',
        HttpStatus.CONFLICT,
      );
    }

    const renewFrom =
      membership.currentPeriodEnd && membership.currentPeriodEnd > new Date()
        ? membership.currentPeriodEnd
        : new Date();

    const renewed = await this.tenantPrisma.client.membership.update({
      where: { id },
      data: {
        status: MembershipStatus.active,
        currentPeriodEnd: nextPeriodEnd(renewFrom, membership.plan.interval),
      },
    });
    // The cash collected at the counter is a real payment in the payment ledger (best-effort).
    try {
      await this.recurring()?.recordCashRenewal(id, renewed.currentPeriodEnd);
    } catch {
      // the projector picks it up on the next run
    }
    return renewed;
  }

  async cancel(id: string) {
    const membership = await this.findMembership(id);
    if (
      membership.status === MembershipStatus.cancelled ||
      membership.status === MembershipStatus.expired
    ) {
      throw new AppException(
        MEMBERSHIP_ERROR_CODES.ALREADY_TERMINAL,
        `Membership is already "${membership.status}"`,
        HttpStatus.CONFLICT,
      );
    }

    // Real Stripe cancellation, not swallowed — if this throws, the membership stays as-is
    // rather than the local status silently drifting from what Stripe still thinks is active.
    if (membership.stripeSubscriptionId) {
      const where =
        (await this.recurring()?.cancelMembershipSubscription(id)) ?? 'legacy';
      // Memberships created before the business's own Stripe connection live on the platform account.
      if (where !== 'connected')
        await this.billing.cancelSubscription(membership.stripeSubscriptionId);
    }

    return this.tenantPrisma.client.membership.update({
      where: { id },
      data: { status: MembershipStatus.cancelled },
    });
  }

  private async findPlan(id: string) {
    const plan = await this.tenantPrisma.client.membershipPlan.findUnique({
      where: { id },
    });
    if (!plan) {
      throw new AppException(
        MEMBERSHIP_ERROR_CODES.PLAN_NOT_FOUND,
        'Membership plan not found',
        HttpStatus.NOT_FOUND,
      );
    }
    return plan;
  }

  private async findMembership(id: string) {
    const membership = await this.tenantPrisma.client.membership.findUnique({
      where: { id },
    });
    if (!membership) {
      throw new NotFoundException('Membership not found');
    }
    return membership;
  }
}
