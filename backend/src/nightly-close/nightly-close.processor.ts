import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { InjectQueue } from '@nestjs/bullmq';
import { Job, Queue } from 'bullmq';
import { Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { NightlyCloseService } from './nightly-close.service';
import { NIGHTLY_CLOSE_QUEUE } from './nightly-close.constants';
import {
  decideClose,
  scheduledBusinessFilter,
} from './nightly-close-schedule.util';

interface NightlyCloseJobData {
  businessId?: string;
  /** The business's own calendar day being closed, `YYYY-MM-DD` (absent on jobs queued before this field existed). */
  closeDate?: string;
}

/** A failed delivery is retried by the queue: 3 tries, 2 / 4 minutes apart. */
const RUN_JOB_OPTIONS = {
  attempts: 3,
  backoff: { type: 'exponential' as const, delay: 2 * 60 * 1000 },
  removeOnComplete: { age: 30 * 24 * 3600 },
  removeOnFail: { age: 30 * 24 * 3600 },
};

/**
 * Hourly tick (spec §3.2): scans every business and enqueues a per-business
 * `run` job for the ones whose local time matches their configured
 * nightly_close_time. The `run` job is idempotency-keyed per business per
 * day so a duplicate tick can never double-send.
 */
@Processor(NIGHTLY_CLOSE_QUEUE)
export class NightlyCloseProcessor extends WorkerHost {
  private readonly logger = new Logger(NightlyCloseProcessor.name);

  constructor(
    @InjectQueue(NIGHTLY_CLOSE_QUEUE)
    private readonly queue: Queue<NightlyCloseJobData>,
    private readonly prisma: PrismaService,
    private readonly nightlyClose: NightlyCloseService,
  ) {
    super();
  }

  async process(job: Job<NightlyCloseJobData>): Promise<void> {
    if (job.name === 'tick') {
      return this.handleTick();
    }
    if (job.name === 'run' && job.data.businessId) {
      return this.nightlyClose.composeAndSend(
        job.data.businessId,
        job.data.closeDate
          ? new Date(`${job.data.closeDate}T00:00:00.000Z`)
          : undefined,
        { scheduled: true },
      );
    }
  }

  private async handleTick(): Promise<void> {
    const only = scheduledBusinessFilter(
      process.env.NIGHTLY_CLOSE_ONLY_BUSINESS_IDS,
    );
    const businesses = await this.prisma.business.findMany({
      where: only ? { id: { in: [...only] } } : undefined,
      select: { id: true, timezone: true, nightlyCloseTime: true },
    });

    const now = new Date();
    // Rows logged in the last two days, keyed by business — enough to know whether tonight's
    // close was already delivered (or attempted) for any timezone.
    const recentLogs = await this.prisma.nightlyCloseLog.findMany({
      where: {
        closeDate: { gte: new Date(now.getTime() - 2 * 24 * 3600 * 1000) },
      },
      select: { businessId: true, closeDate: true },
    });
    const delivered = new Map<string, Set<string>>();
    for (const log of recentLogs) {
      const dates = delivered.get(log.businessId) ?? new Set<string>();
      dates.add(log.closeDate.toISOString().slice(0, 10));
      delivered.set(log.businessId, dates);
    }

    let queued = 0;
    for (const business of businesses) {
      const decision = decideClose({
        timezone: business.timezone,
        nightlyCloseTime: business.nightlyCloseTime,
        now,
        deliveredDates: delivered.get(business.id) ?? new Set(),
      });
      if (decision.action === 'skip') continue;

      // One job per business per local day: a duplicate tick, or a catch-up after the on-time
      // job, can never double-send.
      await this.queue.add(
        'run',
        { businessId: business.id, closeDate: decision.closeDate },
        {
          ...RUN_JOB_OPTIONS,
          jobId: `nightly-close-run-${business.id}-${decision.closeDate}`,
        },
      );
      queued += 1;
      if (decision.reason === 'catch_up') {
        this.logger.warn(
          `Nightly close for business ${business.id} (${decision.closeDate}) missed its slot; queued as a catch-up`,
        );
      }
    }

    this.logger.debug(
      `Nightly close tick evaluated ${businesses.length} business(es), queued ${queued}`,
    );
  }

  // An unlistened 'error' event on the underlying Worker's connection (e.g.
  // Redis over quota) throws and crashes the whole process, not just this worker.
  @OnWorkerEvent('error')
  onError(error: Error) {
    this.logger.warn(`Nightly close worker connection error: ${error.message}`);
  }
}
