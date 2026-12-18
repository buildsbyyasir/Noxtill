import { Prisma } from '@prisma/client';

/**
 * Exact money arithmetic (LEDGER L0.2 / S2-1).
 *
 * Money is stored as `Decimal(12,2)`, but it used to be computed in JS `Number` and rounded with
 * `Math.round(x * 100) / 100`, which rounds half-cent results the wrong way (10.00 at 10.25% gave
 * 1.02 instead of 1.03) and lets every caller round at a different place. Everything here is
 * computed in decimal and rounded exactly once, half away from zero, to whole cents.
 */
export type MoneyInput = Prisma.Decimal | number | string | null | undefined;

const D = Prisma.Decimal;

/** Converts a stored/received amount to an exact decimal (null and undefined become 0). */
export function dec(value: MoneyInput): Prisma.Decimal {
  if (value === null || value === undefined) return new D(0);
  if (value instanceof D) return value;
  return new D(typeof value === 'number' ? String(value) : value);
}

/** Rounds once to whole cents, half away from zero. */
export function roundCents(value: MoneyInput): Prisma.Decimal {
  return dec(value).toDecimalPlaces(2, D.ROUND_HALF_UP);
}

/** Rounded to cents and returned as a JS number for callers that still pass numbers to Prisma. */
export function round2(value: MoneyInput): number {
  return roundCents(value).toNumber();
}

/** Whole cents as an integer (for allocation maths). */
export function toCents(value: MoneyInput): number {
  return roundCents(value).times(100).toNumber();
}

export function fromCents(cents: number): number {
  return new D(cents).dividedBy(100).toNumber();
}

/**
 * Splits `totalCents` across `weights` so the parts are whole cents and sum exactly to the total
 * (largest remainder; ties go to the earlier line). Used to refund a line's share of what the
 * customer actually paid without ever refunding a cent more than the sale.
 */
export function allocateCents(
  totalCents: number,
  weights: Prisma.Decimal[],
): number[] {
  const sum = weights.reduce((a, w) => a.plus(w), new D(0));
  if (weights.length === 0) return [];
  if (sum.isZero()) {
    const out = weights.map(() => 0);
    out[0] = totalCents;
    return out;
  }
  const exact = weights.map((w) => w.times(totalCents).dividedBy(sum));
  const floors = exact.map((e) => e.floor().toNumber());
  let left = totalCents - floors.reduce((a, b) => a + b, 0);
  const order = exact
    .map((e, i) => ({ i, rem: e.minus(e.floor()) }))
    .sort((a, b) => b.rem.comparedTo(a.rem) || a.i - b.i);
  for (const { i } of order) {
    if (left <= 0) break;
    floors[i] += 1;
    left -= 1;
  }
  return floors;
}
