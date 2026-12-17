import { HttpStatus } from '@nestjs/common';
import { AppException } from '../common/filters/app.exception';
import { BOOKING_ERROR_CODES } from './bookings.constants';
import { AppointmentStatus } from '@prisma/client';

/**
 * Minimal shape both the raw `PrismaService` transaction client and the tenant-extended
 * `TenantPrismaService` transaction client structurally satisfy — `$extends` wraps the client in a
 * way that isn't nominally assignable to `Prisma.TransactionClient`, so this helper (shared by both
 * flavors) is typed against only the two operations it actually uses.
 */
export interface SlotLockTx {
  $executeRaw(strings: TemplateStringsArray, ...values: unknown[]): unknown;
  appointment: {
    findFirst(args: { where: Record<string, unknown> }): Promise<unknown>;
  };
}

/** Combines the single and multi exclusion params into one Prisma `id` filter. */
function excludeIdsFilter(params: {
  excludeAppointmentId?: string;
  excludeAppointmentIds?: string[];
}): { id?: { notIn: string[] } } {
  const ids = [
    ...(params.excludeAppointmentId ? [params.excludeAppointmentId] : []),
    ...(params.excludeAppointmentIds ?? []),
  ];
  return ids.length > 0 ? { id: { notIn: ids } } : {};
}

/**
 * Takes the tenant-wide booking mutex. Call it as the FIRST statement of a transaction that reads
 * anything before `assertSlotAvailable`: under MySQL REPEATABLE READ the snapshot is fixed by the
 * first consistent read, so a read before the lock would miss a writer that committed while this
 * transaction waited. Re-taking the lock later in the same transaction is a no-op.
 */
export async function lockBusinessBookings(
  tx: Pick<SlotLockTx, '$executeRaw'>,
  businessId: string,
): Promise<void> {
  const businessLock = `${businessId}:booking-write`;
  await tx.$executeRaw`INSERT INTO slot_locks (lock_key) VALUES (${businessLock}) ON DUPLICATE KEY UPDATE lock_key = lock_key`;
  await tx.$executeRaw`SELECT lock_key FROM slot_locks WHERE lock_key = ${businessLock} FOR UPDATE`;
}

/**
 * Serializes concurrent bookings/reschedules for the same staff-or-service + time slot with a
 * MySQL row lock (`SELECT ... FOR UPDATE` on a dedicated `slot_locks` row, upserted first via
 * `INSERT ... ON DUPLICATE KEY UPDATE`), then re-checks for a conflicting appointment inside the
 * transaction — whichever caller grabs the lock first wins, the loser sees a real conflict on its
 * own re-check and throws a 409, never a duplicate booking. InnoDB holds the row lock until
 * COMMIT/ROLLBACK, giving the same transaction-scoped mutex semantics Postgres's
 * `pg_advisory_xact_lock` provided (see `SlotLock` in schema.prisma). Callers must invoke this
 * inside their own `$transaction`.
 */
export async function assertSlotAvailable(
  tx: SlotLockTx,
  params: {
    businessId: string;
    staffId?: string | null;
    serviceId: string;
    startsAt: Date;
    endsAt: Date;
    excludeAppointmentId?: string;
    /** Recurring series edits move several occurrences at once; none may conflict with another. */
    excludeAppointmentIds?: string[];
  },
): Promise<void> {
  // Exact-start locks alone miss overlapping starts and a business-wide daily cap across
  // different services. Every canonical writer takes this tenant mutex first, so the first
  // consistent read happens after the previous writer committed (including on MySQL RR).
  const businessLock = `${params.businessId}:booking-write`;
  await tx.$executeRaw`INSERT INTO slot_locks (lock_key) VALUES (${businessLock}) ON DUPLICATE KEY UPDATE lock_key = lock_key`;
  await tx.$executeRaw`SELECT lock_key FROM slot_locks WHERE lock_key = ${businessLock} FOR UPDATE`;
  const lockKey = `${params.businessId}:${params.staffId ?? params.serviceId}:${params.startsAt.toISOString()}`;
  await tx.$executeRaw`INSERT INTO slot_locks (lock_key) VALUES (${lockKey}) ON DUPLICATE KEY UPDATE lock_key = lock_key`;
  await tx.$executeRaw`SELECT lock_key FROM slot_locks WHERE lock_key = ${lockKey} FOR UPDATE`;

  const conflict = await tx.appointment.findFirst({
    where: {
      ...excludeIdsFilter(params),
      businessId: params.businessId,
      ...(params.staffId ? { staffUserId: params.staffId } : {}),
      status: { notIn: [AppointmentStatus.cancelled] },
      startsAt: { lt: params.endsAt },
      endsAt: { gt: params.startsAt },
    },
  });
  if (conflict) {
    throw new AppException(
      BOOKING_ERROR_CODES.SLOT_UNAVAILABLE,
      'That slot was just taken',
      HttpStatus.CONFLICT,
    );
  }
}
