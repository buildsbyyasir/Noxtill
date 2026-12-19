import { ClsService } from 'nestjs-cls';
import { PrismaService } from '../prisma/prisma.service';
import { TenantPrismaService } from '../common/tenancy/tenant-prisma.service';
import {
  CLS_KEY_BUSINESS_ID,
  CLS_KEY_USER_ID,
} from '../common/tenancy/tenant.constants';
import { ShiftsService } from './shifts.service';
import { AppException } from '../common/filters/app.exception';
import type {
  CreateNotificationInput,
  NotificationsService,
} from '../notifications/notifications.service';
import { Role } from '@prisma/client';

class FakeClsService {
  private store: Record<string, unknown> = {};
  get<T>(key: string): T {
    return this.store[key] as T;
  }
  set(key: string, value: unknown) {
    this.store[key] = value;
  }
}

describe('ShiftsService (UPD-BE-031)', () => {
  let prisma: PrismaService;
  let service: ShiftsService;
  let cls: FakeClsService;
  let businessId: string;
  let requesterUserId: string;
  let requesterBusinessUserId: string;
  let coveringUserId: string;
  let coveringBusinessUserId: string;
  let notifications: {
    create: jest.Mock<
      Promise<void>,
      [businessId: string, userId: string, input: CreateNotificationInput]
    >;
  };

  beforeAll(async () => {
    prisma = new PrismaService();
    await prisma.$connect();

    cls = new FakeClsService();
    const tenantPrisma = new TenantPrismaService(
      prisma,
      cls as unknown as ClsService,
    );
    notifications = {
      create: jest.fn<
        Promise<void>,
        [businessId: string, userId: string, input: CreateNotificationInput]
      >(),
    };
    service = new ShiftsService(
      tenantPrisma,
      cls as unknown as ClsService,
      notifications as unknown as NotificationsService,
    );

    const business = await prisma.business.create({
      data: { name: 'Shifts Test Biz', slug: `shifts-test-${Date.now()}` },
    });
    businessId = business.id;
    cls.set(CLS_KEY_BUSINESS_ID, businessId);

    const requesterUser = await prisma.user.create({
      data: {
        phone: `+1${Date.now()}1`,
        name: 'Requester Staff',
        passwordHash: 'test-hash',
      },
    });
    requesterUserId = requesterUser.id;
    const requesterBusinessUser = await prisma.businessUser.create({
      data: { businessId, userId: requesterUser.id, role: Role.staff },
    });
    requesterBusinessUserId = requesterBusinessUser.id;

    const coveringUser = await prisma.user.create({
      data: {
        phone: `+1${Date.now()}2`,
        name: 'Covering Staff',
        passwordHash: 'test-hash',
      },
    });
    coveringUserId = coveringUser.id;
    const coveringBusinessUser = await prisma.businessUser.create({
      data: { businessId, userId: coveringUser.id, role: Role.staff },
    });
    coveringBusinessUserId = coveringBusinessUser.id;

    cls.set(CLS_KEY_USER_ID, requesterUserId);
  });

  afterAll(async () => {
    await prisma.auditLog.deleteMany({ where: { businessId } });
    await prisma.staffShift.deleteMany({ where: { businessId } });
    await prisma.businessUser.deleteMany({ where: { businessId } });
    await prisma.user.deleteMany({
      where: { id: { in: [requesterUserId, coveringUserId] } },
    });
    await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS=0');
      await tx.business.delete({ where: { id: businessId } });
      await tx.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS=1');
    });
    await prisma.$disconnect();
  });

  it('creates, lists, updates, and deletes a real shift', async () => {
    const shift = await service.create(businessId, {
      staffUserId: requesterBusinessUserId,
      startsAt: '2026-09-01T09:00:00.000Z',
      endsAt: '2026-09-01T17:00:00.000Z',
    });
    expect(shift.status).toBe('scheduled');
    // Regression: create() must join staffUser/user like list()/findOne() do — the frontend's
    // toShift() reads staffUser.user.name unconditionally, so a missing include throws client-side
    // on a successful write (shows "Couldn't add this shift" even though the row was created).
    expect(shift.staffUser.user.name).toBe('Requester Staff');

    const list = await service.list(requesterBusinessUserId);
    expect(list.some((s) => s.id === shift.id)).toBe(true);

    const updated = await service.update(shift.id, { status: 'completed' });
    expect(updated.status).toBe('completed');
    expect(updated.staffUser.user.name).toBe('Requester Staff');

    await service.remove(shift.id);
    await expect(service.findOne(shift.id)).rejects.toThrow();
  });

  it('rejects findOne for an unknown shift', async () => {
    await expect(service.findOne('not-a-real-id')).rejects.toThrow();
  });

  it('requests a swap, rejects a second concurrent request, then approves it and reassigns the shift', async () => {
    const shift = await service.create(businessId, {
      staffUserId: requesterBusinessUserId,
      startsAt: '2026-09-02T09:00:00.000Z',
      endsAt: '2026-09-02T17:00:00.000Z',
    });

    const requested = await service.requestSwap(businessId, shift.id, {
      coveringUserId: coveringBusinessUserId,
      reason: 'Doctor appointment',
    });
    expect(requested.swapStatus).toBe('pending');
    expect(requested.swapRequestedByUserId).toBe(requesterBusinessUserId);
    expect(requested.staffUser.user.name).toBe('Requester Staff');

    await expect(
      service.requestSwap(businessId, shift.id, {}),
    ).rejects.toBeInstanceOf(AppException);

    const approved = await service.approveSwap(businessId, shift.id);
    expect(approved.swapStatus).toBe('approved');
    expect(approved.staffUserId).toBe(coveringBusinessUserId);
    // Reassigned to the covering staff member — the joined name must reflect the NEW assignee.
    expect(approved.staffUser.user.name).toBe('Covering Staff');

    const audits = await prisma.auditLog.findMany({
      where: { entityId: shift.id, entity: 'StaffShift' },
    });
    expect(audits).toHaveLength(1);

    // No longer pending — a second approve attempt must fail.
    await expect(
      service.approveSwap(businessId, shift.id),
    ).rejects.toBeInstanceOf(AppException);
  });

  it('rejects approving a swap request with no covering staff proposed yet', async () => {
    const shift = await service.create(businessId, {
      staffUserId: requesterBusinessUserId,
      startsAt: '2026-09-03T09:00:00.000Z',
      endsAt: '2026-09-03T17:00:00.000Z',
    });
    await service.requestSwap(businessId, shift.id, {});

    await expect(
      service.approveSwap(businessId, shift.id),
    ).rejects.toBeInstanceOf(AppException);
  });

  describe('reciprocal swap via swapWithShiftId (Staff depth fix, UPD-INT-011)', () => {
    it('really trades two shifts on approval, not just a one-way reassignment', async () => {
      const requesterShift = await service.create(businessId, {
        staffUserId: requesterBusinessUserId,
        startsAt: '2026-09-20T09:00:00.000Z',
        endsAt: '2026-09-20T17:00:00.000Z',
      });
      const coveringShift = await service.create(businessId, {
        staffUserId: coveringBusinessUserId,
        startsAt: '2026-09-21T09:00:00.000Z',
        endsAt: '2026-09-21T17:00:00.000Z',
      });

      const requested = await service.requestSwap(
        businessId,
        requesterShift.id,
        {
          coveringUserId: coveringBusinessUserId,
          swapWithShiftId: coveringShift.id,
        },
      );
      expect(requested.swapStatus).toBe('pending');

      const approved = await service.approveSwap(businessId, requesterShift.id);
      expect(approved.staffUserId).toBe(coveringBusinessUserId);

      // The paired shift really moved to the original requester — a genuine two-way trade.
      const refreshedPaired = await prisma.staffShift.findUniqueOrThrow({
        where: { id: coveringShift.id },
      });
      expect(refreshedPaired.staffUserId).toBe(requesterBusinessUserId);

      await service.remove(requesterShift.id);
      await service.remove(coveringShift.id);
    });

    it('rejects requesting a swap whose proposed paired shift does not belong to the covering staff member', async () => {
      const requesterShift = await service.create(businessId, {
        staffUserId: requesterBusinessUserId,
        startsAt: '2026-09-22T09:00:00.000Z',
        endsAt: '2026-09-22T17:00:00.000Z',
      });
      const someoneElsesShift = await service.create(businessId, {
        staffUserId: requesterBusinessUserId,
        startsAt: '2026-09-23T09:00:00.000Z',
        endsAt: '2026-09-23T17:00:00.000Z',
      });

      await expect(
        service.requestSwap(businessId, requesterShift.id, {
          coveringUserId: coveringBusinessUserId,
          swapWithShiftId: someoneElsesShift.id,
        }),
      ).rejects.toBeInstanceOf(AppException);

      await service.remove(requesterShift.id);
      await service.remove(someoneElsesShift.id);
    });

    it('rejects approval if the paired shift changed hands after the swap was requested', async () => {
      const requesterShift = await service.create(businessId, {
        staffUserId: requesterBusinessUserId,
        startsAt: '2026-09-24T09:00:00.000Z',
        endsAt: '2026-09-24T17:00:00.000Z',
      });
      const coveringShift = await service.create(businessId, {
        staffUserId: coveringBusinessUserId,
        startsAt: '2026-09-25T09:00:00.000Z',
        endsAt: '2026-09-25T17:00:00.000Z',
      });

      await service.requestSwap(businessId, requesterShift.id, {
        coveringUserId: coveringBusinessUserId,
        swapWithShiftId: coveringShift.id,
      });

      // The covering staff member's shift moved away in the meantime (e.g. a manager reassigned it).
      await prisma.staffShift.update({
        where: { id: coveringShift.id },
        data: { staffUserId: requesterBusinessUserId },
      });

      await expect(
        service.approveSwap(businessId, requesterShift.id),
      ).rejects.toBeInstanceOf(AppException);

      await service.remove(requesterShift.id);
      await service.remove(coveringShift.id);
    });
  });

  it('rejects a swap request, leaving the shift with the original staff member', async () => {
    const shift = await service.create(businessId, {
      staffUserId: requesterBusinessUserId,
      startsAt: '2026-09-04T09:00:00.000Z',
      endsAt: '2026-09-04T17:00:00.000Z',
    });
    await service.requestSwap(businessId, shift.id, {
      coveringUserId: coveringBusinessUserId,
    });

    const rejected = await service.rejectSwap(shift.id);
    expect(rejected.swapStatus).toBe('rejected');
    expect(rejected.staffUserId).toBe(requesterBusinessUserId);
    expect(rejected.staffUser.user.name).toBe('Requester Staff');
  });

  describe('overlap prevention (Settings\' "Block double bookings")', () => {
    it('rejects creating a shift that overlaps an existing one for the same staff member', async () => {
      const first = await service.create(businessId, {
        staffUserId: requesterBusinessUserId,
        startsAt: '2026-09-05T09:00:00.000Z',
        endsAt: '2026-09-05T17:00:00.000Z',
      });

      await expect(
        service.create(businessId, {
          staffUserId: requesterBusinessUserId,
          startsAt: '2026-09-05T12:00:00.000Z',
          endsAt: '2026-09-05T20:00:00.000Z',
        }),
      ).rejects.toBeInstanceOf(AppException);

      // Back-to-back (no overlap) and a different staff member at the same time are both fine.
      const backToBack = await service.create(businessId, {
        staffUserId: requesterBusinessUserId,
        startsAt: '2026-09-05T17:00:00.000Z',
        endsAt: '2026-09-05T20:00:00.000Z',
      });
      const otherStaff = await service.create(businessId, {
        staffUserId: coveringBusinessUserId,
        startsAt: '2026-09-05T09:00:00.000Z',
        endsAt: '2026-09-05T17:00:00.000Z',
      });

      await service.remove(first.id);
      await service.remove(backToBack.id);
      await service.remove(otherStaff.id);
    });

    it("rejects updating a shift into a time range that overlaps another of that staff member's shifts", async () => {
      const fixed = await service.create(businessId, {
        staffUserId: requesterBusinessUserId,
        startsAt: '2026-09-06T09:00:00.000Z',
        endsAt: '2026-09-06T17:00:00.000Z',
      });
      const movable = await service.create(businessId, {
        staffUserId: requesterBusinessUserId,
        startsAt: '2026-09-07T09:00:00.000Z',
        endsAt: '2026-09-07T17:00:00.000Z',
      });

      await expect(
        service.update(movable.id, {
          startsAt: '2026-09-06T12:00:00.000Z',
          endsAt: '2026-09-06T20:00:00.000Z',
        }),
      ).rejects.toBeInstanceOf(AppException);

      // A no-op status update on the untouched shift is unaffected by its own existence.
      const unchanged = await service.update(movable.id, {
        note: 'still fine',
      });
      expect(unchanged.note).toBe('still fine');

      await service.remove(fixed.id);
      await service.remove(movable.id);
    });

    it('does not treat a cancelled shift as a conflict', async () => {
      const cancelled = await service.create(businessId, {
        staffUserId: requesterBusinessUserId,
        startsAt: '2026-09-08T09:00:00.000Z',
        endsAt: '2026-09-08T17:00:00.000Z',
      });
      await service.update(cancelled.id, { status: 'cancelled' });

      const overlapping = await service.create(businessId, {
        staffUserId: requesterBusinessUserId,
        startsAt: '2026-09-08T10:00:00.000Z',
        endsAt: '2026-09-08T18:00:00.000Z',
      });

      await service.remove(cancelled.id);
      await service.remove(overlapping.id);
    });
  });

  describe('publishStatus (Schedule\'s real, shared "Approved/Pending" state)', () => {
    it('is unpublished until notify() is called for that week, then reflects it for every viewer', async () => {
      const weekStart = '2026-09-14T00:00:00.000Z';
      const before = await service.publishStatus(businessId, weekStart);
      expect(before.published).toBe(false);
      expect(before.publishedAt).toBeNull();

      const shift = await service.create(businessId, {
        staffUserId: requesterBusinessUserId,
        startsAt: '2026-09-14T09:00:00.000Z',
        endsAt: '2026-09-14T17:00:00.000Z',
      });

      await service.notify(businessId, weekStart, '2026-09-21T00:00:00.000Z');

      const after = await service.publishStatus(businessId, weekStart);
      expect(after.published).toBe(true);
      expect(after.publishedAt).not.toBeNull();

      // Calling notify again for the same week updates the row rather than duplicating it.
      await service.notify(businessId, weekStart, '2026-09-21T00:00:00.000Z');
      const again = await service.publishStatus(businessId, weekStart);
      expect(again.published).toBe(true);

      await service.remove(shift.id);
      await prisma.schedulePublish.deleteMany({
        where: { businessId, weekStart: new Date(weekStart) },
      });
    });
  });

  it('notifies each distinct staff member with a shift in range exactly once, listing all their shifts in one notification', async () => {
    notifications.create.mockClear();
    const shiftA = await service.create(businessId, {
      staffUserId: requesterBusinessUserId,
      startsAt: '2026-09-10T09:00:00.000Z',
      endsAt: '2026-09-10T17:00:00.000Z',
    });
    const shiftB = await service.create(businessId, {
      staffUserId: requesterBusinessUserId,
      startsAt: '2026-09-11T09:00:00.000Z',
      endsAt: '2026-09-11T17:00:00.000Z',
    });
    const shiftC = await service.create(businessId, {
      staffUserId: coveringBusinessUserId,
      startsAt: '2026-09-10T09:00:00.000Z',
      endsAt: '2026-09-10T17:00:00.000Z',
    });

    const result = await service.notify(
      businessId,
      '2026-09-10T00:00:00.000Z',
      '2026-09-12T00:00:00.000Z',
    );

    expect(result.notifiedCount).toBe(2);
    expect(notifications.create).toHaveBeenCalledTimes(2);
    const requesterCall = notifications.create.mock.calls.find(
      (c) => c[1] === requesterUserId,
    );
    expect(requesterCall).toBeDefined();
    expect(requesterCall![2].body).toContain('2 shifts');

    await service.remove(shiftA.id);
    await service.remove(shiftB.id);
    await service.remove(shiftC.id);
  });

  describe('LEDGER guards', () => {
    it('refuses a shift that ends before it starts', async () => {
      await expect(
        service.create(businessId, {
          staffUserId: requesterBusinessUserId,
          startsAt: '2026-11-03T17:00:00.000Z',
          endsAt: '2026-11-03T09:00:00.000Z',
        }),
      ).rejects.toThrow('end after it starts');
    });

    it("refuses another business's staff id (B2)", async () => {
      const other = await prisma.business.create({
        data: { name: 'Other Shift Biz', slug: `other-shift-${Date.now()}` },
      });
      const outsider = await prisma.user.create({
        data: { name: 'Outsider', passwordHash: 'x' },
      });
      const foreign = await prisma.businessUser.create({
        data: { businessId: other.id, userId: outsider.id, role: 'staff' },
      });
      try {
        await expect(
          service.create(businessId, {
            staffUserId: foreign.id,
            startsAt: '2026-11-04T09:00:00.000Z',
            endsAt: '2026-11-04T17:00:00.000Z',
          }),
        ).rejects.toThrow('not part of this business');
      } finally {
        await prisma.businessUser.delete({ where: { id: foreign.id } });
        await prisma.user.delete({ where: { id: outsider.id } });
        await prisma.business.delete({ where: { id: other.id } });
      }
    });

    it('refuses a bad weekStart on publish-status instead of a 500', async () => {
      await expect(service.publishStatus(businessId, 'nope')).rejects.toThrow(
        'weekStart must be an ISO date',
      );
    });

    it("refuses a swap request on someone else's shift without schedule rights (B3)", async () => {
      cls.set(CLS_KEY_USER_ID, coveringUserId);
      const shift = await service.create(businessId, {
        staffUserId: requesterBusinessUserId,
        startsAt: '2026-11-05T09:00:00.000Z',
        endsAt: '2026-11-05T17:00:00.000Z',
      });
      await expect(
        service.requestSwap(businessId, shift.id, {
          coveringUserId: coveringBusinessUserId,
        }),
      ).rejects.toThrow('your own shift');
      await service.remove(shift.id);
      cls.set(CLS_KEY_USER_ID, requesterUserId);
    });
  });
});
