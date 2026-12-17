import { AppointmentSeriesFrequency } from '@prisma/client';

/** Hard cap on occurrences created by one series, so a typo can't book years of slots. */
export const MAX_SERIES_OCCURRENCES = 104;

export interface WallClock {
  year: number;
  month: number; // 1-12
  day: number;
  hour: number;
  minute: number;
}

/** The wall-clock reading of `instant` in `timeZone` (seconds dropped). */
export function toWallClock(instant: Date, timeZone: string): WallClock {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).formatToParts(instant);
  const get = (type: string) =>
    Number(parts.find((part) => part.type === type)?.value ?? '0');
  return {
    year: get('year'),
    month: get('month'),
    day: get('day'),
    hour: get('hour') % 24,
    minute: get('minute'),
  };
}

function offsetMs(instant: Date, timeZone: string): number {
  const wall = toWallClock(instant, timeZone);
  const asUtc = Date.UTC(
    wall.year,
    wall.month - 1,
    wall.day,
    wall.hour,
    wall.minute,
  );
  const truncated = Math.floor(instant.getTime() / 60_000) * 60_000;
  return asUtc - truncated;
}

/**
 * The UTC instant at which `timeZone`'s clocks read `wall`. A wall time skipped by a spring-forward
 * gap resolves to the instant just after the gap (09:30 → 10:30 local's equivalent), never throws.
 */
export function fromWallClock(wall: WallClock, timeZone: string): Date {
  const naive = Date.UTC(
    wall.year,
    wall.month - 1,
    wall.day,
    wall.hour,
    wall.minute,
  );
  let guess = naive - offsetMs(new Date(naive), timeZone);
  // A second pass settles instants that fall on the other side of a DST change from `naive`.
  const corrected = naive - offsetMs(new Date(guess), timeZone);
  if (corrected !== guess) guess = corrected;
  return new Date(guess);
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** Adds whole calendar days or months to a wall-clock date, keeping the time of day. */
export function addToWall(
  wall: WallClock,
  unit: 'day' | 'month',
  amount: number,
  /** For month steps: the day-of-month to aim for (clamped to the month's last day). */
  targetDay = wall.day,
): WallClock {
  if (unit === 'day') {
    const d = new Date(Date.UTC(wall.year, wall.month - 1, wall.day));
    d.setUTCDate(d.getUTCDate() + amount);
    return {
      ...wall,
      year: d.getUTCFullYear(),
      month: d.getUTCMonth() + 1,
      day: d.getUTCDate(),
    };
  }
  const zeroBased = wall.month - 1 + amount;
  const year = wall.year + Math.floor(zeroBased / 12);
  const month = (((zeroBased % 12) + 12) % 12) + 1;
  return {
    ...wall,
    year,
    month,
    day: Math.min(targetDay, daysInMonth(year, month)),
  };
}

/** Whole calendar days from wall date `a` to wall date `b` (time of day ignored). */
export function wallDayDiff(a: WallClock, b: WallClock): number {
  return Math.round(
    (Date.UTC(b.year, b.month - 1, b.day) -
      Date.UTC(a.year, a.month - 1, a.day)) /
      86_400_000,
  );
}

export interface RecurrenceRule {
  anchor: Date;
  timeZone: string;
  frequency: AppointmentSeriesFrequency;
  interval: number;
  /** Stop after this many occurrences (anchor included). */
  count?: number | null;
  /** Inclusive: no occurrence starts after this instant. */
  until?: Date | null;
}

/**
 * Every occurrence start for a rule, in order, anchor first. Steps are taken in the business's own
 * wall-clock time, so a weekly 10:00 session stays at 10:00 local across daylight-saving changes,
 * and a monthly booking on the 31st lands on the last day of shorter months (then back on the 31st).
 */
export function generateOccurrences(
  rule: RecurrenceRule,
  max = MAX_SERIES_OCCURRENCES,
): Date[] {
  const interval = Math.max(1, Math.floor(rule.interval));
  const limit = Math.min(rule.count ?? max, max);
  const anchorWall = toWallClock(rule.anchor, rule.timeZone);
  const out: Date[] = [];
  for (let i = 0; out.length < limit; i += 1) {
    let wall: WallClock;
    if (rule.frequency === AppointmentSeriesFrequency.monthly) {
      wall = addToWall(anchorWall, 'month', i * interval, anchorWall.day);
    } else {
      const step =
        rule.frequency === AppointmentSeriesFrequency.weekly ? 7 : 1;
      wall = addToWall(anchorWall, 'day', i * interval * step);
    }
    const start = i === 0 ? rule.anchor : fromWallClock(wall, rule.timeZone);
    if (rule.until && start.getTime() > rule.until.getTime()) break;
    out.push(start);
  }
  return out;
}
