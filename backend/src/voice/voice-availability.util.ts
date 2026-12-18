import { AppointmentStatus, Prisma, PrismaClient } from '@prisma/client';
import { resolvePolicies } from '../common/policies/policies.service';
import {
  countBookingsOnDay,
  localDateKey,
  windowViolation,
} from '../bookings/booking-policy.util';
import {
  computeAvailableSlots,
  WorkingHours,
} from '../bookings/working-hours.util';

type Db = PrismaClient | Prisma.TransactionClient;

export interface ReceptionistStaff {
  id: string;
  name: string;
}

export interface ReceptionistSlot {
  startsAt: Date;
  /** Staff free for the whole slot. Empty when the service is booked without a named staff member. */
  staff: ReceptionistStaff[];
}

const DAY_MS = 86_400_000;

/** Lower-case words of a name, for matching "with Priya" against "Priya Shah". */
function nameWords(name: string): string[] {
  return name
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length >= 2);
}

/**
 * The staff who can perform a service: the service's own eligible list when it has one,
 * otherwise nobody in particular (the booking engine then treats the business as one calendar).
 */
export async function eligibleStaffFor(
  db: Db,
  businessId: string,
  eligibleStaffIds: unknown,
): Promise<ReceptionistStaff[]> {
  const ids = Array.isArray(eligibleStaffIds)
    ? eligibleStaffIds.filter((v): v is string => typeof v === 'string')
    : [];
  if (ids.length === 0) return [];
  const rows = await db.businessUser.findMany({
    where: { businessId, id: { in: ids }, active: true },
    select: { id: true, user: { select: { name: true } } },
    orderBy: { id: 'asc' },
  });
  return rows.map((r) => ({ id: r.id, name: r.user.name }));
}

/** Resolve a spoken staff name ("Priya", "with Sam please") to one active staff member. */
export async function resolveSpokenStaff(
  db: Db,
  businessId: string,
  spoken: string | null | undefined,
): Promise<ReceptionistStaff | null> {
  const words = nameWords(spoken ?? '');
  if (words.length === 0) return null;
  const rows = await db.businessUser.findMany({
    where: { businessId, active: true },
    select: { id: true, user: { select: { name: true } } },
    orderBy: { id: 'asc' },
  });
  const matches = rows.filter((r) => {
    const staffWords = nameWords(r.user.name);
    return words.some((w) => staffWords.includes(w));
  });
  // Two staff called "Sam" is a question for the caller, never a guess.
  return matches.length === 1
    ? { id: matches[0].id, name: matches[0].user.name }
    : null;
}

/**
 * Real free slots for a service, read from the live calendar: business hours, existing
 * appointments, approved time off and the owner's booking-window and daily-cap policies. These are
 * the same rules `AppointmentsService.createWalkIn` enforces for a phone booking, so a slot offered
 * here is one the booking engine will accept unless someone takes it first.
 */
