import {
  dateOnly,
  localDateString,
  periodDate,
  toDateString,
} from './recurring-period.util';
import { computeInvoiceTotals } from '../orders/invoice-builder';
import { Prisma } from '@prisma/client';

describe('recurring period dates', () => {
  it('keeps the 31st and clamps short months without drifting', () => {
    const start = dateOnly('2027-01-31');
    const dates = [0, 1, 2, 3].map((n) =>
      toDateString(periodDate(start, 'monthly', 1, n)),
    );
    expect(dates).toEqual([
      '2027-01-31',
      '2027-02-28',
      '2027-03-31',
      '2027-04-30',
    ]);
  });
  it('handles leap years for yearly and quarterly', () => {
    expect(
      toDateString(periodDate(dateOnly('2028-02-29'), 'yearly', 1, 1)),
    ).toBe('2029-02-28');
    expect(
      toDateString(periodDate(dateOnly('2027-11-30'), 'quarterly', 1, 1)),
    ).toBe('2028-02-29');
  });
  it('steps weeks by the interval', () => {
    expect(
      toDateString(periodDate(dateOnly('2027-01-04'), 'weekly', 2, 3)),
    ).toBe('2027-02-15');
  });
  it('reads the local date in the business time zone', () => {
    const now = new Date('2027-01-01T03:00:00Z');
    expect(localDateString(now, 'America/New_York')).toBe('2026-12-31');
    expect(localDateString(now, 'Asia/Karachi')).toBe('2027-01-01');
  });
});

describe('invoice money math', () => {
  const D = (v: string) => new Prisma.Decimal(v);
  it('rounds tax once on the total, not per line', () => {
    // Three lines of 0.10 at 5%: per-line rounding would give 0.01 x 3 = 0.03; once gives 0.02.
    const line = {
      name: 'x',
      productId: null,
      qty: 1,
      unitPrice: D('0.10'),
      cost: D('0'),
      taxRatePercent: D('5'),
    };
    const totals = computeInvoiceTotals([line, line, line], false);
    expect(totals.subtotal.toFixed(2)).toBe('0.30');
    expect(totals.tax.toFixed(2)).toBe('0.02');
    expect(totals.total.toFixed(2)).toBe('0.32');
  });
  it('extracts tax from tax-inclusive prices without adding it again', () => {
    const totals = computeInvoiceTotals(
      [
        {
          name: 'x',
          productId: null,
          qty: 3,
          unitPrice: D('115.00'),
          cost: D('0'),
          taxRatePercent: D('15'),
        },
      ],
      true,
    );
    expect(totals.total.toFixed(2)).toBe('345.00');
    expect(totals.tax.toFixed(2)).toBe('45.00');
  });
  it('has no float error on classic cases', () => {
    const totals = computeInvoiceTotals(
      [
        {
          name: 'a',
          productId: null,
          qty: 1,
          unitPrice: D('0.10'),
          cost: D('0'),
          taxRatePercent: D('0'),
        },
        {
          name: 'b',
          productId: null,
          qty: 1,
          unitPrice: D('0.20'),
          cost: D('0'),
          taxRatePercent: D('0'),
        },
      ],
      false,
    );
    expect(totals.total.toString()).toBe('0.3');
  });
});
