import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { RECURRING_BILLING_QUEUE } from './recurring-billing.constants';

/**
 * Hourly tick so each business's invoices go out on its own local date, whatever its time zone.
 * Issuing is idempotent (one run row per template and period), so extra ticks are harmless.
 */
@Injectable()
export class RecurringBillingScheduler implements OnModuleInit {
  private readonly logger = new Logger(RecurringBillingScheduler.name);

  constructor(
    @InjectQueue(RECURRING_BILLING_QUEUE) private readonly queue: Queue,
  ) {}

  onModuleInit() {
    this.queue
      .add(
        'tick',
        {},
        {
          repeat: { pattern: '7 * * * *' },
          jobId: 'recurring-billing-hourly-tick',
        },
      )
      .catch((error: Error) =>
        this.logger.error(
          `Failed to register recurring billing tick: ${error.message}`,
        ),
      );
  }
}
