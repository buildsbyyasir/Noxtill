"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle } from "lucide-react";
import { fetchOrders, type LiveOrder } from "@/lib/orders-api";
import { useSession } from "@/lib/session";
import { useNow } from "@/hooks/use-now";
import { formatCurrency } from "@/lib/format";

/**
 * Exception Center (LEDGER sales bug 10). The app has no per-order-type promise time, so this
 * screen does not invent one: the person picks the wait they consider too long, and the screen
 * lists real orders that are past it. Two kinds of exception, both read from real orders:
 * - open orders (pending, confirmed, in progress) waiting longer than the chosen limit;
 * - completed orders that still have a balance to collect.
 */
const LIMITS = [15, 30, 60, 120, 240];
const OPEN: LiveOrder["status"][] = ["pending", "confirmed", "in_progress"];

const card: React.CSSProperties = { background: "var(--app-surface)", border: "1px solid var(--app-border)", borderRadius: 16 };
const selectStyle: React.CSSProperties = { border: "1px solid var(--app-border)", background: "var(--app-surface)", borderRadius: 10, padding: "9px 12px", fontSize: 12.5, fontWeight: 600, color: "var(--app-text-muted)", minHeight: 40 };

function minutesSince(iso: string, now: number) {
  return Math.max(0, Math.round((now - new Date(iso).getTime()) / 60_000));
}

export function ExceptionCenterView() {
  const session = useSession();
  const now = useNow();
  const [limit, setLimit] = useState(30);
  const [since] = useState(() => new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString());
  const { data: orders, isPending, error } = useQuery({ queryKey: ["orders", "exceptions", since], queryFn: () => fetchOrders({ from: since, limit: 500 }), refetchInterval: 60_000 });

  const late = useMemo(
    () => (orders ?? []).filter((o) => OPEN.includes(o.status) && minutesSince(o.createdAt, now) > limit).sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    [orders, now, limit],
  );
  const unpaid = useMemo(() => (orders ?? []).filter((o) => o.status === "completed" && o.balance > 0.005).sort((a, b) => a.createdAt.localeCompare(b.createdAt)), [orders]);

  const row = (o: LiveOrder, note: string) => (
    <li key={o.id} className="flex flex-wrap items-center gap-3 p-[11px_15px]" style={{ borderTop: "1px solid var(--app-border)" }}>
      <span className="text-[13px] font-extrabold" style={{ color: "var(--app-text)" }}>#{o.orderNo}</span>
      <span className="text-[12.5px]" style={{ color: "var(--app-text-muted)" }}>{o.customerName}</span>
      <span className="text-[12px]" style={{ color: "var(--app-text-disabled)" }}>
        {o.orderType.replace("_", " ")} · {o.status.replace("_", " ")}
      </span>
      <span className="ms-auto text-[12.5px] font-bold" style={{ color: "var(--app-warning-text)" }}>{note}</span>
      <Link href="/orders" className="text-[12px] font-bold" style={{ color: "var(--app-primary)" }}>
        Open orders
      </Link>
    </li>
  );

  return (
    <main className="flex flex-col gap-[15px] px-[22px] pb-[26px] pt-4">
      <div className="flex flex-wrap items-center gap-2.5">
        <h2 className="m-0 text-[19px] font-extrabold" style={{ color: "var(--app-text)", letterSpacing: "-.4px" }}>Exception Center</h2>
        <label className="ms-auto flex items-center gap-2 text-[12.5px] font-semibold" style={{ color: "var(--app-text-muted)" }}>
          Flag open orders waiting longer than
          <select value={limit} onChange={(e) => setLimit(Number(e.target.value))} style={selectStyle} aria-label="Waiting time limit">
            {LIMITS.map((m) => (
              <option key={m} value={m}>
                {m < 60 ? `${m} min` : `${m / 60} h`}
              </option>
            ))}
          </select>
        </label>
      </div>

      {isPending ? (
        <p className="text-[13px]" style={{ color: "var(--app-text-disabled)" }}>Loading orders…</p>
      ) : error ? (
        <p className="text-[13px]" style={{ color: "var(--app-danger-strong)" }}>Couldn&apos;t load orders. {error instanceof Error ? error.message : ""}</p>
      ) : (
        <>
          <section style={card}>
            <h3 className="m-0 flex items-center gap-2 p-[13px_15px] text-[14px] font-extrabold" style={{ color: "var(--app-text)" }}>
              <AlertTriangle className="h-4 w-4" aria-hidden style={{ color: "var(--app-warning-text)" }} /> Waiting too long ({late.length})
            </h3>
            {late.length ? (
              <ul className="m-0 list-none p-0">{late.map((o) => row(o, `${minutesSince(o.createdAt, now)} min open`))}</ul>
            ) : (
              <p className="m-0 p-[0_15px_15px] text-[12.5px]" style={{ color: "var(--app-text-disabled)" }}>No open order is past this limit.</p>
            )}
          </section>
          <section style={card}>
            <h3 className="m-0 p-[13px_15px] text-[14px] font-extrabold" style={{ color: "var(--app-text)" }}>Completed but not fully paid ({unpaid.length})</h3>
            {unpaid.length ? (
              <ul className="m-0 list-none p-0">{unpaid.map((o) => row(o, `${formatCurrency(o.balance, session.business.currency)} to collect`))}</ul>
            ) : (
              <p className="m-0 p-[0_15px_15px] text-[12.5px]" style={{ color: "var(--app-text-disabled)" }}>Every completed order in the last 14 days is paid.</p>
            )}
          </section>
        </>
      )}
    </main>
  );
}
