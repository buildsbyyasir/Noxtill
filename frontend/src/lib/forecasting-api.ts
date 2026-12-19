import { apiFetch } from "@/lib/api-client";

export type ForecastHorizon = 7 | 14 | 30;
export const FORECAST_HORIZONS: ForecastHorizon[] = [7, 14, 30];

/** A forecast is always a range. `expected` is the middle of it and is never shown on its own. */
export interface ForecastRange {
  expected: number | null;
  low: number | null;
  high: number | null;
}

export interface DailyForecastPoint extends ForecastRange {
  date: string;
}

export interface SeriesForecast {
  reliable: boolean;
  coverage: number;
  historyDays: number;
  activeDays: number;
  days: DailyForecastPoint[];
  total: ForecastRange;
  backtest: { days: number; insideRange: number } | null;
  basis: string;
}

export interface ProductDemandForecast extends ForecastRange {
  reliable: boolean;
  activeWeeks: number;
  weeks: number;
  basis: string;
}

export type StockStatus = "covered" | "may_run_short" | "likely_short";

export interface ProductForecastRow {
  productId: string;
  name: string;
  kind: "product" | "service" | null;
  unitsInHistory: number;
  stockQty: number | null;
  stockStatus: StockStatus | null;
  forecast: ProductDemandForecast;
}

export interface ForecastOverview {
  generatedAt: string;
  currency: string;
  timezone: string;
  horizonDays: number;
  firstDay: string;
  lastDay: string;
  historyDays: number;
  revenue: SeriesForecast;
  orders: SeriesForecast;
  products: ProductForecastRow[];
  disclosures: string[];
}

export interface ForecastExplanation {
  available: boolean;
  reason: string | null;
  summary: string | null;
  points: string[];
  generatedAt: string;
  note: string;
}

export function fetchForecastOverview(horizonDays: ForecastHorizon): Promise<ForecastOverview> {
  return apiFetch<ForecastOverview>(`/forecasting/overview?horizonDays=${horizonDays}`);
}

export function explainForecast(horizonDays: ForecastHorizon): Promise<ForecastExplanation> {
  return apiFetch<ForecastExplanation>("/forecasting/explain", {
    method: "POST",
    body: JSON.stringify({ horizonDays }),
  });
}
