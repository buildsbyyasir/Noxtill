import {
  addDays,
  backtestWeekdayModel,
  dailySeries,
  fitWeekdayModel,
  forecastDailySeries,
  forecastProductDemand,
  localDateKey,
  weekdayOf,
} from './forecast-math.util';
import { FORECAST_MIN_ACTIVE_DAYS, FORECAST_Z } from './forecasting.constants';

/** 56 days ending the day before 2026-12-19 (a Saturday): Saturdays 300, other days 100, plus a fixed wobble. */
function weeklyHistory(): { values: number[]; startKey: string } {
  const startKey = '2026-10-24';
  const values: number[] = [];
  for (let i = 0; i < 56; i++) {
    const saturday = weekdayOf(addDays(startKey, i)) === 6;
    values.push((saturday ? 300 : 100) + (((i * 37) % 21) - 10));
  }
  return { values, startKey };
}

describe('forecast math (SIGNAL module 16: never a bare number)', () => {
  it('moves and reads calendar dates without time-zone drift', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(weekdayOf('2026-12-19')).toBe(6);
  });

  it('places an instant on the business’s own calendar day', () => {
    const lateEvening = new Date('2026-12-19T03:00:00Z');
    expect(localDateKey(lateEvening, 'America/New_York')).toBe('2026-12-18');
    expect(localDateKey(lateEvening, 'UTC')).toBe('2026-12-19');
    expect(localDateKey(lateEvening, 'Not/AZone')).toBe('2026-12-19');
  });

  it('fills quiet days with zero', () => {
    const series = dailySeries(
      new Map([
        ['2026-12-01', 5],
        ['2026-12-03', 7],
      ]),
      '2026-12-01',
      4,
    );
    expect(series).toEqual([5, 0, 7, 0]);
  });

  it('learns each weekday separately', () => {
    const { values, startKey } = weeklyHistory();
    const fit = fitWeekdayModel(values, startKey);
    expect(fit.means[6]).toBeGreaterThan(280);
    expect(fit.means[1]).toBeLessThan(120);
    expect(fit.stdDev).toBeGreaterThan(0);
  });

  it('gives every forecast day and the total a range around the middle value', () => {
    const { values } = weeklyHistory();
    const result = forecastDailySeries(values, '2026-12-19', 14, 'money', {
      what: 'sales',
    });
    expect(result.reliable).toBe(true);
    expect(result.days).toHaveLength(14);
    for (const day of result.days) {
      expect(day.low).not.toBeNull();
      expect(day.high).not.toBeNull();
      expect(day.low!).toBeLessThanOrEqual(day.expected!);
      expect(day.high!).toBeGreaterThanOrEqual(day.expected!);
      expect(day.low!).toBeGreaterThanOrEqual(0);
    }
    // Saturday 19 Dec is the busy weekday.
    expect(result.days[0].expected!).toBeGreaterThan(result.days[1].expected!);
    const total = result.total;
    expect(total.low!).toBeLessThan(total.expected!);
    expect(total.high!).toBeGreaterThan(total.expected!);
    // The total widens with the square root of the horizon, not linearly.
    const dayHalf = result.days[1].high! - result.days[1].expected!;
    const totalHalf = total.high! - total.expected!;
    expect(totalHalf).toBeCloseTo(dayHalf * Math.sqrt(14), 0);
    expect(result.basis).toMatch(/8 in 10/);
  });

  it('checks itself on the most recent days and says how many landed inside', () => {
    const { values } = weeklyHistory();
    const result = forecastDailySeries(values, '2026-12-19', 7, 'money', {
      what: 'sales',
    });
    expect(result.backtest).toEqual({
      days: 14,
      insideRange: expect.any(Number),
    });
    expect(result.backtest!.insideRange).toBeGreaterThan(10);
    expect(result.basis).toContain(
      `${result.backtest!.insideRange} of 14 real days`,
    );
  });

  it('counts a day outside the range as a miss in the check', () => {
    const training = new Array<number>(28).fill(100);
    training[3] = 110; // a little scatter so the range has width
    const check = backtestWeekdayModel(training, '2026-11-01', [100, 1000]);
    expect(check).toEqual({ days: 2, insideRange: 1 });
  });

  it('shows no number at all when the history is too thin, and says why', () => {
    const sparse = new Array<number>(56).fill(0);
    for (let i = 0; i < FORECAST_MIN_ACTIVE_DAYS - 1; i++) sparse[i * 4] = 50;
    const result = forecastDailySeries(sparse, '2026-12-19', 7, 'count', {
      what: 'sales',
    });
    expect(result.reliable).toBe(false);
    expect(result.total).toEqual({ expected: null, low: null, high: null });
    expect(
      result.days.every((d) => d.expected === null && d.low === null),
    ).toBe(true);
    expect(result.basis).toContain(
      `Only ${FORECAST_MIN_ACTIVE_DAYS - 1} of the last 56 days`,
    );
  });

  it('rounds counts outward so the range still holds the middle value', () => {
    const { values } = weeklyHistory();
    const result = forecastDailySeries(
      values.map((v) => v / 10),
      '2026-12-19',
      7,
      'count',
      { what: 'sales' },
    );
    for (const day of result.days) {
      expect(Number.isInteger(day.low)).toBe(true);
      expect(Number.isInteger(day.high)).toBe(true);
      expect(day.low!).toBeLessThanOrEqual(day.expected!);
      expect(day.high!).toBeGreaterThanOrEqual(day.expected!);
    }
  });

  it('forecasts product units as a prediction range scaled to the horizon', () => {
    const weekly = [3, 4, 0, 5, 6, 2, 4, 5];
    const week = forecastProductDemand(weekly, 7);
    const fortnight = forecastProductDemand(weekly, 14);
    expect(week.reliable).toBe(true);
    expect(week.expected).toBeCloseTo(3.6, 1);
    expect(fortnight.expected).toBeCloseTo(7.3, 1);
    const mean = weekly.reduce((a, b) => a + b, 0) / weekly.length;
    const sd = Math.sqrt(
      weekly.reduce((a, b) => a + (b - mean) ** 2, 0) / (weekly.length - 1),
    );
    const half = FORECAST_Z * sd * Math.sqrt(1 + 1 / weekly.length);
    expect(week.low).toBe(Math.floor(Math.max(0, mean - half)));
    expect(week.high).toBe(Math.ceil(mean + half));
    expect(fortnight.high! - fortnight.low!).toBeGreaterThan(
      week.high! - week.low!,
    );
  });

  it('gives no product range for something that rarely sells', () => {
    const result = forecastProductDemand([0, 0, 0, 5, 0, 2, 0, 0], 7);
    expect(result).toMatchObject({
      reliable: false,
      expected: null,
      low: null,
      high: null,
      activeWeeks: 2,
    });
    expect(result.basis).toContain('Sold in 2 of the last 8 weeks');
  });
});
