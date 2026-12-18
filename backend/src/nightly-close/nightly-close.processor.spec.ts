import { Job, Queue } from 'bullmq';
import { NightlyCloseProcessor } from './nightly-close.processor';
import { NightlyCloseService } from './nightly-close.service';
import { PrismaService } from '../prisma/prisma.service';

describe('NightlyCloseProcessor tick (gate 16)', () => {
  const realNow = Date.now;
  afterEach(() => {
    Date.now = realNow;
    jest.useRealTimers();
  });

  function build(logs: { businessId: string; closeDate: Date }[]) {
    const queue = { add: jest.fn().mockResolvedValue(undefined) };
    const prisma = {
      business: {
        findMany: jest.fn().mockResolvedValue([
          { id: 'ny', timezone: 'America/New_York', nightlyCloseTime: '21:00' },
          { id: 'utc', timezone: 'UTC', nightlyCloseTime: '22:00' },
        ]),
      },
      nightlyCloseLog: { findMany: jest.fn().mockResolvedValue(logs) },
    };
    const service = { composeAndSend: jest.fn().mockResolvedValue(undefined) };
    const processor = new NightlyCloseProcessor(
      queue as unknown as Queue,
      prisma as unknown as PrismaService,
      service as unknown as NightlyCloseService,
    );
    return { processor, queue, service, prisma };
  }

  it('queues each business for its own local day with retries and a per-day job id', async () => {
    jest.useFakeTimers({ now: new Date('2026-12-18T02:00:00.000Z') });
    const { processor, queue } = build([]);
    await processor.process({ name: 'tick', data: {} } as Job);

    expect(queue.add).toHaveBeenCalledTimes(1); // utc is at 02:00, not its 22:00 slot
    const [name, data, opts] = queue.add.mock.calls[0] as [
      string,
      unknown,
      { jobId: string; attempts: number; backoff: unknown },
    ];
    expect(name).toBe('run');
    expect(data).toEqual({ businessId: 'ny', closeDate: '2026-12-17' });
    expect(opts.jobId).toBe('nightly-close-run-ny-2026-12-17');
    expect(opts.attempts).toBe(3);
    expect(opts.backoff).toMatchObject({ type: 'exponential' });
  });

  it('catches up a missed slot but skips a night already logged', async () => {
    jest.useFakeTimers({ now: new Date('2026-12-17T23:00:00.000Z') }); // utc 23:00, ny 18:00
    const fresh = build([]);
    await fresh.processor.process({ name: 'tick', data: {} } as Job);
    expect(fresh.queue.add).toHaveBeenCalledWith(
      'run',
      { businessId: 'utc', closeDate: '2026-12-17' },
      expect.objectContaining({ jobId: 'nightly-close-run-utc-2026-12-17' }),
    );

    const logged = build([
      { businessId: 'utc', closeDate: new Date('2026-12-17T00:00:00.000Z') },
    ]);
    await logged.processor.process({ name: 'tick', data: {} } as Job);
    expect(logged.queue.add).not.toHaveBeenCalled();
  });

  it('limits the scheduled close to the listed test businesses when the allowlist is set', async () => {
    const saved = process.env.NIGHTLY_CLOSE_ONLY_BUSINESS_IDS;
    process.env.NIGHTLY_CLOSE_ONLY_BUSINESS_IDS = ' test-biz , ';
    try {
      const { processor, prisma } = build([]);
      await processor.process({ name: 'tick', data: {} } as Job);
      expect(prisma.business.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: { in: ['test-biz'] } } }),
      );
    } finally {
      if (saved === undefined)
        delete process.env.NIGHTLY_CLOSE_ONLY_BUSINESS_IDS;
      else process.env.NIGHTLY_CLOSE_ONLY_BUSINESS_IDS = saved;
    }
  });

  it('scans every business when the allowlist is unset', async () => {
    const saved = process.env.NIGHTLY_CLOSE_ONLY_BUSINESS_IDS;
    delete process.env.NIGHTLY_CLOSE_ONLY_BUSINESS_IDS;
    try {
      const { processor, prisma } = build([]);
      await processor.process({ name: 'tick', data: {} } as Job);
      expect(prisma.business.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: undefined }),
      );
    } finally {
      if (saved !== undefined)
        process.env.NIGHTLY_CLOSE_ONLY_BUSINESS_IDS = saved;
    }
  });

  it('a run job sends the queued local day as a scheduled close', async () => {
    const { processor, service } = build([]);
    await processor.process({
      name: 'run',
      data: { businessId: 'ny', closeDate: '2026-12-17' },
    } as Job);
    expect(service.composeAndSend).toHaveBeenCalledWith(
      'ny',
      new Date('2026-12-17T00:00:00.000Z'),
      { scheduled: true },
    );
  });
});
