/**
 * AI Forecasting (SIGNAL module 16). Rule from the SIGNAL register: a forecast shows its
 * uncertainty and is never a bare number. Every figure this module returns is either a range
 * (low, high) with the middle value beside it, or null with a plain reason why.
 */

/** Horizons the screen offers, in days. */
export const FORECAST_HORIZONS = [7, 14, 30] as const;
export type ForecastHorizon = (typeof FORECAST_HORIZONS)[number];
export const FORECAST_DEFAULT_HORIZON: ForecastHorizon = 14;

/** Days of history the daily forecasts learn from: eight full weeks, so each weekday has 8 samples. */
export const FORECAST_HISTORY_DAYS = 56;

/** Most recent days held back to check how often real days landed inside the range. */
export const FORECAST_BACKTEST_DAYS = 14;

/** Fewer days than this with a completed sale and the history is too thin to size a range. */
export const FORECAST_MIN_ACTIVE_DAYS = 14;

/** Product demand learns from weekly unit counts over this many weeks. */
export const FORECAST_PRODUCT_WEEKS = 8;
/** A product needs sales in at least this many of those weeks for a range. */
export const FORECAST_PRODUCT_MIN_ACTIVE_WEEKS = 4;
/** Products shown, by units sold in the history window. */
export const FORECAST_TOP_PRODUCTS = 10;

/** The ranges are meant to cover about 8 in 10 outcomes (two-sided normal z for 80%). */
export const FORECAST_COVERAGE = 0.8;
export const FORECAST_Z = 1.2816;

/** Kind passed to AiInfraService for the written explanation (registered as `inventory.forecast`). */
export const FORECAST_EXPLAIN_KIND = 'forecast_explain';
