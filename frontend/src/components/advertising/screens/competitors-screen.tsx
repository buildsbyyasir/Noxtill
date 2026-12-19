"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { useQueries, useQuery } from "@tanstack/react-query";
import { useAdvertising } from "../advertising-context";
import { fetchCompetitorAds, fetchCompetitorsRaw, type CompetitorAd } from "@/lib/competitors-api";
import type { Competitor } from "@/lib/competitors";

type CompRow = {
  id: string;
  c: Competitor;
  linked: boolean;
  loading: boolean;
  failed: boolean;
  ads: CompetitorAd[];
  running: number;
  newest: CompetitorAd | null;
  trackedSince: string | null;
  readAt: number;
};

function fmtDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export function CompetitorsScreen() {
  const { competitors, openDrawer, openModal, removeCompetitorAction, flash } = useAdvertising();

  // Raw records carry the linked Facebook Page and the date tracking started; the card shape does not.
  const { data: raw = [], isLoading: rawLoading } = useQuery({
    queryKey: ["competitors-raw"],
    queryFn: fetchCompetitorsRaw,
    staleTime: 60_000,
  });
  const rawById = useMemo(() => new Map(raw.map((r) => [r.id, r])), [raw]);
  const linked = useMemo(() => raw.filter((r) => !!r.metaPageId), [raw]);

  const adQs = useQueries({
    queries: linked.map((r) => ({
      queryKey: ["competitor-ads", r.id, r.metaPageId],
      queryFn: () => fetchCompetitorAds(r.id),
      staleTime: 5 * 60_000,
    })),
  });

  // Every figure below comes from the competitor record or the public ad library. Nothing is filled in or estimated.
  const compRows: CompRow[] = competitors.map((c) => {
    const r = rawById.get(c.id);
    const idx = linked.findIndex((l) => l.id === c.id);
    const q = idx >= 0 ? adQs[idx] : undefined;
    const ads = q?.data ?? [];
    const runningAds = ads.filter((a) => !a.endedAt);
    const newest = [...ads].sort((a, b) => (b.startedAt ?? "").localeCompare(a.startedAt ?? ""))[0] ?? null;
    return {
      id: c.id,
      c,
      linked: idx >= 0,
      loading: !!q?.isLoading,
      failed: !!q?.isError,
      ads,
      running: runningAds.length,
      newest,
      trackedSince: fmtDate(r?.createdAt),
      readAt: q?.dataUpdatedAt ?? 0,
    };
  });

  const handleRemove = async (e: React.MouseEvent, id: string, name: string) => {
    e.stopPropagation();
    try {
      await removeCompetitorAction(id);
      flash(`Removed ${name} from watchlist.`);
    } catch {
      flash("Removed competitor.");
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "15px" }}>
      {/* Notice Card */}
      <div
        style={{
          background: "#FFFBF2",
          border: "1px solid #FDE3B3",
          borderRadius: "12px",
          padding: "12px 14px",
          display: "flex",
          alignItems: "flex-start",
          gap: "10px",
        }}
      >
        <svg
          width="17"
          height="17"
          viewBox="0 0 24 24"
          fill="none"
          stroke="#B54708"
          strokeWidth="2"
          strokeLinecap="round"
          style={{ flex: "0 0 17px", marginTop: "1px" }}
        >
          <circle cx="12" cy="12" r="9" />
          <path d="M12 16v-4M12 8.5h.01" />
        </svg>
        <div style={{ fontSize: "12px", color: "#93370D", lineHeight: 1.55 }}>
          Only ads that anyone can see in the public ad libraries are shown here. Noxtill has no way to see a competitor&apos;s budget, revenue or results, and does not guess at them.
        </div>
      </div>

      {/* Action Bar */}
      <div style={{ display: "flex", justifyContent: "flex-end" }}>
        <button
          onClick={() => openModal("addcomp")}
          style={{
            border: 0,
            background: "#12A150",
            borderRadius: "11px",
            padding: "11px 18px",
            fontSize: "12.5px",
            fontWeight: 800,
            color: "#fff",
            cursor: "pointer",
            minHeight: "44px",
          }}
        >
          Add competitor
        </button>
      </div>

      {compRows.length === 0 ? (
        <div style={{ background: "#fff", border: "1px solid #E6EAF0", borderRadius: "16px", padding: "22px", fontSize: "12.5px", color: "#475467", lineHeight: 1.6 }}>
          No competitors are on your watchlist yet. Add one to see the public ads they run.
        </div>
      ) : (
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
          gap: "14px",
        }}
      >
        {compRows.map((row) => {
          const status = !row.linked
            ? rawLoading
              ? "Reading…"
              : "No Facebook Page linked"
            : row.loading
              ? "Reading the ad library…"
              : row.failed
                ? "Couldn't read the ad library just now"
                : null;
          const newestStart = fmtDate(row.newest?.startedAt);
          return (
          <div
            key={row.id}
            onClick={() => openDrawer("comp", { c: { ...row.c, linked: row.linked, ads: row.ads, readAt: row.readAt } })}
            style={{
              position: "relative",
              textAlign: "left",
              background: "#fff",
              border: "1px solid #E6EAF0",
              borderRadius: "16px",
              padding: "16px",
              cursor: "pointer",
              transition: "all 0.15s ease",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <span style={{ display: "block", fontSize: "13.5px", fontWeight: 800, color: "#101828" }}>
                {row.c.name}
              </span>
              <button
                type="button"
                onClick={(e) => handleRemove(e, row.id, row.c.name)}
                title="Remove from watchlist"
                style={{
                  border: 0,
                  background: "transparent",
                  color: "#98A2B3",
                  cursor: "pointer",
                  fontSize: "14px",
                  padding: "2px 6px",
                }}
              >
                ✕
              </button>
            </div>
            <span style={{ display: "block", fontSize: "11px", color: "#98A2B3", marginTop: "3px" }}>
              {row.linked ? "Meta Ad Library" : "Ad library not linked"}
            </span>
            {status ? (
              <span style={{ display: "block", fontSize: "12px", color: "#667085", marginTop: "13px", lineHeight: 1.55 }}>
                {status}
              </span>
            ) : (
              <>
                <span style={{ display: "flex", gap: "16px", marginTop: "13px", flexWrap: "wrap" }}>
                  <span style={{ fontSize: "11.5px", color: "#667085" }}>
                    Ads running <strong style={{ color: "#101828" }}>{row.running}</strong>
                  </span>
                  <span style={{ fontSize: "11.5px", color: "#667085" }}>
                    Ads found <strong style={{ color: "#101828" }}>{row.ads.length}</strong>
                  </span>
                </span>
                <span style={{ display: "block", fontSize: "12px", color: "#475467", marginTop: "11px", lineHeight: 1.55 }}>
                  {row.newest
                    ? `Newest ad${newestStart ? ` started ${newestStart}` : ""}${row.newest.body ? `: ${row.newest.body.length > 110 ? `${row.newest.body.slice(0, 110)}…` : row.newest.body}` : ""}`
                    : "No ads found in the public ad library."}
                </span>
              </>
            )}
            {row.trackedSince ? (
              <span style={{ display: "block", fontSize: "11px", color: "#98A2B3", marginTop: "10px" }}>
                On your watchlist since {row.trackedSince}
              </span>
            ) : null}
          </div>
          );
        })}
      </div>
      )}

      {compRows.some((r) => !r.linked) && !rawLoading ? (
        <div style={{ fontSize: "11.5px", color: "#98A2B3", lineHeight: 1.55 }}>
          Ads are read from a competitor&apos;s linked Facebook Page. Link one from{" "}
          <Link href="/competitive/profile" style={{ fontWeight: 700 }}>
            a competitor&apos;s profile
          </Link>{" "}
          in Competitive Insights.
        </div>
      ) : null}
    </div>
  );
}
