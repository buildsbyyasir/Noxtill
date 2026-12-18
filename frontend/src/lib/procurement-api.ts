import { apiFetch } from "@/lib/api-client";

export type ProcurementMetric = {
  value: number | null;
  availability: "tracked" | "partial" | "not_tracked" | "not_available";
  detail: string;
};

export interface ProcurementOverview {
  currency: string | null;
  metrics: {
    openRequests: ProcurementMetric;
    pendingApprovalValue: ProcurementMetric;
    openRfqs: ProcurementMetric;
    committedPoValue: ProcurementMetric;
    receiptsPending: ProcurementMetric;
    matchExceptions: ProcurementMetric;
    spendVsBudget: ProcurementMetric;
    supplierConcentration: ProcurementMetric;
  };
  openPurchaseOrderCount: number;
  supplierCommitments: Array<{
    supplierId: string;
    supplierName: string;
    committedValue: number;
  }>;
  topCategories: Array<{ category: string; committedValue: number }>;
  recentPurchaseOrders: Array<{
    id: string;
    reference: string;
    supplier: string;
    status: string;
    createdAt: string;
  }>;
  dataCompleteness: Record<string, "tracked" | "not_tracked" | "not_available">;
}

export type ProcurementRequestStatus =
  | "draft"
  | "submitted"
  | "approved"
  | "sourcing"
  | "rejected"
  | "converted"
  | "cancelled";

export interface ProcurementRequestItemInput {
  lineType: "stock" | "service" | "asset" | "expense";
  productId?: string;
  description: string;
  category?: string;
  quantity: number;
  estimatedUnitCost: number;
}

export interface ProcurementRequestInput {
  branchBusinessId?: string;
  department?: string;
  costCenter?: string;
  neededBy?: string;
  reason: string;
  urgency: "low" | "normal" | "high" | "urgent";
  budgetCode?: string;
  currency: string;
  supplierId?: string;
  attachmentUrls?: string[];
  items: ProcurementRequestItemInput[];
}

export interface ProcurementRequest {
  id: string;
  requester: { id: string; name: string; email: string | null };
  branch: { id: string; name: string } | null;
  department: string | null;
  costCenter: string | null;
  neededBy: string | null;
  reason: string;
  urgency: "low" | "normal" | "high" | "urgent";
  budgetCode: string | null;
  currency: string;
  status: ProcurementRequestStatus;
  version: number;
  submittedAt: string | null;
  reviewedAt: string | null;
  reviewer: { id: string; name: string; email: string | null } | null;
  decisionReason: string | null;
  supplier: { id: string; name: string } | null;
  attachmentUrls: string[];
  convertedPurchaseOrder: { id: string; status: string } | null;
  sourceRfqs: Array<{
    id: string;
    status: "draft" | "open" | "awarded" | "closed" | "cancelled";
    updatedAt: string;
  }>;
  agentSource?: {
    recommendationId: string;
    agentKey: string;
    expiresAt: string;
    preparedAt: string;
    productId: string;
    stockUnitLabel: string | null;
    purchaseUnitLabel: string | null;
    purchasePackSize: number | null;
    purchaseUnitCount: number | null;
  } | null;
  totalEstimate: number;
  items: Array<{
    id: string;
    lineType: ProcurementRequestItemInput["lineType"];
    productId: string | null;
    productName: string | null;
    description: string;
    category: string | null;
    quantity: number;
    estimatedUnitCost: number;
    estimatedLineTotal: number;
  }>;
  events: Array<{
    id: string;
    type: string;
    fromStatus: ProcurementRequestStatus | null;
    toStatus: ProcurementRequestStatus | null;
    version: number;
    reason: string | null;
    actor: { id: string; name: string } | null;
    createdAt: string;
  }>;
  createdAt: string;
  updatedAt: string;
}

export interface ProcurementRequestPage {
  items: ProcurementRequest[];
  nextCursor: string | null;
  hasMore: boolean;
}

export interface ProcurementSourcingResponse {
  requests: Array<{
    id: string;
    reason: string;
    status: "approved" | "sourcing";
    urgency: "low" | "normal" | "high" | "urgent";
    currency: string;
    neededBy: string | null;
    updatedAt: string;
    supplier: { id: string; name: string } | null;
    items: Array<{
      id: string;
      description: string;
      lineType: ProcurementRequestItemInput["lineType"];
      quantity: number;
      productId: string | null;
    }>;
    sourceRfqs: Array<{
      id: string;
      status: "draft" | "open" | "awarded" | "closed" | "cancelled";
      updatedAt: string;
    }>;
    sourcingSupported: boolean;
  }>;
  rfqs: Array<{
    id: string;
    requirement: string;
    status: "draft" | "open" | "awarded" | "closed" | "cancelled";
    currency: string;
    dueAt: string | null;
    updatedAt: string;
    sourceProcurementRequestId: string | null;
    sourceProcurementRequest: {
      id: string;
      reason: string;
      status: ProcurementRequestStatus;
    } | null;
    items: Array<{ id: string }>;
    suppliers: Array<{
      supplierId: string;
      status: string;
      respondedAt: string | null;
    }>;
    quotes: Array<{ id: string; status: string }>;
    awardedQuoteId: string | null;
    purchaseOrderId: string | null;
    supplierCount: number;
    supplierResponses: number;
    quoteCount: number;
  }>;
  supplierOutreach: "manual";
  listLimit: number;
}

