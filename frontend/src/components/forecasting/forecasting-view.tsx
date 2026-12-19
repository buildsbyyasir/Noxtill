"use client";

import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { AlertTriangle, CircleHelp, RefreshCw, Sparkles, TrendingUp } from "lucide-react";
import {
  FORECAST_HORIZONS,
  explainForecast,
  fetchForecastOverview,
  type ForecastExplanation,
  type ForecastHorizon,
  type ForecastRange,
  type ProductForecastRow,
  type SeriesForecast,
  type StockStatus,
} from "@/lib/forecasting-api";
import { ApiError } from "@/lib/api-client";

/**
 * AI Forecasting (SIGNAL module 16). Rule: a forecast shows its uncertainty and is never a bare
 * number. Every figure on this screen is a range; the middle value only ever appears next to its
 * range, and a forecast without enough history shows the reason instead of a number.
 */

function formatMoney(value: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 0 }).format(value);
  } catch {
    return `${Math.round(value)} ${currency}`;
  }
}

function formatCount(value: number): string {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format(value);
}

/** Calendar date keys (YYYY-MM-DD) are already in the business's time zone: format them as-is. */
function formatDay(key: string, withWeekday = false): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    ...(withWeekday ? { weekday: "short" as const } : {}),
    timeZone: "UTC",
  }).format(new Date(`${key}T00:00:00.000Z`));
}

function rangeText(range: ForecastRange, format: (n: number) => string): string | null {
  if (range.low == null || range.high == null) return null;
  return `${format(range.low)} to ${format(range.high)}`;
}

const STOCK_LABEL: Record<StockStatus, { text: string; tone: string }> = {
  covered: { text: "Stock covers the range", tone: "text-[var(--app-success,#12A150)]" },
  may_run_short: { text: "May run short at the high end", tone: "text-[#B54708]" },
  likely_short: { text: "Likely to run short", tone: "text-[var(--app-danger)]" },
};

function RangeCard({
  title,
  series,
  format,
  horizonDays,
}: {
  title: string;
  series: SeriesForecast;
  format: (n: number) => string;
  horizonDays: number;
}) {
  const range = rangeText(series.total, format);
  return (
    <article className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-5">
      <h2 className="text-sm font-medium text-[var(--app-text-muted)]">{title}</h2>
      {range && series.total.expected != null ? (
        <>
          <p className="mt-2 text-xs text-[var(--app-text-faint)]">Likely between</p>
          <p className="text-2xl font-semibold tabular-nums text-[var(--app-text)]">{range}</p>
          <p className="mt-1 text-xs text-[var(--app-text-faint)]">
            Middle of the range {format(series.total.expected)} · next {horizonDays} days · about 8 in 10 outcomes
          </p>
        </>
      ) : (
        <>
          <p className="mt-2 text-lg font-semibold text-[var(--app-text)]">Not enough history yet</p>
          <p className="mt-1 text-xs leading-5 text-[var(--app-text-muted)]">{series.basis}</p>
        </>
      )}
    </article>
  );
}

function AccuracyCard({ series }: { series: SeriesForecast }) {
  return (
    <article className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-5">
      <h2 className="text-sm font-medium text-[var(--app-text-muted)]">How well the range held recently</h2>
      {series.backtest ? (
        <>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-[var(--app-text)]">
            {series.backtest.insideRange} of {series.backtest.days} days
          </p>
          <p className="mt-1 text-xs leading-5 text-[var(--app-text-faint)]">
            Real daily sales that landed inside the range a forecast made without those days would have drawn. About 8 in{" "}
            10 is what the range aims for.
          </p>
        </>
      ) : (
        <>
          <p className="mt-2 text-lg font-semibold text-[var(--app-text)]">Not checked yet</p>
          <p className="mt-1 text-xs leading-5 text-[var(--app-text-muted)]">
            The check needs a reliable sales forecast first.
          </p>
        </>
      )}
    </article>
  );
}

