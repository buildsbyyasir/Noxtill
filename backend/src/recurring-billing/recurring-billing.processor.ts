import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { ClsService } from 'nestjs-cls';
import {
  CommerceSubscriptionStatus,
  RecurringInvoiceStatus,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CLS_KEY_BUSINESS_ID } from '../common/tenancy/tenant.constants';
import { CommerceSubscriptionsService } from '../commerce/commerce-subscriptions.service';
import { RecurringInvoicesService } from './recurring-invoices.service';
import { RECURRING_BILLING_QUEUE } from './recurring-billing.constants';

/**
 * Issues due recurring invoices and renews due product subscriptions for every business. Each
 * business runs in its own tenant context; one business failing never stops the others.
 */
@Processor(RECURRING_BILLING_QUEUE)
export class RecurringBillingProcessor extends WorkerHost {
  private readonly logger = new Logger(RecurringBillingProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly cls: ClsService,
    private readonly recurringInvoices: RecurringInvoicesService,
    private readonly subscriptions: CommerceSubscriptionsService,
  ) {
    super();
  }

  async process(job: Job<{ now?: string }>): Promise<void> {
    if (job.name !== 'tick') return;
    await this.runTick(job.data?.now ? new Date(job.data.now) : new Date());
  }

  async runTick(now = new Date()) {
    // A day ahead of UTC covers every time zone; the service re-checks against each local date.
    const horizon = new Date(now.getTime() + 36 * 3_600_000);
    const invoiceBusinesses = await this.prisma.recurringInvoice.findMany({
      where: {
        status: RecurringInvoiceStatus.active,
        nextRunDate: { lte: horizon },
      },
      select: { businessId: true },
      distinct: ['businessId'],
    });
    const subscriptionBusinesses =
      await this.prisma.commerceSubscription.findMany({
        where: {
          status: CommerceSubscriptionStatus.active,
          nextRenewalAt: { lte: now },
        },
        select: { businessId: true },
        distinct: ['businessId'],
      });
    let invoicesIssued = 0;
    let renewals = 0;
    for (const { businessId } of invoiceBusinesses) {
      try {
        const result = await this.cls.run(async () => {
          this.cls.set(CLS_KEY_BUSINESS_ID, businessId);
          return this.recurringInvoices.issueAllDue(businessId, null, now);
        });
        invoicesIssued += result.invoicesIssued;
      } catch (error) {
        this.logger.warn(
          `Recurring invoices failed for ${businessId}: ${(error as Error).message}`,
        );
      }
    }
    for (const { businessId } of subscriptionBusinesses) {
      try {
        const result = await this.cls.run(async () => {
          this.cls.set(CLS_KEY_BUSINESS_ID, businessId);
          return this.subscriptions.processDueRenewals(businessId, null);
        });
        renewals += result.processed;
      } catch (error) {
        // A paused commerce business refuses renewals on purpose; that is not a failure.
        this.logger.warn(
          `Subscription renewals skipped for ${businessId}: ${(error as Error).message}`,
        );
      }
    }
    return { invoicesIssued, renewals };
  }
}