export interface ProcurementThreeWayMatchResponse {
  purchaseOrders: Array<{
    id: string;
    reference: string;
    status: string;
    createdAt: string;
    receivedAt: string | null;
    supplier: { id: string; name: string };
    receiptStatus: "not_received" | "partially_received" | "received";
    items: Array<{
      id: string;
      product: { id: string; name: string; sku: string | null };
      qtyOrdered: number;
      qtyReceived: number;
      outstanding: number;
      unitCost: number;
      /** Billed on Finance bills against this PO line; null when no bill line references it. */
      billed: { qty: number; unitCost: number } | null;
    }>;
    /** Vendor bills recorded in Finance › Bills against this PO (voided bills excluded). */
    bills: Array<{
      id: string;
      number: string;
      vendorInvoiceNo: string | null;
      billDate: string;
      status: string;
      currency: string;
      total: number;
      amountPaid: number;
      /** Finance's stored 3-way match label, e.g. "3-Way Matched", "Qty Exception". */
      matchResult: string;
    }>;
  }>;
  summary: {
    purchaseOrders: number;
    awaitingReceipt: number;
    fullyReceived: number;
    billed: number;
    matched: number;
    exceptions: number;
  };
  listLimit: number;
  invoiceAvailability: "available";
  invoiceDetail: string;
}

export type ProcurementBudgetVersion = {
  name: string;
  version: number;
  status: string;
  fiscalYear: number;
};

/** Budget check for one request against Finance › Budgets (budget code = Finance account code). */
export type ProcurementRequestBudget =
  | { available: false; reason: string }
  | {
      available: true;
      budgetVersion: ProcurementBudgetVersion;
      period: { from: string; to: string };
      currency: string;
      code: string;
      account: { code: string; name: string };
      budget: number;
      actual: number;
      remaining: number;
      estimate: number;
      estimateCurrency: string;
      /** null when the request is in another currency (no FX conversion). */
      fits: boolean | null;
    };

export type ProcurementBudgetSummary =
  | { available: false; reason: string }
  | {
      available: true;
      budgetVersion: ProcurementBudgetVersion;
      period: { from: string; to: string };
      currency: string;
      totals: {
        budget: number;
        actual: number;
        remaining: number;
        percentUsed: number | null;
      };
      lines: {
        code: string;
        account: { code: string; name: string } | null;
        budget: number;
        actual: number;
        remaining: number;
      }[];
      unmatchedCodes: string[];
    };

export function fetchProcurementRequestBudget(
  id: string,
): Promise<ProcurementRequestBudget> {
  return apiFetch<ProcurementRequestBudget>(
    `/procurement/requests/${encodeURIComponent(id)}/budget`,
  );
}

export function fetchProcurementBudgetSummary(): Promise<ProcurementBudgetSummary> {
  return apiFetch<ProcurementBudgetSummary>("/procurement/budget");
}

export function fetchProcurementOverview(): Promise<ProcurementOverview> {
  return apiFetch<ProcurementOverview>("/procurement/overview");
}

export function fetchProcurementSourcing(): Promise<ProcurementSourcingResponse> {
  return apiFetch<ProcurementSourcingResponse>("/procurement/sourcing");
}

export function fetchProcurementThreeWayMatch(): Promise<ProcurementThreeWayMatchResponse> {
  return apiFetch<ProcurementThreeWayMatchResponse>(
    "/procurement/three-way-match",
  );
}

export function fetchProcurementRequests(
  cursor?: string,
): Promise<ProcurementRequestPage> {
  const query = new URLSearchParams({ limit: "20" });
  if (cursor) query.set("cursor", cursor);
  return apiFetch<ProcurementRequestPage>(`/procurement/requests?${query}`);
}

export function createProcurementRequest(input: ProcurementRequestInput) {
  return apiFetch<ProcurementRequest>("/procurement/requests", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateProcurementRequest(
  id: string,
  expectedVersion: number,
  input: ProcurementRequestInput,
) {
  return apiFetch<ProcurementRequest>(
    `/procurement/requests/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      body: JSON.stringify({ ...input, expectedVersion }),
    },
  );
}

export function submitProcurementRequest(id: string) {
  return apiFetch<ProcurementRequest>(
    `/procurement/requests/${encodeURIComponent(id)}/submit`,
    { method: "POST", body: JSON.stringify({}) },
  );
}

export function withdrawProcurementRequest(id: string) {
  return apiFetch<ProcurementRequest>(
    `/procurement/requests/${encodeURIComponent(id)}/withdraw`,
    { method: "POST", body: JSON.stringify({}) },
  );
}

export function convertProcurementRequest(id: string) {
  return apiFetch<{
    request: ProcurementRequest;
    purchaseOrder: { id: string; status: string; href: string };
  }>(`/procurement/requests/${encodeURIComponent(id)}/convert`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export function sourceProcurementRequest(id: string) {
  return apiFetch<{
    id: string;
    status: "draft" | "open" | "awarded" | "closed" | "cancelled";
    sourceProcurementRequestId: string | null;
  }>(`/procurement/requests/${id}/source`, { method: "POST" });
}