function DailyBandChart({ series, currency }: { series: SeriesForecast; currency: string }) {
  const days = series.days.filter((d) => d.low != null && d.high != null && d.expected != null);
  if (!series.reliable || days.length === 0) return null;
  const W = 640;
  const H = 180;
  const left = 56;
  const right = 12;
  const top = 12;
  const plotH = 132;
  const max = Math.max(1, ...days.map((d) => d.high as number));
  const x = (i: number) => left + (i * (W - left - right)) / Math.max(1, days.length - 1);
  const y = (v: number) => top + plotH * (1 - v / max);
  const band = [
    ...days.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(d.high as number).toFixed(1)}`),
    ...days
      .map((d, i) => ({ d, i }))
      .reverse()
      .map(({ d, i }) => `L${x(i).toFixed(1)} ${y(d.low as number).toFixed(1)}`),
    "Z",
  ].join(" ");
  const line = days.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(d.expected as number).toFixed(1)}`).join(" ");
  const grid = [max, max / 2, 0];
  return (
    <section className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-5">
      <h2 className="font-semibold text-[var(--app-text)]">Daily sales, likely range</h2>
      <p className="mt-1 text-xs text-[var(--app-text-faint)]">
        Shaded: the range each day is likely to fall in. Line: the middle of that range.
      </p>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="mt-3 h-auto w-full"
        role="img"
        aria-label={`Daily sales forecast from ${formatDay(days[0].date)} to ${formatDay(days[days.length - 1].date)}, shown as a shaded range`}
      >
        {grid.map((v) => (
          <g key={v}>
            <line x1={left} x2={W - right} y1={y(v)} y2={y(v)} stroke="var(--app-border)" strokeWidth={1} />
            <text x={left - 6} y={y(v) + 3.5} textAnchor="end" fontSize={10} fill="var(--app-text-faint)">
              {formatMoney(v, currency)}
            </text>
          </g>
        ))}
        <path d={band} fill="var(--app-primary)" fillOpacity={0.16} />
        <path d={line} fill="none" stroke="var(--app-primary)" strokeWidth={2} />
        {days.map((d, i) => (
          <circle key={d.date} cx={x(i)} cy={y(d.expected as number)} r={2.5} fill="var(--app-primary)">
            <title>
              {`${formatDay(d.date, true)}: likely ${formatMoney(d.low as number, currency)} to ${formatMoney(d.high as number, currency)}`}
            </title>
          </circle>
        ))}
        <text x={left} y={H - 8} fontSize={10} fill="var(--app-text-faint)">
          {formatDay(days[0].date, true)}
        </text>
        <text x={W - right} y={H - 8} fontSize={10} textAnchor="end" fill="var(--app-text-faint)">
          {formatDay(days[days.length - 1].date, true)}
        </text>
      </svg>
    </section>
  );
}