export async function findReceptionistSlots(
  db: Db,
  params: {
    businessId: string;
    serviceId: string;
    staffId?: string | null;
    now?: Date;
    days?: number;
    limit?: number;
  },
): Promise<{
  serviceName: string;
  durationMin: number;
  timezone: string;
  slots: ReceptionistSlot[];
} | null> {
  const now = params.now ?? new Date();
  const [business, service] = await Promise.all([
    db.business.findUnique({
      where: { id: params.businessId },
      select: { workingHours: true, timezone: true, policies: true },
    }),
    db.product.findFirst({
      where: {
        id: params.serviceId,
        businessId: params.businessId,
        kind: 'service',
        active: true,
      },
      select: {
        name: true,
        durationMin: true,
        eligibleStaffIds: true,
      },
    }),
  ]);
  if (!business || !service) return null;
  const durationMin = service.durationMin ?? 30;
  if (durationMin <= 0) return null;
  const policies = resolvePolicies(business);
  const days = params.days ?? 7;
  const limit = params.limit ?? 8;

  const eligible = await eligibleStaffFor(
    db,
    params.businessId,
    service.eligibleStaffIds,
  );
  let candidates: ReceptionistStaff[] = eligible;
  if (params.staffId) {
    const named = await db.businessUser.findFirst({
      where: {
        id: params.staffId,
        businessId: params.businessId,
        active: true,
      },
      select: { id: true, user: { select: { name: true } } },
    });
    if (!named) return null;
    if (eligible.length > 0 && !eligible.some((s) => s.id === named.id))
      return {
        serviceName: service.name,
        durationMin,
        timezone: business.timezone,
        slots: [],
      };
    candidates = [{ id: named.id, name: named.user.name }];
  }

  const horizonEnd = new Date(now.getTime() + (days + 1) * DAY_MS);
  const [appointments, timeOff] = await Promise.all([
    db.appointment.findMany({
      where: {
        businessId: params.businessId,
        status: { notIn: [AppointmentStatus.cancelled] },
        startsAt: { lt: horizonEnd },
        endsAt: { gt: now },
      },
      select: { startsAt: true, endsAt: true, staffUserId: true },
      orderBy: { startsAt: 'asc' },
    }),
    candidates.length > 0
      ? db.timeOff.findMany({
          where: {
            businessId: params.businessId,
            staffUserId: { in: candidates.map((c) => c.id) },
            approved: true,
            startsAt: { lt: horizonEnd },
            endsAt: { gt: now },
          },
          select: { staffUserId: true, startsAt: true, endsAt: true },
        })
      : Promise.resolve(
          [] as { staffUserId: string; startsAt: Date; endsAt: Date }[],
        ),
  ]);

  const max = policies.num('bookings.maxDailyBookings');
  const slots: ReceptionistSlot[] = [];
  for (let d = 0; d <= days && slots.length < limit; d++) {
    const date = localDateKey(
      new Date(now.getTime() + d * DAY_MS),
      business.timezone,
    );
    const daySlots = computeAvailableSlots({
      workingHours: (business.workingHours ?? {}) as WorkingHours,
      timezone: business.timezone,
      date,
      durationMin,
      busyIntervals: [],
      now,
    }).filter((s) => windowViolation(policies, s, now) === null);
    if (daySlots.length === 0) continue;
    if (
      max !== null &&
      (await countBookingsOnDay(
        db,
        params.businessId,
        daySlots[0],
        business.timezone,
      )) >= max
    )
      continue;
    for (const start of daySlots) {
      const end = new Date(start.getTime() + durationMin * 60_000);
      const overlaps = (a: { startsAt: Date; endsAt: Date }) =>
        a.startsAt < end && a.endsAt > start;
      if (candidates.length === 0) {
        // Unassigned phone bookings: the booking engine refuses any overlapping appointment.
        if (!appointments.some(overlaps))
          slots.push({ startsAt: start, staff: [] });
      } else {
        const free = candidates.filter(
          (c) =>
            !appointments.some((a) => a.staffUserId === c.id && overlaps(a)) &&
            !timeOff.some((t) => t.staffUserId === c.id && overlaps(t)),
        );
        if (free.length > 0) slots.push({ startsAt: start, staff: free });
      }
      if (slots.length >= limit) break;
    }
  }
  return {
    serviceName: service.name,
    durationMin,
    timezone: business.timezone,
    slots,
  };
}

/** "Tuesday, 22 December at 2:00 PM" in the business's own time zone. */
export function speakableTime(at: Date, timezone: string): string {
  const day = at.toLocaleDateString('en-US', {
    timeZone: timezone,
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });
  const time = at.toLocaleTimeString('en-US', {
    timeZone: timezone,
    hour: 'numeric',
    minute: '2-digit',
  });
  return `${day} at ${time}`;
}

/** The calendar context line the receptionist model is given; slot times are exact ISO values. */
export function describeSlotsForPrompt(
  found: NonNullable<Awaited<ReturnType<typeof findReceptionistSlots>>>,
  staffLabel: string,
): string {
  if (found.slots.length === 0)
    return `Live calendar: no free slots for "${found.serviceName}" in the next 7 days. Do not offer or book any time; offer to take a message or transfer.`;
  const parts = found.slots.map((s) => {
    const who =
      s.staff.length > 0
        ? ` (${staffLabel}: ${s.staff.map((p) => p.name).join(', ')})`
        : '';
    return `${s.startsAt.toISOString()} = ${speakableTime(s.startsAt, found.timezone)}${who}`;
  });
  return `Live calendar: free slots for "${found.serviceName}" (${found.durationMin} min), the ONLY times you may offer or book: ${parts.join('; ')}.`;
}
