import { ClsService } from 'nestjs-cls';
import { HttpException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { TenantPrismaService } from '../common/tenancy/tenant-prisma.service';
import { CLS_KEY_BUSINESS_ID } from '../common/tenancy/tenant.constants';
import { ReviewRequestsService } from '../reviews/review-requests.service';
import { ActivityService } from '../activity/activity.service';
import { SendGateService } from '../messaging/send-gate.service';
import { WaitlistService } from './waitlist.service';
import { DepositsService } from './deposits.service';
import { AppointmentsService } from './appointments.service';
import {
  AppointmentSeriesService,
  SERIES_ERROR_CODES,
} from './appointment-series.service';
import { toWallClock } from './recurrence.util';

class FakeClsService {
  private store: Record<string, unknown> = {};
  get<T>(key: string): T {
    return this.store[key] as T;
  }
  set(key: string, value: unknown) {
    this.store[key] = value;
  }
}

function errorCode(error: unknown): string | undefined {
  return error instanceof HttpException
    ? (error.getResponse() as { code?: string }).code
    : undefined;
}

describe('AppointmentSeriesService (LEDGER recurring appointments)', () => {
  let prisma: PrismaService;
  let series: AppointmentSeriesService;
  let businessId: string;
  let customerId: string;
  let serviceId: string;
  let staffId: string;
  let userId: string;
  const waitlist = { tryAutoOffer: jest.fn().mockResolvedValue(undefined) };

  beforeAll(async () => {
    prisma = new PrismaService();
    await prisma.$connect();
    const cls = new FakeClsService();
    const tenantPrisma = new TenantPrismaService(
      prisma,
      cls as unknown as ClsService,
    );
    const appointments = new AppointmentsService(
      tenantPrisma,
      { scheduleSend: jest.fn() } as unknown as ReviewRequestsService,
      { record: jest.fn() } as unknown as ActivityService,
      { send: jest.fn() } as unknown as SendGateService,
      waitlist as unknown as WaitlistService,
      {
        forfeitForAppointment: jest.fn(),
      } as unknown as DepositsService,
    );
    series = new AppointmentSeriesService(tenantPrisma, appointments);

    const business = await prisma.business.create({
      data: {
        name: 'Series Test Biz',
        slug: `series-test-${Date.now()}`,
        timezone: 'America/New_York',
      },
    });
    businessId = business.id;
    cls.set(CLS_KEY_BUSINESS_ID, businessId);
    customerId = (
      await prisma.customer.create({
        data: { businessId, phone: `+1${Date.now()}`, name: 'Rita' },
      })
    ).id;
    serviceId = (
      await prisma.product.create({
        data: { businessId, kind: 'service', name: 'Physio', durationMin: 60 },
      })
    ).id;
    userId = (
      await prisma.user.create({
        data: {
          name: 'Series Staffer',
          email: `series-staff-${Date.now()}@example.com`,
          passwordHash: 'x',
        },
      })
    ).id;
    staffId = (
      await prisma.businessUser.create({
        data: { businessId, userId, role: 'staff' },
      })
    ).id;
  });

  afterAll(async () => {
    await prisma.appointment.deleteMany({ where: { businessId } });
    await prisma.appointmentSeries.deleteMany({ where: { businessId } });
    await prisma.product.deleteMany({ where: { businessId } });
    await prisma.customer.deleteMany({ where: { businessId } });
    await prisma.businessUser.deleteMany({ where: { businessId } });
    await prisma.user.deleteMany({ where: { id: userId } });
    await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS=0');
      await tx.business.delete({ where: { id: businessId } });
      await tx.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS=1');
    });
    await prisma.$disconnect();
  });

  afterEach(async () => {
    await prisma.appointment.deleteMany({ where: { businessId } });
    await prisma.appointmentSeries.deleteMany({ where: { businessId } });
    waitlist.tryAutoOffer.mockClear();
  });

  const base = () => ({
    serviceId,
    staffId,
    customerId,
    // Monday 2027-01-04 10:00 New York (UTC-5)
    startsAt: '2027-01-04T15:00:00.000Z',
    frequency: 'weekly' as const,
    count: 6,
  });

  it('books every occurrence as a real appointment with series links', async () => {
    const result = await series.create(businessId, null, base());
    expect(result.booked).toBe(6);
    expect(result.skipped).toEqual([]);
    const rows = await prisma.appointment.findMany({
      where: { businessId },
      orderBy: { startsAt: 'asc' },
    });
    expect(rows).toHaveLength(6);
    expect(rows.map((r) => r.seriesIndex)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(new Set(rows.map((r) => r.bookingNo)).size).toBe(6);
    expect(rows.every((r) => r.status === 'confirmed')).toBe(true);
    expect(rows[1].startsAt.toISOString()).toBe('2027-01-11T15:00:00.000Z');
  });

  it('refuses the whole series when a date is taken, listing the clash', async () => {
    await prisma.appointment.create({
      data: {
        businessId,
        serviceId,
        customerId,
        staffUserId: staffId,
        startsAt: new Date('2027-01-18T15:30:00Z'),
        endsAt: new Date('2027-01-18T16:30:00Z'),
        status: 'confirmed',
      },
    });
    let caught: unknown;
    try {
      await series.create(businessId, null, base());
    } catch (error) {
      caught = error;
    }
    expect(errorCode(caught)).toBe(SERIES_ERROR_CODES.CONFLICTS);
    const details = (
      (caught as HttpException).getResponse() as {
        details: { conflicts: { startsAt: string }[] };
      }
    ).details;
    expect(details.conflicts.map((c) => c.startsAt)).toEqual([
      '2027-01-18T15:00:00.000Z',
    ]);
    // Nothing from the series was written.
    expect(
      await prisma.appointmentSeries.count({ where: { businessId } }),
    ).toBe(0);
    expect(await prisma.appointment.count({ where: { businessId } })).toBe(1);
  });

  it('books the free dates and reports the taken one with skipConflicts', async () => {
    await prisma.appointment.create({
      data: {
        businessId,
        serviceId,
        customerId,
        staffUserId: staffId,
        startsAt: new Date('2027-01-18T15:00:00Z'),
        endsAt: new Date('2027-01-18T16:00:00Z'),
        status: 'confirmed',
      },
    });
    const result = await series.create(businessId, null, {
      ...base(),
      skipConflicts: true,
    });
    expect(result.booked).toBe(5);
    expect(result.skipped).toHaveLength(1);
  });

  it('preview lists conflicts without booking or holding anything', async () => {
    await prisma.appointment.create({
      data: {
        businessId,
        serviceId,
        customerId,
        staffUserId: staffId,
        startsAt: new Date('2027-01-25T15:00:00Z'),
        endsAt: new Date('2027-01-25T16:00:00Z'),
        status: 'confirmed',
      },
    });
    const preview = await series.preview(businessId, base());
    expect(preview.occurrences).toHaveLength(6);
    expect(preview.conflicts).toBe(1);
    expect(await prisma.appointment.count({ where: { businessId } })).toBe(1);
  });

  it('a second series cannot double-book the same staff slots', async () => {
    await series.create(businessId, null, base());
    await expect(series.create(businessId, null, base())).rejects.toMatchObject(
      { response: { code: SERIES_ERROR_CODES.CONFLICTS } },
    );
  });

  it('two concurrent series for the same slots never both succeed', async () => {
    const results = await Promise.allSettled([
      series.create(businessId, null, base()),
      series.create(businessId, null, base()),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(await prisma.appointment.count({ where: { businessId } })).toBe(6);
  });

  it('"this" moves one occurrence and detaches it', async () => {
    const { series: created } = await series.create(businessId, null, base());
    const third = created.appointments[2];
    await series.updateOccurrence(
      businessId,
      third.id,
      { scope: 'this', startsAt: '2027-01-19T15:00:00.000Z' },
      new Date('2027-01-01T00:00:00Z'),
    );
    const moved = await prisma.appointment.findUniqueOrThrow({
      where: { id: third.id },
    });
    expect(moved.startsAt.toISOString()).toBe('2027-01-19T15:00:00.000Z');
    expect(moved.seriesDetached).toBe(true);
    const fourth = await prisma.appointment.findUniqueOrThrow({
      where: { id: created.appointments[3].id },
    });
    expect(fourth.startsAt.toISOString()).toBe('2027-01-25T15:00:00.000Z');
  });

  it('"following" splits the series and moves the rest to the new time', async () => {
    const { series: created } = await series.create(businessId, null, base());
    const fourth = created.appointments[3];
    const result = await series.updateOccurrence(
      businessId,
      fourth.id,
      { scope: 'following', startsAt: '2027-01-25T19:00:00.000Z' }, // 14:00 local
      new Date('2027-01-01T00:00:00Z'),
    );
    expect(result.moved).toBe(3);
    expect(result.series.id).not.toBe(created.id);
    expect(result.series.parentSeriesId).toBe(created.id);
    expect(result.series.appointments.map((a) => a.seriesIndex)).toEqual([
      1, 2, 3,
    ]);
    for (const appt of result.series.appointments) {
      expect(toWallClock(appt.startsAt, 'America/New_York').hour).toBe(14);
    }
    const old = await series.findOne(businessId, created.id);
    expect(old.appointments).toHaveLength(3);
    expect(old.occurrenceCount).toBe(3);
  });

  it('"all" refuses to move when any moved date would clash, changing nothing', async () => {
    const { series: created } = await series.create(businessId, null, base());
    await prisma.appointment.create({
      data: {
        businessId,
        serviceId,
        customerId,
        staffUserId: staffId,
        startsAt: new Date('2027-02-01T16:00:00Z'),
        endsAt: new Date('2027-02-01T17:00:00Z'),
        status: 'confirmed',
      },
    });
    await expect(
      series.updateOccurrence(
        businessId,
        created.appointments[0].id,
        { scope: 'all', startsAt: '2027-01-04T16:00:00.000Z' },
        new Date('2027-01-01T00:00:00Z'),
      ),
    ).rejects.toMatchObject({
      response: { code: SERIES_ERROR_CODES.CONFLICTS },
    });
    const first = await prisma.appointment.findUniqueOrThrow({
      where: { id: created.appointments[0].id },
    });
    expect(first.startsAt.toISOString()).toBe('2027-01-04T15:00:00.000Z');
  });

  it('"all" moving one hour later succeeds even though occurrences overlap their old slots', async () => {
    const { series: created } = await series.create(businessId, null, base());
    const result = await series.updateOccurrence(
      businessId,
      created.appointments[0].id,
      { scope: 'all', startsAt: '2027-01-04T15:30:00.000Z' },
      new Date('2027-01-01T00:00:00Z'),
    );
    expect(result.moved).toBe(6);
    expect(
      result.series.appointments.map((a) =>
        a.startsAt.toISOString().slice(11, 16),
      ),
    ).toEqual(Array(6).fill('15:30'));
  });

  it('cancels this and following, freeing the slots through the canonical path', async () => {
    const { series: created } = await series.create(businessId, null, base());
    const result = await series.cancelOccurrences(
      businessId,
      created.appointments[4].id,
      'following',
      new Date('2027-01-01T00:00:00Z'),
    );
    expect(result.cancelled).toBe(2);
    expect(waitlist.tryAutoOffer).toHaveBeenCalledTimes(2);
    const statuses = result.series.appointments.map((a) => a.status);
    expect(statuses).toEqual([
      'confirmed',
      'confirmed',
      'confirmed',
      'confirmed',
      'cancelled',
      'cancelled',
    ]);
    expect(result.series.occurrenceCount).toBe(4);
  });

  it('cancelling all marks the series cancelled', async () => {
    const { series: created } = await series.create(businessId, null, base());
    const result = await series.cancelOccurrences(
      businessId,
      created.appointments[0].id,
      'all',
      new Date('2027-01-01T00:00:00Z'),
    );
    expect(result.cancelled).toBe(6);
    expect(result.series.status).toBe('cancelled');
  });

  it('rejects a rule with no end and a service that needs a deposit', async () => {
    await expect(
      series.create(businessId, null, { ...base(), count: undefined }),
    ).rejects.toMatchObject({
      response: { code: SERIES_ERROR_CODES.RULE_INVALID },
    });
    const depositService = await prisma.product.create({
      data: {
        businessId,
        kind: 'service',
        name: 'Deposit Svc',
        durationMin: 30,
        depositRequired: true,
        depositAmount: 20,
      },
    });
    await expect(
      series.create(businessId, null, {
        ...base(),
        serviceId: depositService.id,
      }),
    ).rejects.toMatchObject({ response: { code: 'BOOKING_DEPOSIT_REQUIRED' } });
  });
});
