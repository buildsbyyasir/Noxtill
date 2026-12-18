/**
 * Scheduling helpers for the Nightly Close tick. The close is about the business's own calendar
 * day, so every date here is the date on the business's wall clock, never the server's UTC date
 * (a New York owner's 9pm close is 02:00 UTC the next day).
 */

/** `YYYY-MM-DD` of `at` on the wall clock of `timezone`. Falls back to UTC for an unknown zone. */
export function localDateString(
  timezone: string,
  at: Date = new Date(),
): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(at);
  } catch {
    return at.toISOString().slice(0, 10);
  }
}

/** Hour 0-23 of `at` on the wall clock of `timezone`. Falls back to UTC for an unknown zone. */
export function localHour(timezone: string, at: Date = new Date()): number {
  try {
    const hour = new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone,
      hour: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(at)
      .find((p) => p.type === 'hour')?.value;
    return Number(hour);
  } catch {
    return at.getUTCHours();
  }
}

/** `HH:MM` → hour number; anything unparsable is treated as the 22:00 schema default. */
export function configuredHour(
  nightlyCloseTime: string | null | undefined,
): number {
  const match = /^(\d{1,2}):\d{2}/.exec(nightlyCloseTime ?? '');
  const hour = match ? Number(match[1]) : NaN;
  return Number.isInteger(hour) && hour >= 0 && hour <= 23 ? hour : 22;
}

/**
 * How many hours after the configured slot a missed close is still sent the same evening. Past
 * this window the night is left logged as missing rather than messaging an owner at an odd hour.
 */
export const CATCH_UP_WINDOW_HOURS = 3;

export type CloseDecision =
  | { action: 'skip' }
  | { action: 'send'; closeDate: string; reason: 'on_time' | 'catch_up' };

/**
 * What the hourly tick should do for one business right now. `deliveredDates` holds the local
 * dates that already have a delivery log row (sent or failed) — a logged night is never re-sent
 * by the tick; a failed send is retried by the queue's own attempts, and the owner sees it.
 *
 * - the configured hour → send today's close;
 * - up to `CATCH_UP_WINDOW_HOURS` later the same evening with nothing logged (the tick or the
 *   worker was down at the slot) → catch up, so one missed tick doesn't lose the night.
 */
export function decideClose(params: {
  timezone: string;
  nightlyCloseTime: string | null | undefined;
  now: Date;
  deliveredDates: Set<string>;
}): CloseDecision {
  const today = localDateString(params.timezone, params.now);
  const hour = localHour(params.timezone, params.now);
  const slot = configuredHour(params.nightlyCloseTime);

  if (hour === slot) {
    return { action: 'send', closeDate: today, reason: 'on_time' };
  }
  if (
    hour > slot &&
    hour - slot <= CATCH_UP_WINDOW_HOURS &&
    !params.deliveredDates.has(today)
  ) {
    return { action: 'send', closeDate: today, reason: 'catch_up' };
  }
  return { action: 'skip' };
}

/**
 * `NIGHTLY_CLOSE_ONLY_BUSINESS_IDS` (comma-separated) limits the scheduled close to those
 * businesses. Unset or blank means every business, as before. It exists so an unattended trial
 * run on a shared server reaches only a seeded test business and never a real owner's phone.
 * "Send test now" is not affected.
 */
export function scheduledBusinessFilter(
  raw: string | undefined,
): ReadonlySet<string> | null {
  const ids = (raw ?? '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);
  return ids.length ? new Set(ids) : null;
}
