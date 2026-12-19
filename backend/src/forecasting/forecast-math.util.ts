import {
  FORECAST_BACKTEST_DAYS,
  FORECAST_COVERAGE,
  FORECAST_MIN_ACTIVE_DAYS,
  FORECAST_PRODUCT_MIN_ACTIVE_WEEKS,
  FORECAST_Z,
} from './forecasting.constants';

/**
 * Pure forecasting math (no I/O), so every number on the screen can be checked by a unit test.
 *
 * Daily model, disclosed to the user: each weekday is expected to look like the average of that
 * weekday over the history (so a quiet Monday and a busy Saturday are not blended), and real days
 * scatter around that average the way past days did. The scatter is the standard deviation of the
 * history's leftovers after the weekday averages are taken out. A day's range is the expected
 * value plus or minus z times that scatter; a total over N days widens with the square root of N.
 * The most recent days are also replayed against a model fitted without them, and the screen
 * reports how many of those real days fell inside their range, so the stated 8 in 10 is checked
 * against this business's own data rather than assumed.
 */

export type RoundMode = 'money' | 'count';

export interface ForecastRange {
  /** Middle of the range. Never shown without `low` and `high`. */
  expected: number | null;
  low: number | null;
  high: number | null;
}

export interface DailyForecastPoint extends ForecastRange {
  date: string;
}

export interface BacktestResult {
  days: number;
  insideRange: number;
}

export interface SeriesForecast {
  reliable: boolean;
  coverage: number;
  historyDays: number;
  /** Days in the history with any recorded value. */
  activeDays: number;
  days: DailyForecastPoint[];
  total: ForecastRange;
  backtest: BacktestResult | null;
  basis: string;
}

export interface ProductDemandForecast extends ForecastRange {
  reliable: boolean;
  activeWeeks: number;
  weeks: number;
  basis: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

/** The calendar date (YYYY-MM-DD) of an instant in an IANA time zone; falls back to UTC. */
export function localDateKey(instant: Date, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(instant);
  } catch {
    return instant.toISOString().slice(0, 10);
  }
}

/** `key` moved by `days` calendar days. */
export function addDays(key: string, days: number): string {
  return new Date(Date.parse(`${key}T00:00:00.000Z`) + days * DAY_MS)
    .toISOString()
    .slice(0, 10);
}

/** 0 = Sunday … 6 = Saturday, for a calendar date key. */
export function weekdayOf(key: string): number {
  return new Date(`${key}T00:00:00.000Z`).getUTCDay();
}

/** One value per calendar day from `startKey` for `days` days; days with no entry count as 0. */
export function dailySeries(
  byDate: ReadonlyMap<string, number>,
  startKey: string,
  days: number,
): number[] {
  const out: number[] = [];
  for (let i = 0; i < days; i++)
    out.push(byDate.get(addDays(startKey, i)) ?? 0);
  return out;
}

interface WeekdayFit {
  means: number[];
  stdDev: number;
}

/** Weekday averages and the scatter of the leftovers around them. */
export function fitWeekdayModel(
  values: number[],
  startKey: string,
): WeekdayFit {
  const startWeekday = weekdayOf(startKey);
  const sums = new Array<number>(7).fill(0);
  const counts = new Array<number>(7).fill(0);
  values.forEach((v, i) => {
    const w = (startWeekday + i) % 7;
    sums[w] += v;
    counts[w] += 1;
  });
  const means = sums.map((s, w) => (counts[w] ? s / counts[w] : 0));
  let sq = 0;
  values.forEach((v, i) => {
    const w = (startWeekday + i) % 7;
    sq += (v - means[w]) ** 2;
  });
  // Seven averages were fitted from the same data, so divide by n - 7 (not n) to avoid
  // understating the scatter on short histories.
  const dof =
    values.length > 7 ? values.length - 7 : Math.max(1, values.length);
  return { means, stdDev: Math.sqrt(sq / dof) };
}

function roundValue(value: number, mode: RoundMode): number {
  return mode === 'money' ? round2(value) : round1(value);
}

function rangeFor(
  expected: number,
  halfWidth: number,
  mode: RoundMode,
): ForecastRange {
  const low = Math.max(0, expected - halfWidth);
  const high = expected + halfWidth;
  return {
    expected: roundValue(expected, mode),
    low: mode === 'money' ? round2(low) : Math.floor(low),
    high: mode === 'money' ? round2(high) : Math.ceil(high),
  };
}

