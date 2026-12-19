"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { fetchCreditLimits, setCustomerCreditLimit, type CreditLimitRow } from "@/lib/credit-api";
import { ApiError } from "@/lib/api-client";
import { formatCurrency } from "@/lib/format";
import { toast } from "@/lib/toast";
import { useSession } from "@/lib/session";

const smallOutline: React.CSSProperties = { border: "1px solid var(--app-border)", background: "var(--app-surface)", borderRadius: 9, padding: "8px 11px", fontSize: 11.5, fontWeight: 700, color: "var(--app-text-muted)", minHeight: 40 };

/** Credit Limits (C-4). Real data: every credit sale is checked against the customer's own
 * `creditLimit` when set, otherwise the business default `credit.defaultLimit` (Settings > Money).
 * This screen lists who owes what against that limit and lets staff with credit.manage set or
 * clear a customer's own limit. */
export function CreditLimitsPanel() {
  const session = useSession();
  const currency = session.business.currency;
  const [editing, setEditing] = useState<CreditLimitRow | null>(null);
  const { data, isPending, isError } = useQuery({ queryKey: ["credit-limits"], queryFn: fetchCreditLimits });

  const rows = data?.rows ?? [];
  const defaultLimit = data?.defaultLimit ?? null;
  const owing = rows.filter((r) => r.balance > 0);
  const totalExposure = owing.reduce((s, r) => s + r.balance, 0);
  const overLimit = rows.filter((r) => r.overLimit).length;
  const ownLimits = rows.filter((r) => r.creditLimit !== null).length;

  return (
    <main className="flex flex-col gap-[15px] px-[22px] pb-[26px] pt-4">
      <h2 className="m-0 text-[19px] font-extrabold" style={{ color: "var(--app-text)", letterSpacing: "-.4px" }}>Credit Limits</h2>

      <div className="grid gap-3.5" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))" }}>
        <Kpi label="Default Limit" value={defaultLimit === null ? "No limit" : formatCurrency(defaultLimit, currency)} />
        <Kpi label="Customers With A Balance" value={String(owing.length)} />
        <Kpi label="Total Exposure" value={formatCurrency(totalExposure, currency)} />
        <Kpi label="Over Their Limit" value={String(overLimit)} danger={overLimit > 0} />
        <Kpi label="Own Limits Set" value={String(ownLimits)} />
      </div>
      <p className="m-0 text-[11.5px]" style={{ color: "var(--app-text-disabled)" }}>
        A credit sale that would take a customer over their limit is refused unless the seller may override it. The default applies to every
        customer without a limit of their own; change it in{" "}
        <Link href="/settings?category=money" style={{ color: "var(--app-primary)", fontWeight: 700 }}>Settings › Money</Link>.
      </p>

      <div className="overflow-x-auto rounded-[16px]" style={{ background: "var(--app-surface)", border: "1px solid var(--app-border)" }}>
        {isPending ? (
          <div className="p-6 text-[12.5px]" style={{ color: "var(--app-text-disabled)" }}>Loading…</div>
        ) : isError ? (
          <div className="p-6 text-[12.5px]" style={{ color: "#B42318" }}>Couldn&apos;t load credit limits. Please refresh.</div>
        ) : rows.length === 0 ? (
          <div className="p-[40px] text-center text-[14.5px] font-extrabold" style={{ color: "var(--app-text-muted)" }}>No customer owes anything on credit yet</div>
        ) : (
          <table className="w-full text-[12.5px]" style={{ borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ color: "var(--app-text-faint)", textAlign: "left" }}>
                {["Customer", "Owed", "Limit", "Available", "Used", ""].map((h) => (
                  <th key={h} className="px-4 py-3 text-[11px] font-extrabold uppercase tracking-wide">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const pct = r.utilisation === null ? null : Math.min(100, Math.round(r.utilisation * 100));
                return (
                  <tr key={r.customerId} style={{ borderTop: "1px solid var(--app-border)" }}>
                    <td className="px-4 py-3">
                      <Link href={`/credit/customer?id=${r.customerId}`} className="font-bold" style={{ color: "var(--app-text)" }}>{r.name}</Link>
                      <div className="text-[11px]" style={{ color: "var(--app-text-disabled)" }}>{r.phone}</div>
                    </td>
                    <td className="px-4 py-3 font-bold" style={{ color: "var(--app-text)" }}>{formatCurrency(r.balance, currency)}</td>
                    <td className="px-4 py-3" style={{ color: "var(--app-text-muted)" }}>
                      {r.effectiveLimit === null ? "No limit" : formatCurrency(r.effectiveLimit, currency)}
                      <div className="text-[11px]" style={{ color: "var(--app-text-disabled)" }}>{r.limitSource === "customer" ? "Own limit" : r.limitSource === "default" ? "Default" : "Not set"}</div>
                    </td>
                    <td className="px-4 py-3" style={{ color: r.overLimit ? "#B42318" : "var(--app-text-muted)", fontWeight: r.overLimit ? 700 : 500 }}>
                      {r.available === null ? "—" : r.overLimit ? "Over limit" : formatCurrency(r.available, currency)}
                    </td>
                    <td className="px-4 py-3" style={{ minWidth: 120 }}>
                      {pct === null ? (
                        <span style={{ color: "var(--app-text-disabled)" }}>—</span>
                      ) : (
                        <div className="flex items-center gap-2">
                          <div className="h-[7px] flex-1 overflow-hidden rounded-[6px]" style={{ background: "var(--app-border)" }}>
                            <div className="h-full rounded-[6px]" style={{ width: `${pct}%`, background: r.overLimit ? "#B42318" : pct >= 80 ? "#F59E0B" : "#12A150" }} />
                          </div>
                          <span className="text-[11px] font-bold" style={{ color: "var(--app-text-muted)" }}>{Math.round((r.utilisation ?? 0) * 100)}%</span>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button type="button" onClick={() => setEditing(r)} style={smallOutline}>Set limit</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {editing && <SetLimitDialog row={editing} currency={currency} defaultLimit={defaultLimit} onClose={() => setEditing(null)} />}
    </main>
  );
}

function Kpi({ label, value, danger }: { label: string; value: string; danger?: boolean }) {
  return (
    <div className="rounded-[14px] p-[15px]" style={{ background: "var(--app-surface)", border: danger ? "1.5px solid #FDD9D6" : "1px solid var(--app-border)" }}>
      <div className="text-[12px] font-semibold" style={{ color: danger ? "#B42318" : "var(--app-text-muted)" }}>{label}</div>
      <div className="mt-1.5 text-[22px] font-extrabold" style={{ color: "var(--app-text)" }}>{value}</div>
    </div>
  );
}

function SetLimitDialog({ row, currency, defaultLimit, onClose }: { row: CreditLimitRow; currency: string; defaultLimit: number | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [value, setValue] = useState(row.creditLimit === null ? "" : String(row.creditLimit));
  const parsed = Number(value);
  const valid = value.trim() !== "" && !Number.isNaN(parsed) && parsed >= 0;

  const mutation = useMutation({
    mutationFn: (limit: number | null) => setCustomerCreditLimit(row.customerId, limit),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ["credit-limits"] });
      toast.success(res.creditLimit === null ? `${row.name} now uses the default limit.` : `Credit limit for ${row.name} set to ${formatCurrency(res.creditLimit, currency)}.`);
      onClose();
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : "Couldn't save this credit limit."),
  });

  return (
    <Dialog
      open
      onClose={onClose}
      title={`Credit limit — ${row.name}`}
      description={`Owes ${formatCurrency(row.balance, currency)}. Default limit: ${defaultLimit === null ? "no limit" : formatCurrency(defaultLimit, currency)}.`}
      footer={
        <>
          {row.creditLimit !== null && (
            <Button variant="ghost" onClick={() => mutation.mutate(null)} disabled={mutation.isPending}>
              Use default
            </Button>
          )}
          <Button variant="ghost" onClick={onClose} disabled={mutation.isPending}>
            Cancel
          </Button>
          <Button onClick={() => mutation.mutate(Math.round(parsed * 100) / 100)} disabled={!valid || mutation.isPending}>
            {mutation.isPending ? "Saving…" : "Save limit"}
          </Button>
        </>
      }
    >
      <Input
        label="Customer's own limit"
        type="number"
        min={0}
        step="0.01"
        autoFocus
        value={value}
        onChange={(e) => setValue(e.target.value)}
        hint={valid && parsed < row.balance ? "Lower than what they owe now: further credit sales will be refused." : "Replaces the default for this customer only."}
      />
    </Dialog>
  );
}
