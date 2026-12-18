"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { SlideDrawer } from "@/components/dashboard/slide-drawer";
import { useSession } from "@/lib/session";
import { formatCurrency, formatDate } from "@/lib/format";
import { toast } from "@/lib/toast";
import { ApiError } from "@/lib/api-client";
import { searchCustomers, type CustomerSearchResult } from "@/lib/customers-api";
import { fetchProducts } from "@/lib/products-api";
import {
  createRecurringInvoice,
  describeSchedule,
  fetchRecurringInvoice,
  fetchRecurringInvoices,
  issueNextRecurringInvoice,
  linesSubtotal,
  MONEY_INPUT,
  runDueRecurringInvoices,
  setRecurringStatus,
  type RecurringFrequency,
  type RecurringInvoice,
  type RecurringStatus,
} from "@/lib/recurring-invoices-api";

const fieldLabel: React.CSSProperties = { display: "block", fontSize: 11, fontWeight: 700, color: "var(--app-text-disabled)", marginBottom: 5 };
const fieldStyle: React.CSSProperties = { width: "100%", border: "1px solid var(--app-border)", borderRadius: 11, padding: 11, fontSize: 13, fontWeight: 600, color: "var(--app-text-muted)", background: "var(--app-surface)", minHeight: 44 };
const smallOutline: React.CSSProperties = { border: "1px solid var(--app-border)", background: "var(--app-surface)", borderRadius: 9, padding: "8px 11px", fontSize: 11.5, fontWeight: 700, color: "var(--app-text-muted)", minHeight: 40 };
const primaryBtn: React.CSSProperties = { border: 0, background: "var(--app-primary)", borderRadius: 11, padding: "11px 18px", fontSize: 12.5, fontWeight: 800, color: "#fff", minHeight: 44 };

const STATUS_TONE: Record<RecurringStatus, { bg: string; fg: string; label: string }> = {
  active: { bg: "var(--app-success-bg)", fg: "var(--app-success-text)", label: "Active" },
  paused: { bg: "var(--app-warning-bg)", fg: "var(--app-warning-text)", label: "Paused" },
  ended: { bg: "var(--app-surface-2)", fg: "var(--app-text-disabled)", label: "Ended" },
};

function errorMessage(err: unknown, fallback: string) {
  return err instanceof ApiError ? err.message : fallback;
}

/** Dates from the API are calendar dates (YYYY-MM-DD at UTC midnight): show them without a time-zone shift. */
function calendarDate(value: string) {
  return formatDate(`${value.slice(0, 10)}T12:00:00`);
}