function ProductTable({ products, horizonDays }: { products: ProductForecastRow[]; horizonDays: number }) {
  return (
    <section className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-5">
      <h2 className="font-semibold text-[var(--app-text)]">Product demand, next {horizonDays} days</h2>
      <p className="mt-1 text-xs text-[var(--app-text-faint)]">Your best sellers over the last 8 weeks, with the units they are likely to sell.</p>
      {products.length === 0 ? (
        <p className="mt-4 text-sm text-[var(--app-text-muted)]">No product sales recorded in the last 8 weeks.</p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--app-border)] text-xs text-[var(--app-text-faint)]">
                <th className="py-2 pr-3 font-medium">Product</th>
                <th className="py-2 pr-3 font-medium">Likely units</th>
                <th className="py-2 pr-3 font-medium">Stock on hand</th>
                <th className="py-2 font-medium">Stock check</th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => {
                const range = rangeText(p.forecast, formatCount);
                return (
                  <tr key={p.productId} className="border-b border-[var(--app-border)] last:border-0 align-top">
                    <td className="py-3 pr-3 font-medium text-[var(--app-text)]">{p.name}</td>
                    <td className="py-3 pr-3 tabular-nums text-[var(--app-text)]">
                      {range ?? <span className="text-[var(--app-text-muted)]">Not enough history</span>}
                      <p className="mt-0.5 text-xs text-[var(--app-text-faint)]">{p.forecast.basis}</p>
                    </td>
                    <td className="py-3 pr-3 tabular-nums text-[var(--app-text)]">
                      {p.stockQty == null ? <span className="text-[var(--app-text-muted)]">Not tracked</span> : formatCount(p.stockQty)}
                    </td>
                    <td className="py-3">
                      {p.stockStatus ? (
                        <span className={`text-sm font-medium ${STOCK_LABEL[p.stockStatus].tone}`}>{STOCK_LABEL[p.stockStatus].text}</span>
                      ) : (
                        <span className="text-sm text-[var(--app-text-muted)]">Not available</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function ExplanationPanel({ horizon }: { horizon: ForecastHorizon }) {
  const [result, setResult] = useState<{ horizon: ForecastHorizon; data: ForecastExplanation } | null>(null);
  const mutation = useMutation({
    mutationFn: () => explainForecast(horizon),
    onSuccess: (data) => setResult({ horizon, data }),
  });
  const shown = result && result.horizon === horizon ? result.data : null;
  const error = mutation.error;
  return (
    <section className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold text-[var(--app-text)]">What this forecast means</h2>
          <p className="mt-1 text-xs text-[var(--app-text-faint)]">
            Noxtill AI puts the ranges above into plain words. It can only quote figures from them. Uses AI credits.
          </p>
        </div>
        <button
          type="button"
          onClick={() => mutation.mutate()}
          disabled={mutation.isPending}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[var(--app-primary)] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
        >
          <Sparkles className="h-4 w-4" aria-hidden />
          {mutation.isPending ? "Writing…" : shown ? "Explain again" : "Explain with Noxtill AI"}
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-4 rounded-lg bg-[var(--app-danger-bg)] p-3 text-sm text-[var(--app-danger)]">
          {error instanceof ApiError ? error.message : "The explanation could not be written. The ranges above are unaffected."}
        </p>
      )}
      {shown &&
        (shown.available ? (
          <div className="mt-4 rounded-lg bg-[var(--app-surface-muted)] p-4">
            <p className="text-sm leading-6 text-[var(--app-text)]">{shown.summary}</p>
            {shown.points.length > 0 && (
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6 text-[var(--app-text)]">
                {shown.points.map((point) => (
                  <li key={point}>{point}</li>
                ))}
              </ul>
            )}
            <p className="mt-3 text-xs text-[var(--app-text-faint)]">{shown.note}</p>
          </div>
        ) : (
          <p className="mt-4 text-sm text-[var(--app-text-muted)]">{shown.reason}</p>
        ))}
    </section>
  );
}

export function ForecastingView() {
  const [horizon, setHorizon] = useState<ForecastHorizon>(14);
  const query = useQuery({
    queryKey: ["forecasting", "overview", horizon],
    queryFn: () => fetchForecastOverview(horizon),
  });
  const data = query.data;
  const money = (n: number) => formatMoney(n, data?.currency ?? "USD");
  const shortProducts = data?.products.filter((p) => p.stockStatus === "likely_short" || p.stockStatus === "may_run_short") ?? [];

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-col gap-6 p-5 md:p-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--app-primary)]">AI</p>
          <h1 className="mt-2 text-2xl font-bold text-[var(--app-text)] md:text-3xl">AI Forecasting</h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-[var(--app-text-muted)]">
            Likely sales, orders and product demand for the coming days, worked out from your own completed sales. Every forecast is
            a range, because the future is never one exact number.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Forecast horizon" className="inline-flex rounded-lg border border-[var(--app-border)] p-0.5">
            {FORECAST_HORIZONS.map((h) => (
              <button
                key={h}
                type="button"
                aria-pressed={horizon === h}
                onClick={() => setHorizon(h)}
                className={`min-h-[40px] rounded-md px-3 text-sm font-medium ${
                  horizon === h ? "bg-[var(--app-primary)] text-white" : "text-[var(--app-text-muted)] hover:bg-[var(--app-surface-muted)]"
                }`}
              >
                {h} days
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => void query.refetch()}
            disabled={query.isFetching}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[var(--app-border)] px-3 py-2 text-sm font-medium text-[var(--app-text)] hover:bg-[var(--app-surface-muted)] disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${query.isFetching ? "animate-spin" : ""}`} aria-hidden />
            Refresh
          </button>
        </div>
      </header>

      {query.isLoading ? (
        <p className="text-sm text-[var(--app-text-muted)]">Working out the forecast…</p>
      ) : query.isError ? (
        <section
          role="alert"
          className="rounded-xl border border-[var(--app-danger-border)] bg-[var(--app-danger-bg)] p-5 text-sm text-[var(--app-danger)]"
        >
          Could not load the forecast. {query.error.message}
        </section>
      ) : data ? (
        <>
          <p className="text-xs text-[var(--app-text-faint)]">
            {formatDay(data.firstDay, true)} to {formatDay(data.lastDay, true)} · days in {data.timezone}
          </p>
          <section className="grid gap-3 md:grid-cols-3" aria-label="Forecast totals">
            <RangeCard title="Sales" series={data.revenue} format={money} horizonDays={data.horizonDays} />
            <RangeCard title="Completed orders" series={data.orders} format={formatCount} horizonDays={data.horizonDays} />
            <AccuracyCard series={data.revenue} />
          </section>

          {shortProducts.length > 0 && (
            <section className="flex items-start gap-3 rounded-xl border border-[#FEC84B] bg-[#FFFAEB] p-4 text-sm text-[#93370D]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              <p>
                Stock on hand may not cover the likely demand for {shortProducts.map((p) => p.name).join(", ")}. See the stock check
                below.
              </p>
            </section>
          )}

          <DailyBandChart series={data.revenue} currency={data.currency} />
          <ProductTable products={data.products} horizonDays={data.horizonDays} />
          <ExplanationPanel horizon={horizon} />

          <section className="rounded-xl border border-dashed border-[var(--app-border)] p-5">
            <div className="flex items-center gap-2 text-[var(--app-text-muted)]">
              <CircleHelp className="h-4 w-4" aria-hidden />
              <h2 className="text-sm font-semibold">How this is worked out</h2>
            </div>
            <ul className="mt-3 list-disc space-y-1.5 pl-5 text-xs leading-5 text-[var(--app-text-muted)]">
              <li>
                <TrendingUp className="mr-1 inline h-3 w-3" aria-hidden />
                {data.revenue.basis}
              </li>
              {data.disclosures.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </section>
        </>
      ) : null}
    </main>
  );
}
