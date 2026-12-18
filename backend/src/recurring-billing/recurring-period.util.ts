import type { RecurringInvoiceFrequencyValue } from './dto/recurring-invoice.dto';

/** YYYY-MM-DD for `now` as seen in `timeZone`. */
export function localDateString(now: Date, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

/** A calendar date as stored in a MySQL DATE column (midnight UTC). */
export function dateOnly(value: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}/.test(value)) {
    throw new Error(`Not a date: ${value}`);
  }
  return new Date(`${value.slice(0, 10)}T00:00:00.000Z`);
}

export function toDateString(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function daysInMonth(year: number, monthIndex: number): number {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

/**
 * The period date `cycles` steps after `start`. Monthly-based periods keep the start date's day of
 * the month and clamp it in shorter months (31 Jan -> 28/29 Feb -> 31 Mar), so they never drift.
 */
export function periodDate(
  start: Date,
  frequency: RecurringInvoiceFrequencyValue,
  intervalCount: number,
  cycles: number,
): Date {
  if (frequency === 'weekly') {
    return new Date(start.getTime() + cycles * intervalCount * 7 * 86_400_000);
  }
  const monthsPerStep =
    frequency === 'monthly' ? 1 : frequency === 'quarterly' ? 3 : 12;
  const totalMonths =
    start.getUTCMonth() + cycles * intervalCount * monthsPerStep;
  const year = start.getUTCFullYear() + Math.floor(totalMonths / 12);
  const monthIndex = ((totalMonths % 12) + 12) % 12;
  const day = Math.min(start.getUTCDate(), daysInMonth(year, monthIndex));
  return new Date(Date.UTC(year, monthIndex, day));
}
