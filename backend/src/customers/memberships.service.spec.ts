import { ClsService } from 'nestjs-cls';
import { PrismaService } from '../prisma/prisma.service';
import { TenantPrismaService } from '../common/tenancy/tenant-prisma.service';
import { CLS_KEY_BUSINESS_ID } from '../common/tenancy/tenant.constants';
import { MembershipsService } from './memberships.service';
import { ModuleRef } from '@nestjs/core';
import { BillingService } from '../billing/billing.service';
import { AppException } from '../common/filters/app.exception';

class FakeClsService {
  private store: Record<string, unknown> = {};
  get<T>(key: string): T {
    return this.store[key] as T;
  }
  set(key: string, value: unknown) {
    this.store[key] = value;
  }
}

describe('MembershipsService (UPD-BE-025)', () => {
  let prisma: PrismaService;
  let membershipsService: MembershipsService;
  let businessId: string;
  let customerId: string;
  const billing = {
    createSubscriptionCheckout: jest.fn(),
    cancelSubscription: jest.fn(),
  };
  // Payments & Billing (resolved lazily by the service) — online memberships bill on the
  // business's own connected Stripe account through it.
  const recurring = {
    startMembershipCheckout: jest.fn(),
    cancelMembershipSubscription: jest.fn(),
    recordCashRenewal: jest.fn(),
  };
  const moduleRef = { get: () => recurring };

  beforeAll(async () => {
    prisma = new PrismaService();
    await prisma.$connect();

    const cls = new FakeClsService();
    const tenantPrisma = new TenantPrismaService(
      prisma,
      cls as unknown as ClsService,
    );
    membershipsService = new MembershipsService(
      tenantPrisma,
      billing as unknown as BillingService,
      moduleRef as unknown as ModuleRef,
    );

    const business = await prisma.business.create({
      data: {
        name: 'Memberships Test Biz',
        slug: `memberships-test-${Date.now()}`,
      },
    });
    businessId = business.id;
    cls.set(CLS_KEY_BUSINESS_ID, businessId);

    const customer = await prisma.customer.create({
      data: { businessId, phone: `+1${Date.now()}`, name: 'Member Customer' },
    });
    customerId = customer.id;
  });

  afterEach(() => {
    billing.createSubscriptionCheckout.mockReset();
    billing.cancelSubscription.mockReset();
    recurring.startMembershipCheckout.mockReset();
    recurring.cancelMembershipSubscription.mockReset();
    recurring.recordCashRenewal.mockReset();
  });

  afterAll(async () => {
    await prisma.membership.deleteMany({ where: { businessId } });
    await prisma.membershipPlan.deleteMany({ where: { businessId } });
    await prisma.customer.deleteMany({ where: { businessId } });
    await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS=0');
      await tx.business.delete({ where: { id: businessId } });
      await tx.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS=1');
    });
    await prisma.$disconnect();
  });

  it('a cash membership is created active immediately, with no gateway call', async () => {
    const plan = await membershipsService.createPlan({
      name: 'Gym Basic',
      price: 30,
    });

    const result = await membershipsService.create(businessId, {
      customerId,
      planId: plan.id,
      method: 'cash',
    });

    expect(result.membership.status).toBe('active');
    expect(result.checkoutUrl).toBeNull();
    expect(billing.createSubscriptionCheckout).not.toHaveBeenCalled();
    // Membership depth fix (UPD-INT-007) — a real due date, ~1 month out for a monthly plan,
    // not left null forever (there's no gateway to auto-charge cash, so this is what makes
    // "charges on schedule" real for it, via the expiry job).
    expect(result.membership.currentPeriodEnd).not.toBeNull();
    const daysUntilDue =
      (result.membership.currentPeriodEnd!.getTime() - Date.now()) /
      (24 * 60 * 60 * 1000);
    expect(daysUntilDue).toBeGreaterThan(25);
    expect(daysUntilDue).toBeLessThan(32);
  });

  it('does not create a new membership for an erased customer', async () => {
    const plan = await membershipsService.createPlan({
      name: 'Erased Customer Plan',
      price: 30,
    });
    const erased = await prisma.customer.create({
      data: {
        businessId,
        phone: `+1${Date.now()}77`,
        name: 'Membership Erasure Test',
      },
    });
    await prisma.customer.update({
      where: { id: erased.id },
      data: { name: 'Erased Customer', phone: `erased-${erased.id}` },
    });

    await expect(
      membershipsService.create(businessId, {
        customerId: erased.id,
        planId: plan.id,
        method: 'cash',
      }),
    ).rejects.toThrow('Customer not found');
    expect(
      await prisma.membership.count({
        where: { businessId, customerId: erased.id },
      }),
    ).toBe(0);
  });

  it('an online membership with no connected payment provider fails cleanly and leaves nothing pending', async () => {
    recurring.startMembershipCheckout.mockRejectedValue(
      new AppException('PAYMENT_PROVIDER_REQUIRED', 'Connect Stripe', 422),
    );
    const plan = await membershipsService.createPlan({
      name: 'No Provider Plan',
      price: 40,
    });

    await expect(
      membershipsService.create(businessId, {
        customerId,
        planId: plan.id,
        method: 'online',
        successUrl: 'https://example.com/ok',
        cancelUrl: 'https://example.com/cancel',
      }),
    ).rejects.toBeInstanceOf(AppException);
    expect(billing.createSubscriptionCheckout).not.toHaveBeenCalled();
    expect(await prisma.membership.count({ where: { planId: plan.id } })).toBe(
      0,
    );
  });

  it('an online membership opens checkout on the business’s own Stripe account (never the platform key) and lands pending', async () => {
    recurring.startMembershipCheckout.mockResolvedValue(
      'https://checkout.stripe.com/session/abc',
    );
    const plan = await membershipsService.createPlan({
      name: 'Stripe Plan',
      price: 50,
    });

    const result = await membershipsService.create(businessId, {
      customerId,
      planId: plan.id,
      method: 'online',
      successUrl: 'https://example.com/ok',
      cancelUrl: 'https://example.com/cancel',
    });

    expect(result.membership.status).toBe('pending');
    expect(result.checkoutUrl).toBe('https://checkout.stripe.com/session/abc');
    expect(billing.createSubscriptionCheckout).not.toHaveBeenCalled();
    const [m, p] = recurring.startMembershipCheckout.mock.calls[0] as [
      { id: string },
      { id: string },
    ];
    expect(m.id).toBe(result.membership.id);
    expect(p.id).toBe(plan.id);
  });

  it('activate() moves a pending membership to active, and rejects doing it twice', async () => {
    recurring.startMembershipCheckout.mockResolvedValue(
      'https://checkout.stripe.com/session/def',
    );
    const plan = await membershipsService.createPlan({
      name: 'Activate Plan',
      price: 20,
      stripePriceId: 'price_test_456',
    });
    const { membership } = await membershipsService.create(businessId, {
      customerId,
      planId: plan.id,
      method: 'online',
      successUrl: 'https://example.com/ok',
      cancelUrl: 'https://example.com/cancel',
    });

    const activated = await membershipsService.activate(membership.id);
    expect(activated.status).toBe('active');

    await expect(
      membershipsService.activate(membership.id),
    ).rejects.toBeInstanceOf(AppException);
  });

  it('cancel() on a cash membership never calls the gateway', async () => {
    const plan = await membershipsService.createPlan({
      name: 'Cash Cancel Plan',
      price: 10,
    });
    const { membership } = await membershipsService.create(businessId, {
      customerId,
      planId: plan.id,
      method: 'cash',
    });

    const cancelled = await membershipsService.cancel(membership.id);
    expect(cancelled.status).toBe('cancelled');
    expect(billing.cancelSubscription).not.toHaveBeenCalled();
  });

  it('cancel() of a legacy platform-billed membership does not flip local status if the real Stripe cancellation fails', async () => {
    recurring.cancelMembershipSubscription.mockResolvedValue('legacy');
    billing.cancelSubscription.mockRejectedValue(new Error('Stripe down'));
    await prisma.membershipPlan.create({
      data: {
        businessId,
        name: 'Failing Cancel Plan',
        price: 15,
        stripePriceId: 'price_x',
      },
    });
    const membership = await prisma.membership.create({
      data: {
        businessId,
        planId: (
          await prisma.membershipPlan.findFirstOrThrow({
            where: { name: 'Failing Cancel Plan' },
          })
        ).id,
        customerId,
        status: 'active',
        method: 'online',
        stripeSubscriptionId: 'sub_real_123',
      },
    });

    await expect(membershipsService.cancel(membership.id)).rejects.toThrow(
      'Stripe down',
    );

    const stillActive = await prisma.membership.findUniqueOrThrow({
      where: { id: membership.id },
    });
    expect(stillActive.status).toBe('active');
  });

  it('rejects cancelling an already-cancelled membership', async () => {
    const plan = await membershipsService.createPlan({
      name: 'Double Cancel Plan',
      price: 10,
    });
    const { membership } = await membershipsService.create(businessId, {
      customerId,
      planId: plan.id,
      method: 'cash',
    });
    await membershipsService.cancel(membership.id);

    await expect(
      membershipsService.cancel(membership.id),
    ).rejects.toBeInstanceOf(AppException);
  });

  describe('renewCash() (Membership depth fix, UPD-INT-007)', () => {
    it('extends the real due date by one real interval from the current period end', async () => {
      const plan = await membershipsService.createPlan({
        name: 'Renew Plan',
        price: 25,
      });
      const { membership } = await membershipsService.create(businessId, {
        customerId,
        planId: plan.id,
        method: 'cash',
      });
      const before = membership.currentPeriodEnd!;

      const renewed = await membershipsService.renewCash(membership.id);
      expect(renewed.status).toBe('active');
      expect(renewed.currentPeriodEnd!.getTime()).toBeGreaterThan(
        before.getTime(),
      );
      expect(recurring.recordCashRenewal).toHaveBeenCalledWith(
        membership.id,
        renewed.currentPeriodEnd,
      );
      const gapDays =
        (renewed.currentPeriodEnd!.getTime() - before.getTime()) /
        (24 * 60 * 60 * 1000);
      expect(gapDays).toBeGreaterThan(25);
      expect(gapDays).toBeLessThan(32);
    });

    it('reactivates an already-expired cash membership on a late renewal, counted from today', async () => {
      const plan = await membershipsService.createPlan({
        name: 'Late Renew Plan',
        price: 25,
      });
      const membership = await prisma.membership.create({
        data: {
          businessId,
          planId: plan.id,
          customerId,
          status: 'expired',
          method: 'cash',
          currentPeriodEnd: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000),
        },
      });

      const renewed = await membershipsService.renewCash(membership.id);
      expect(renewed.status).toBe('active');
      expect(renewed.currentPeriodEnd!.getTime()).toBeGreaterThan(Date.now());
    });

    it('rejects renewing an online membership (it renews automatically via Stripe)', async () => {
      const plan = await membershipsService.createPlan({
        name: 'Online Renew Plan',
        price: 25,
        stripePriceId: 'price_renew_test',
      });
      recurring.startMembershipCheckout.mockResolvedValue(
        'https://checkout.stripe.com/session/renew',
      );
      const { membership } = await membershipsService.create(businessId, {
        customerId,
        planId: plan.id,
        method: 'online',
        successUrl: 'https://example.com/ok',
        cancelUrl: 'https://example.com/cancel',
      });

      await expect(
        membershipsService.renewCash(membership.id),
      ).rejects.toBeInstanceOf(AppException);
    });

    it('rejects renewing a cancelled membership', async () => {
      const plan = await membershipsService.createPlan({
        name: 'Cancelled Renew Plan',
        price: 25,
      });
      const { membership } = await membershipsService.create(businessId, {
        customerId,
        planId: plan.id,
        method: 'cash',
      });
      await membershipsService.cancel(membership.id);

      await expect(
        membershipsService.renewCash(membership.id),
      ).rejects.toBeInstanceOf(AppException);
    });
  });
});