/** How many of `actual` days fell inside the ranges a model fitted on `training` would have drawn. */
export function backtestWeekdayModel(
  training: number[],
  trainingStartKey: string,
  actual: number[],
): BacktestResult {
  const fit = fitWeekdayModel(training, trainingStartKey);
  const half = FORECAST_Z * fit.stdDev;
  const firstKey = addDays(trainingStartKey, training.length);
  let inside = 0;
  actual.forEach((v, i) => {
    const expected = fit.means[weekdayOf(addDays(firstKey, i))];
    const low = Math.max(0, expected - half);
    const high = expected + half;
    // A tiny tolerance so a value equal to a rounded edge is not counted as a miss.
    if (v >= low - 1e-9 && v <= high + 1e-9) inside += 1;
  });
  return { days: actual.length, insideRange: inside };
}

/**
 * Forecast `horizon` days starting at `firstForecastKey` from `history` (one value per day,
 * oldest first, ending the day before `firstForecastKey`).
 */
export function forecastDailySeries(
  history: number[],
  firstForecastKey: string,
  horizon: number,
  mode: RoundMode,
  labels: { what: string },
): SeriesForecast {
  const historyStartKey = addDays(firstForecastKey, -history.length);
  const activeDays = history.filter((v) => v !== 0).length;
  const reliable = activeDays >= FORECAST_MIN_ACTIVE_DAYS;

  if (!reliable) {
    const days: DailyForecastPoint[] = [];
    for (let i = 0; i < horizon; i++)
      days.push({
        date: addDays(firstForecastKey, i),
        expected: null,
        low: null,
        high: null,
      });
    return {
      reliable,
      coverage: FORECAST_COVERAGE,
      historyDays: history.length,
      activeDays,
      days,
      total: { expected: null, low: null, high: null },
      backtest: null,
      basis: `Only ${activeDays} of the last ${history.length} days have recorded ${labels.what}. At least ${FORECAST_MIN_ACTIVE_DAYS} are needed before a range can be worked out, so no forecast is shown yet.`,
    };
  }

  const fit = fitWeekdayModel(history, historyStartKey);
  const dayHalf = FORECAST_Z * fit.stdDev;
  const days: DailyForecastPoint[] = [];
  let totalExpected = 0;
  for (let i = 0; i < horizon; i++) {
    const key = addDays(firstForecastKey, i);
    const expected = fit.means[weekdayOf(key)];
    totalExpected += expected;
    days.push({ date: key, ...rangeFor(expected, dayHalf, mode) });
  }
  const total = rangeFor(
    totalExpected,
    dayHalf * Math.sqrt(Math.max(1, horizon)),
    mode,
  );

  let backtest: BacktestResult | null = null;
  const trainingLength = history.length - FORECAST_BACKTEST_DAYS;
  if (trainingLength >= 28) {
    backtest = backtestWeekdayModel(
      history.slice(0, trainingLength),
      historyStartKey,
      history.slice(trainingLength),
    );
  }

  const check = backtest
    ? ` Checked on your last ${backtest.days} days: ${backtest.insideRange} of ${backtest.days} real days landed inside their range.`
    : '';
  return {
    reliable,
    coverage: FORECAST_COVERAGE,
    historyDays: history.length,
    activeDays,
    days,
    total,
    backtest,
    basis: `Each weekday is expected to look like the average of that weekday over the last ${history.length} days. The range is meant to hold about 8 in 10 outcomes if the coming days vary the way past days did, and the total's range widens with the number of days.${check}`,
  };
}

/**
 * Units a product is likely to sell over `horizonDays`, from its weekly units (oldest first).
 * Uses a prediction interval (mean ± z · s · √(1 + 1/n)), scaled from one week to the horizon.
 */
export function forecastProductDemand(
  weeklyUnits: number[],
  horizonDays: number,
): ProductDemandForecast {
  const n = weeklyUnits.length;
  const activeWeeks = weeklyUnits.filter((u) => u > 0).length;
  if (n < 2 || activeWeeks < FORECAST_PRODUCT_MIN_ACTIVE_WEEKS) {
    return {
      reliable: false,
      expected: null,
      low: null,
      high: null,
      activeWeeks,
      weeks: n,
      basis: `Sold in ${activeWeeks} of the last ${n} weeks. At least ${FORECAST_PRODUCT_MIN_ACTIVE_WEEKS} are needed for a range.`,
    };
  }
  const mean = weeklyUnits.reduce((a, b) => a + b, 0) / n;
  const variance =
    weeklyUnits.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1);
  const weeksAhead = horizonDays / 7;
  const half =
    FORECAST_Z *
    Math.sqrt(variance) *
    Math.sqrt(weeksAhead) *
    Math.sqrt(1 + 1 / n);
  return {
    reliable: true,
    ...rangeFor(mean * weeksAhead, half, 'count'),
    activeWeeks,
    weeks: n,
    basis: `From weekly units over the last ${n} weeks (sold in ${activeWeeks} of them).`,
  };
}