function todayLocal(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function RecurringInvoicesView() {
  const session = useSession();
  const currency = session.business.currency;
  const queryClient = useQueryClient();
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const { data: rows = [], isLoading, isError, refetch } = useQuery({ queryKey: ["recurring-invoices"], queryFn: fetchRecurringInvoices });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["recurring-invoices"] });
    queryClient.invalidateQueries({ queryKey: ["recurring-invoice"] });
    queryClient.invalidateQueries({ queryKey: ["invoices"] });
  };

  const runDue = useMutation({
    mutationFn: runDueRecurringInvoices,
    onSuccess: (r) => {
      toast.success(r.invoicesIssued ? `Issued ${r.invoicesIssued} invoice${r.invoicesIssued === 1 ? "" : "s"}.` : "Nothing is due today.");
      if (r.failed) toast.error(`${r.failed} could not be issued. Open them to see why.`);
      refresh();
    },
    onError: (err) => toast.error(errorMessage(err, "Couldn't run due invoices.")),
  });

  const activeCount = rows.filter((r) => r.status === "active").length;

  return (
    <div className="flex flex-col gap-4 p-4 md:p-6">
      <div className="flex flex-wrap items-center gap-2.5">
        <div>
          <div className="text-[15px] font-extrabold" style={{ color: "var(--app-text)" }}>Recurring invoices</div>
          <div className="text-[12px]" style={{ color: "var(--app-text-faintest)" }}>
            {activeCount} active. Due invoices go out automatically each day as unpaid invoices.
          </div>
        </div>
        <button type="button" onClick={() => runDue.mutate()} disabled={runDue.isPending} className="ms-auto" style={smallOutline}>
          {runDue.isPending ? "Running…" : "Issue due now"}
        </button>
        <button type="button" onClick={() => setCreating(true)} className="flex items-center gap-1.5" style={primaryBtn}>
          <Plus className="h-4 w-4" aria-hidden /> New recurring invoice
        </button>
      </div>

      {isLoading && <p className="text-[13px]" style={{ color: "var(--app-text-faintest)" }}>Loading…</p>}
      {isError && (
        <p className="text-[13px]" style={{ color: "var(--app-danger-strong)" }}>
          Couldn&apos;t load recurring invoices. <button type="button" className="underline" onClick={() => refetch()}>Try again</button>
        </p>
      )}
      {!isLoading && !isError && rows.length === 0 && (
        <div className="rounded-[14px] p-8 text-center" style={{ border: "1px dashed var(--app-border-strong)" }}>
          <div className="text-[14px] font-extrabold" style={{ color: "var(--app-text)" }}>No recurring invoices yet</div>
          <p className="m-0 mt-1 text-[12.5px]" style={{ color: "var(--app-text-faintest)" }}>Set one up for a monthly retainer, a maintenance plan or any regular bill.</p>
        </div>
      )}

      {rows.length > 0 && (
        <div className="overflow-x-auto rounded-[14px]" style={{ border: "1px solid var(--app-border)", background: "var(--app-surface)" }}>
          <table className="w-full text-[12.5px]">
            <thead>
              <tr style={{ color: "var(--app-text-disabled)" }}>
                {["Customer", "Title", "Schedule", "Next invoice", "Amount (before tax)", "Status", ""].map((h) => (
                  <th key={h} className="px-3 py-2.5 text-start text-[11px] font-bold">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <RecurringRow key={row.id} row={row} currency={currency} onOpen={() => setOpenId(row.id)} onChanged={refresh} />
              ))}
            </tbody>
          </table>
        </div>
      )}

      <SlideDrawer open={creating} onClose={() => setCreating(false)} title="New recurring invoice">
        {creating && <CreateRecurringForm currency={currency} onDone={() => { setCreating(false); refresh(); }} />}
      </SlideDrawer>
      <SlideDrawer open={openId != null} onClose={() => setOpenId(null)} title="Recurring invoice">
        {openId && <RecurringDetail id={openId} currency={currency} onChanged={refresh} />}
      </SlideDrawer>
    </div>
  );
}

function RecurringRow({ row, currency, onOpen, onChanged }: { row: RecurringInvoice; currency: string; onOpen: () => void; onChanged: () => void }) {
  const tone = STATUS_TONE[row.status];
  const statusMutation = useMutation({
    mutationFn: (action: "pause" | "resume") => setRecurringStatus(row.id, action),
    onSuccess: (_r, action) => {
      toast.success(action === "pause" ? `${row.title} paused.` : `${row.title} resumed.`);
      onChanged();
    },
    onError: (err) => toast.error(errorMessage(err, "Couldn't change this recurring invoice.")),
  });
  return (
    <tr style={{ borderTop: "1px solid var(--app-surface-2)" }}>
      <td className="px-3 py-2.5 font-bold" style={{ color: "var(--app-text)" }}>{row.customer.name}</td>
      <td className="px-3 py-2.5" style={{ color: "var(--app-text-muted)" }}>
        {row.title}
        {row.lastError && <div className="text-[11px]" style={{ color: "var(--app-danger-strong)" }}>Last try failed: {row.lastError}</div>}
      </td>
      <td className="px-3 py-2.5" style={{ color: "var(--app-text-muted)" }}>{describeSchedule(row.frequency, row.intervalCount)}</td>
      <td className="px-3 py-2.5" style={{ color: "var(--app-text-muted)" }}>{row.status === "ended" ? "None" : calendarDate(row.nextRunDate)}</td>
      <td className="px-3 py-2.5 font-bold" style={{ color: "var(--app-text)" }}>{formatCurrency(Number(row.cycleSubtotal), currency)}</td>
      <td className="px-3 py-2.5">
        <span className="rounded-full px-[9px] py-[3px] text-[10.5px] font-bold" style={{ background: tone.bg, color: tone.fg }}>{tone.label}</span>
      </td>
      <td className="px-3 py-2.5">
        <span className="flex justify-end gap-1.5">
          {row.status === "active" && <button type="button" style={smallOutline} disabled={statusMutation.isPending} onClick={() => statusMutation.mutate("pause")}>Pause</button>}
          {row.status === "paused" && <button type="button" style={smallOutline} disabled={statusMutation.isPending} onClick={() => statusMutation.mutate("resume")}>Resume</button>}
          <button type="button" style={smallOutline} onClick={onOpen}>Open</button>
        </span>
      </td>
    </tr>
  );
}

