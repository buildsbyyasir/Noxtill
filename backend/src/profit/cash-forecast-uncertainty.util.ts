/**
 * Forecast uncertainty (S2.6: a forecast never shows a bare number). The cash forecast projects the
 * trailing average every day; real days scatter around it. This measures that scatter on the same
 * history the average came from and turns it into a band around the running total.
 *
 * Model, disclosed to the user: each future day's net flow varies around the average like the past
 * days did, independently of the others, so the running total's spread grows with the square root
 * of the number of days. The band covers about 8 in 10 outcomes (z = 1.2816) if that holds. Fewer
 * than MIN_ACTIVE_DAYS days with any recorded money means the history is too thin to size a band,
 * and the forecast says so instead of drawing a narrow one.
 */
export const BAND_COVERAGE = 0.8;
export const BAND_Z = 1.2816;
export const MIN_ACTIVE_DAYS = 7;

export interface ForecastUncertainty {
  coverage: number;
  /** Spread of one day's net flow around the average, in the business's currency. */
  dailyNetStdDev: number | null;
  historyDays: number;
  activeDays: number;
  /** False when the history is too thin to size the band; the band fields are then null. */
  reliable: boolean;
  basis: string;
}

/** Population standard deviation of daily net flow across every day of the window (quiet days count as 0). */
export function dailyNetStdDev(
  dailyNet: ReadonlyMap<string, number>,
  historyDays: number,
): number {
  if (historyDays <= 0) return 0;
  let sum = 0;
  for (const v of dailyNet.values()) sum += v;
  const mean = sum / historyDays;
  let sq = 0;
  for (const v of dailyNet.values()) sq += (v - mean) ** 2;
  const quietDays = historyDays - dailyNet.size;
  sq += quietDays * mean ** 2;
  return Math.sqrt(sq / historyDays);
}

/** Half-width of the band on the running total after `dayNumber` days (1 = the first projected day). */
export function bandHalfWidth(stdDev: number, dayNumber: number): number {
  return BAND_Z * stdDev * Math.sqrt(Math.max(1, dayNumber));
}

export function describeUncertainty(
  stdDev: number,
  historyDays: number,
  activeDays: number,
): ForecastUncertainty {
  const reliable = activeDays >= MIN_ACTIVE_DAYS;
  return {
    coverage: BAND_COVERAGE,
    dailyNetStdDev: reliable ? Math.round(stdDev * 100) / 100 : null,
    historyDays,
    activeDays,
    reliable,
    basis: reliable
      ? `The range covers about 8 in 10 outcomes if the next days vary the way the last ${historyDays} did. It widens the further out it looks.`
      : `Only ${activeDays} of the last ${historyDays} days have recorded sales or expenses, too few to say how far the real numbers could move from this projection.`,
  };
}
