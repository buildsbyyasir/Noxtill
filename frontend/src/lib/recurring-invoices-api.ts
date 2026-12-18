import { apiFetch } from "@/lib/api-client";

export type RecurringFrequency = "weekly" | "monthly" | "quarterly" | "yearly";
export type RecurringStatus = "active" | "paused" | "ended";

export interface RecurringLineInput {
  productId?: string;
  description: string;
  qty: number;
  /** Money as a string like "1500.00", never a float. */
  unitPrice: string;
}

export interface RecurringInvoice {
  id: string;
  title: string;
  frequency: RecurringFrequency;
  intervalCount: number;
  startDate: string;
  nextRunDate: string;
  endDate: string | null;
  maxCycles: number | null;
  cyclesIssued: number;
  status: RecurringStatus;
  notes: string | null;
  lastError: string | null;
  lastErrorAt: string | null;
  cycleSubtotal: string;
  customer: { id: string; name: string; phone: string };
  lines: { id: string; productId: string | null; description: string; qty: number; unitPrice: string }[];
}

export interface RecurringInvoiceDetail extends RecurringInvoice {
  runs: { id: string; periodDate: string; orderId: string; orderNo: number | null; total: string | null; paid: boolean; createdAt: string }[];
}

export interface CreateRecurringInput {
  customerId: string;
  title: string;
  frequency: RecurringFrequency;
  intervalCount?: number;
  startDate: string;
  endDate?: string;
  maxCycles?: number;
  notes?: string;
  lines: RecurringLineInput[];
}

export function fetchRecurringInvoices(): Promise<RecurringInvoice[]> {
  return apiFetch("/recurring-invoices");
}

export function fetchRecurringInvoice(id: string): Promise<RecurringInvoiceDetail> {
  return apiFetch(`/recurring-invoices/${id}`);
}

export function createRecurringInvoice(input: CreateRecurringInput): Promise<RecurringInvoice> {
  return apiFetch("/recurring-invoices", { method: "POST", body: JSON.stringify(input) });
}

export function updateRecurringInvoice(
  id: string,
  input: Partial<Pick<CreateRecurringInput, "title" | "notes" | "maxCycles" | "lines">> & { endDate?: string | null },
): Promise<RecurringInvoiceDetail> {
  return apiFetch(`/recurring-invoices/${id}`, { method: "PATCH", body: JSON.stringify(input) });
}

export function setRecurringStatus(id: string, action: "pause" | "resume" | "end"): Promise<RecurringInvoiceDetail> {
  return apiFetch(`/recurring-invoices/${id}/${action}`, { method: "POST" });
}

export function issueNextRecurringInvoice(id: string): Promise<{ issued: { periodDate: string; orderNo: number; total: string } }> {
  return apiFetch(`/recurring-invoices/${id}/issue-next`, { method: "POST" });
}

export function runDueRecurringInvoices(): Promise<{ templates: number; invoicesIssued: number; failed: number }> {
  return apiFetch("/recurring-invoices/run-due", { method: "POST" });
}

export const FREQUENCY_LABEL: Record<RecurringFrequency, string> = {
  weekly: "Weekly",
  monthly: "Monthly",
  quarterly: "Every 3 months",
  yearly: "Yearly",
};

/** "Every 2 weeks", "Monthly", ... */
export function describeSchedule(frequency: RecurringFrequency, interval: number): string {
  if (interval <= 1) return FREQUENCY_LABEL[frequency];
  const unit = frequency === "weekly" ? "weeks" : frequency === "monthly" ? "months" : frequency === "quarterly" ? "quarters" : "years";
  return `Every ${interval} ${unit}`;
}

/** Exact sum of qty x price for display, done in cents so no float error shows. */
export function linesSubtotal(lines: { qty: number; unitPrice: string }[]): string {
  let cents = BigInt(0);
  for (const line of lines) {
    const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(line.unitPrice.trim());
    if (!match || !Number.isInteger(line.qty) || line.qty < 1) continue;
    const lineCents = BigInt(match[1]) * BigInt(100) + BigInt((match[2] ?? "").padEnd(2, "0"));
    cents += lineCents * BigInt(line.qty);
  }
  const whole = cents / BigInt(100);
  const frac = (cents % BigInt(100)).toString().padStart(2, "0");
  return `${whole}.${frac}`;
}

export const MONEY_INPUT = /^\d{1,10}(\.\d{1,2})?$/;
