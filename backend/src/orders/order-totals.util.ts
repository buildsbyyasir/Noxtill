import { Prisma } from '@prisma/client';
import { dec, roundCents } from '../common/utils/money.util';

export interface OrderTotals {
  subtotal: number;
  tax: number;
  total: number;
  cogs: number;
}

export interface TaxRuleLike {
  category: string | null;
  rate: number;
  active: boolean;
}

/**
 * Taxes & Currency, multi-rate (UPD-BE-120). A category-specific active rule wins; otherwise a
 * `null`-category active rule (an explicit catch-all override) applies; otherwise the business's
 * flat `taxRate` is used unchanged — exactly the additive fallback chain documented on the
 * `TaxRule` model in schema.prisma.
 */
export function resolveTaxRatePercent(
  rules: TaxRuleLike[],
  productCategory: string | null | undefined,
  flatRatePercent: number,
): number {
  const active = rules.filter((r) => r.active);
  const specific = productCategory
    ? active.find((r) => r.category === productCategory)
    : undefined;
  if (specific) return specific.rate;
  const catchAll = active.find((r) => r.category === null);
  if (catchAll) return catchAll.rate;
  return flatRatePercent;
}

/**
 * Shared subtotal/tax/total/cogs math for sales (BE-025), quotations (BE-028), and every other
 * order-creation path. Each item may carry its own `taxRatePercent` (resolved per-line via
 * `resolveTaxRatePercent`, e.g. by product category); a line without one falls back to
 * `defaultTaxRatePercent`. Discount is allocated proportionally across lines by value before tax,
 * so a single flat rate across all items produces byte-identical results to the pre-UPD-BE-120
 * single-rate math (verified: `sum(line * (1 - discount/subtotal)) * rate = (subtotal - discount) * rate`).
 */
export function computeOrderTotals(
  items: {
    price: number;
    cost: number;
    qty: number;
    taxRatePercent?: number;
  }[],
  discount: number,
  defaultTaxRatePercent: number,
  /** Prices already contain tax: tax is extracted from them and the total does not add it again. */
  taxInclusive = false,
): OrderTotals {
  const lines = computeLineAmounts(
    items,
    discount,
    defaultTaxRatePercent,
    taxInclusive,
  );
  const subtotal = lines.reduce((a, l) => a.plus(l.gross), dec(0));
  const cogs = items.reduce(
    (sum, item) => sum.plus(dec(item.cost).times(item.qty)),
    dec(0),
  );
  // LEDGER S2-1: tax is summed exactly across lines and rounded ONCE, half away from zero.
  // (It used to be JS float maths rounded with Math.round, which gave 1.02 for 10.00 at 10.25%.)
  const tax = roundCents(lines.reduce((a, l) => a.plus(l.tax), dec(0)));
  const net = subtotal.minus(dec(discount));
  const total = roundCents(taxInclusive ? net : net.plus(tax));

  return {
    subtotal: roundCents(subtotal).toNumber(),
    tax: tax.toNumber(),
    total: total.toNumber(),
    cogs: roundCents(cogs).toNumber(),
  };
}

export interface LineAmounts {
  /** price × qty, exact */
  gross: Prisma.Decimal;
  /** the line's share of the order discount, exact */
  discount: Prisma.Decimal;
  /** tax on the discounted line, exact (inside the price when tax-inclusive) */
  tax: Prisma.Decimal;
  /** what the customer pays for this line, exact: gross − discount (+ tax when exclusive) */
  paid: Prisma.Decimal;
}

/**
 * Exact (unrounded) per-line amounts behind `computeOrderTotals`. Discount is allocated across
 * lines in proportion to their value before tax. Returns use these as weights so a refund gives
 * back the line's real share of what was paid, discount and tax included (LEDGER S1-1).
 */
export function computeLineAmounts(
  items: {
    price: number | Prisma.Decimal;
    qty: number;
    taxRatePercent?: number | Prisma.Decimal | null;
  }[],
  discount: number | Prisma.Decimal,
  defaultTaxRatePercent: number | Prisma.Decimal,
  taxInclusive: boolean,
): LineAmounts[] {
  const grosses = items.map((i) => dec(i.price).times(i.qty));
  const subtotal = grosses.reduce((a, g) => a.plus(g), dec(0));
  const disc = dec(discount);
  return items.map((item, idx) => {
    const gross = grosses[idx];
    const lineDiscount = subtotal.isZero()
      ? dec(0)
      : disc.times(gross).dividedBy(subtotal);
    const after = gross.minus(lineDiscount);
    const rate = dec(item.taxRatePercent ?? defaultTaxRatePercent);
    const tax = taxInclusive
      ? after.times(rate).dividedBy(rate.plus(100))
      : after.times(rate).dividedBy(100);
    return {
      gross,
      discount: lineDiscount,
      tax,
      paid: taxInclusive ? after : after.plus(tax),
    };
  });
}