interface LineDraft {
  key: number;
  productId: string;
  description: string;
  qty: string;
  unitPrice: string;
}

let lineKey = 0;
const emptyLine = (): LineDraft => ({ key: ++lineKey, productId: "", description: "", qty: "1", unitPrice: "" });

function CreateRecurringForm({ currency, onDone }: { currency: string; onDone: () => void }) {
  const [customerQuery, setCustomerQuery] = useState("");
  const [customer, setCustomer] = useState<CustomerSearchResult | null>(null);
  const [title, setTitle] = useState("");
  const [frequency, setFrequency] = useState<RecurringFrequency>("monthly");
  const [intervalCount, setIntervalCount] = useState("1");
  const [startDate, setStartDate] = useState(todayLocal());
  const [endMode, setEndMode] = useState<"never" | "date" | "count">("never");
  const [endDate, setEndDate] = useState("");
  const [maxCycles, setMaxCycles] = useState("12");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<LineDraft[]>([emptyLine()]);

  const { data: matches = [] } = useQuery({
    queryKey: ["customer-search", customerQuery],
    queryFn: () => searchCustomers(customerQuery),
    enabled: customerQuery.trim().length >= 2 && !customer,
  });
  const { data: products = [] } = useQuery({ queryKey: ["products", "active"], queryFn: () => fetchProducts({ active: true }) });

  const updateLine = (key: number, patch: Partial<LineDraft>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const parsedLines = lines.map((l) => ({
    productId: l.productId || undefined,
    description: l.description.trim(),
    qty: Number(l.qty),
    unitPrice: l.unitPrice.trim(),
  }));
  const linesValid = parsedLines.length > 0 && parsedLines.every((l) => l.description && Number.isInteger(l.qty) && l.qty >= 1 && MONEY_INPUT.test(l.unitPrice));
  const interval = Number(intervalCount);
  const endValid = endMode === "never" || (endMode === "date" ? endDate >= startDate && endDate !== "" : Number.isInteger(Number(maxCycles)) && Number(maxCycles) >= 1);
  const canSave = !!customer && title.trim() !== "" && startDate !== "" && Number.isInteger(interval) && interval >= 1 && interval <= 12 && linesValid && endValid;

  const mutation = useMutation({
    mutationFn: () =>
      createRecurringInvoice({
        customerId: customer!.id,
        title: title.trim(),
        frequency,
        intervalCount: interval,
        startDate,
        endDate: endMode === "date" ? endDate : undefined,
        maxCycles: endMode === "count" ? Number(maxCycles) : undefined,
        notes: notes.trim() || undefined,
        lines: parsedLines,
      }),
    onSuccess: (created) => {
      toast.success(`${created.title} set up. First invoice on ${calendarDate(created.nextRunDate)}.`);
      onDone();
    },
    onError: (err) => toast.error(errorMessage(err, "Couldn't save this recurring invoice.")),
  });

  return (
    <div className="flex flex-col gap-3">
      <label className="block">
        <span style={fieldLabel}>CUSTOMER</span>
        {customer ? (
          <span className="flex items-center gap-2 rounded-[11px] p-3" style={{ border: "1px solid var(--app-primary)" }}>
            <span className="text-[13px] font-extrabold" style={{ color: "var(--app-text)" }}>{customer.name}</span>
            <span className="text-[12px]" style={{ color: "var(--app-text-faintest)" }}>{customer.phone}</span>
            <button type="button" className="ms-auto text-[12px] font-bold underline" onClick={() => { setCustomer(null); setCustomerQuery(""); }}>Change</button>
          </span>
        ) : (
          <>
            <input value={customerQuery} onChange={(e) => setCustomerQuery(e.target.value)} placeholder="Search by name or phone" style={fieldStyle} aria-label="Search customer" />
            {matches.length > 0 && (
              <div className="mt-1 flex flex-col rounded-[11px]" style={{ border: "1px solid var(--app-border)" }}>
                {matches.slice(0, 6).map((m) => (
                  <button key={m.id} type="button" onClick={() => setCustomer(m)} className="px-3 py-2 text-start text-[12.5px]" style={{ color: "var(--app-text-muted)" }}>
                    <b>{m.name}</b> · {m.phone}
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </label>
      <label className="block">
        <span style={fieldLabel}>TITLE</span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Monthly retainer" maxLength={160} style={fieldStyle} />
      </label>
      <div className="grid grid-cols-2 gap-2.5">
        <label className="block">
          <span style={fieldLabel}>REPEATS</span>
          <select value={frequency} onChange={(e) => setFrequency(e.target.value as RecurringFrequency)} style={fieldStyle}>
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
            <option value="quarterly">Every 3 months</option>
            <option value="yearly">Yearly</option>
          </select>
        </label>
        <label className="block">
          <span style={fieldLabel}>EVERY</span>
          <input type="number" min={1} max={12} value={intervalCount} onChange={(e) => setIntervalCount(e.target.value)} style={fieldStyle} aria-label="Repeat every" />
        </label>
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <label className="block">
          <span style={fieldLabel}>FIRST INVOICE</span>
          <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} style={fieldStyle} />
        </label>
        <label className="block">
          <span style={fieldLabel}>ENDS</span>
          <select value={endMode} onChange={(e) => setEndMode(e.target.value as typeof endMode)} style={fieldStyle}>
            <option value="never">Never</option>
            <option value="date">On a date</option>
            <option value="count">After a number of invoices</option>
          </select>
        </label>
      </div>
      {endMode === "date" && (
        <label className="block">
          <span style={fieldLabel}>LAST INVOICE ON OR BEFORE</span>
          <input type="date" value={endDate} min={startDate} onChange={(e) => setEndDate(e.target.value)} style={fieldStyle} />
        </label>
      )}
      {endMode === "count" && (
        <label className="block">
          <span style={fieldLabel}>NUMBER OF INVOICES</span>
          <input type="number" min={1} max={1000} value={maxCycles} onChange={(e) => setMaxCycles(e.target.value)} style={fieldStyle} />
        </label>
      )}

      <div>
        <span style={fieldLabel}>LINES</span>
        <div className="flex flex-col gap-2">
          {lines.map((line) => (
            <div key={line.key} className="rounded-[11px] p-2.5" style={{ border: "1px solid var(--app-border)" }}>
              <select
                value={line.productId}
                onChange={(e) => {
                  const product = products.find((p) => p.id === e.target.value);
                  updateLine(line.key, {
                    productId: e.target.value,
                    ...(product ? { description: product.name, unitPrice: line.unitPrice || Number(product.price).toFixed(2) } : {}),
                  });
                }}
                style={{ ...fieldStyle, minHeight: 40 }}
                aria-label="Product"
              >
                <option value="">Custom line (no product)</option>
                {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              <div className="mt-2 grid grid-cols-[1fr_70px_110px_auto] gap-2">
                <input value={line.description} onChange={(e) => updateLine(line.key, { description: e.target.value })} placeholder="Description" maxLength={200} style={{ ...fieldStyle, minHeight: 40 }} aria-label="Description" />
                <input type="number" min={1} value={line.qty} onChange={(e) => updateLine(line.key, { qty: e.target.value })} style={{ ...fieldStyle, minHeight: 40 }} aria-label="Quantity" />
                <input inputMode="decimal" value={line.unitPrice} onChange={(e) => updateLine(line.key, { unitPrice: e.target.value })} placeholder="0.00" style={{ ...fieldStyle, minHeight: 40, borderColor: line.unitPrice && !MONEY_INPUT.test(line.unitPrice.trim()) ? "var(--app-danger-strong)" : undefined }} aria-label="Unit price" />
                <button type="button" aria-label="Remove line" disabled={lines.length === 1} onClick={() => setLines((ls) => ls.filter((l) => l.key !== line.key))} style={{ ...smallOutline, opacity: lines.length === 1 ? 0.4 : 1 }}>
                  <Trash2 className="h-4 w-4" aria-hidden />
                </button>
              </div>
            </div>
          ))}
        </div>
        <button type="button" className="mt-2 text-[12px] font-bold" style={{ color: "var(--app-success-text)" }} onClick={() => setLines((ls) => [...ls, emptyLine()])}>+ Add line</button>
        <p className="m-0 mt-2 text-[12px]" style={{ color: "var(--app-text-muted)" }}>
          Each invoice: <b>{formatCurrency(Number(linesSubtotal(parsedLines)), currency)}</b> before tax. Tax is added by your tax settings when each invoice is issued.
        </p>
      </div>
      <label className="block">
        <span style={fieldLabel}>NOTES (OPTIONAL)</span>
        <textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} rows={2} style={fieldStyle} />
      </label>
      <button type="button" onClick={() => mutation.mutate()} disabled={!canSave || mutation.isPending} style={{ ...primaryBtn, opacity: !canSave || mutation.isPending ? 0.6 : 1 }}>
        {mutation.isPending ? "Saving…" : "Save recurring invoice"}
      </button>
    </div>
  );
}

function RecurringDetail({ id, currency, onChanged }: { id: string; currency: string; onChanged: () => void }) {
  const { data, isLoading, isError } = useQuery({ queryKey: ["recurring-invoice", id], queryFn: () => fetchRecurringInvoice(id) });
  const [confirmEnd, setConfirmEnd] = useState(false);

  const issueNext = useMutation({
    mutationFn: () => issueNextRecurringInvoice(id),
    onSuccess: (r) => {
      toast.success(`Invoice #${r.issued.orderNo} issued for ${formatCurrency(Number(r.issued.total), currency)}.`);
      onChanged();
    },
    onError: (err) => toast.error(errorMessage(err, "Couldn't issue the next invoice.")),
  });
  const status = useMutation({
    mutationFn: (action: "pause" | "resume" | "end") => setRecurringStatus(id, action),
    onSuccess: () => { setConfirmEnd(false); onChanged(); },
    onError: (err) => toast.error(errorMessage(err, "Couldn't change this recurring invoice.")),
  });

  if (isLoading) return <p className="text-[13px]" style={{ color: "var(--app-text-faintest)" }}>Loading…</p>;
  if (isError || !data) return <p className="text-[13px]" style={{ color: "var(--app-danger-strong)" }}>Couldn&apos;t load this recurring invoice.</p>;
  const tone = STATUS_TONE[data.status];

  return (
    <div className="flex flex-col gap-3">
      <span className="flex items-center gap-2">
        <span className="text-[16px] font-extrabold" style={{ color: "var(--app-text)" }}>{data.title}</span>
        <span className="ms-auto rounded-full px-[9px] py-[3px] text-[10.5px] font-bold" style={{ background: tone.bg, color: tone.fg }}>{tone.label}</span>
      </span>
      <div className="text-[12.5px]" style={{ color: "var(--app-text-muted)" }}>
        {data.customer.name} · {describeSchedule(data.frequency, data.intervalCount)} · {data.cyclesIssued} issued
        {data.maxCycles ? ` of ${data.maxCycles}` : ""}
        {data.endDate ? ` · ends ${calendarDate(data.endDate)}` : ""}
      </div>
      {data.status !== "ended" && (
        <div className="text-[12.5px]" style={{ color: "var(--app-text-muted)" }}>Next invoice: <b>{calendarDate(data.nextRunDate)}</b></div>
      )}
      {data.lastError && <div className="rounded-[10px] p-2.5 text-[12px]" style={{ background: "#FEF3F2", color: "var(--app-danger-strong)" }}>The last try failed: {data.lastError}</div>}

      <div className="rounded-[12px] p-3" style={{ background: "var(--app-surface-2)" }}>
        {data.lines.map((l) => (
          <div key={l.id} className="flex justify-between py-1 text-[12.5px]" style={{ color: "var(--app-text-muted)" }}>
            <span>{l.qty} × {l.description}</span>
            <span className="font-bold">{formatCurrency(Number(linesSubtotal([{ qty: l.qty, unitPrice: l.unitPrice }])), currency)}</span>
          </div>
        ))}
        <div className="mt-1 flex justify-between border-t pt-1.5 text-[12.5px] font-extrabold" style={{ borderColor: "var(--app-border)", color: "var(--app-text)" }}>
          <span>Before tax</span><span>{formatCurrency(Number(data.cycleSubtotal), currency)}</span>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {data.status === "active" && (
          <button type="button" style={primaryBtn} disabled={issueNext.isPending} onClick={() => issueNext.mutate()}>
            {issueNext.isPending ? "Issuing…" : "Issue next invoice now"}
          </button>
        )}
        {data.status === "active" && <button type="button" style={smallOutline} disabled={status.isPending} onClick={() => status.mutate("pause")}>Pause</button>}
        {data.status === "paused" && <button type="button" style={smallOutline} disabled={status.isPending} onClick={() => status.mutate("resume")}>Resume</button>}
        {data.status !== "ended" && !confirmEnd && <button type="button" style={{ ...smallOutline, color: "var(--app-danger-strong)" }} onClick={() => setConfirmEnd(true)}>End</button>}
        {confirmEnd && (
          <span className="flex items-center gap-2 text-[12px]" style={{ color: "var(--app-text-muted)" }}>
            No more invoices will be issued.
            <button type="button" style={{ ...smallOutline, color: "var(--app-danger-strong)" }} disabled={status.isPending} onClick={() => status.mutate("end")}>End it</button>
            <button type="button" style={smallOutline} onClick={() => setConfirmEnd(false)}>Keep</button>
          </span>
        )}
      </div>

      <div>
        <span style={fieldLabel}>ISSUED INVOICES</span>
        {data.runs.length === 0 ? (
          <p className="m-0 text-[12.5px]" style={{ color: "var(--app-text-faintest)" }}>None yet.</p>
        ) : (
          data.runs.map((run) => (
            <div key={run.id} className="flex items-center justify-between py-1.5 text-[12.5px]" style={{ borderBottom: "1px solid var(--app-surface-2)", color: "var(--app-text-muted)" }}>
              <span>#{run.orderNo ?? "?"} · period {calendarDate(run.periodDate)}</span>
              <span className="flex items-center gap-2">
                <b>{run.total ? formatCurrency(Number(run.total), currency) : ""}</b>
                <span className="rounded-full px-2 py-0.5 text-[10.5px] font-bold" style={run.paid ? { background: "var(--app-success-bg)", color: "var(--app-success-text)" } : { background: "var(--app-warning-bg)", color: "var(--app-warning-text)" }}>
                  {run.paid ? "Paid" : "Unpaid"}
                </span>
              </span>
            </div>
          ))
        )}
        <p className="m-0 mt-1.5 text-[11.5px]" style={{ color: "var(--app-text-faintest)" }}>Record payments on the Invoices tab.</p>
      </div>
    </div>
  );
}
