"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Dialog } from "@/components/ui/dialog";
import { finApi } from "@/lib/finance-api";
import { toast } from "@/lib/toast";
import { errText } from "./fin-core";
import { btnPri, btnSec } from "./fin-render";

/**
 * LEDGER F4: approvals the Finance API raises for control-account changes, period reopens and
 * settings changes (subjectType account | period | settings, and any other kind) had no screen,
 * so they stayed pending forever. Opened by /finance?approvals=1 and by
 * /finance?open=account|period|settings:<id> from the Action Center.
 */
export function FinApprovalsPanel({ open, focusId, onClose }: { open: boolean; focusId?: string | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const list = useQuery({ queryKey: ["fin", "approvals"], queryFn: () => finApi.approvals(), enabled: open });

  const decide = useMutation({
    mutationFn: async (v: { id: string; ok: boolean; reason?: string }) => (v.ok ? finApi.approveGeneric(v.id) : finApi.rejectGeneric(v.id, v.reason ?? "")),
    onSuccess: (_d, v) => {
      toast.success(v.ok ? "Approved." : "Rejected.");
      setRejecting(null);
      setReason("");
      void qc.invalidateQueries({ queryKey: ["fin"] });
    },
    onError: (e) => toast.error(errText(e)),
  });

  const rows = list.data ?? [];
  return (
    <Dialog open={open} onClose={onClose} title="Finance approvals" description="Changes waiting for a Finance Manager or Owner.">
      {list.isLoading ? (
        <p style={{ fontSize: 13, color: "#667085" }}>Loading…</p>
      ) : list.error ? (
        <p style={{ fontSize: 13, color: "#B42318" }}>{errText(list.error)}</p>
      ) : !rows.length ? (
        <p style={{ fontSize: 13, color: "#667085" }}>Nothing is waiting for approval.</p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 10, maxHeight: 420, overflowY: "auto" }}>
          {rows.map((r) => (
            <div key={r.id} style={{ border: `1px solid ${r.subjectId === focusId || r.id === focusId ? "#12A150" : "#E6EAF0"}`, borderRadius: 10, padding: 12 }}>
              <div style={{ fontSize: 13, fontWeight: 800, color: "#101828" }}>{r.title}</div>
              <div style={{ fontSize: 12, color: "#667085", marginTop: 2 }}>
                {r.subjectType} · {r.rule} · asked by {r.requestedBy} · {new Date(r.createdAt).toLocaleString()}
                {r.amount ? ` · ${r.amount}` : ""}
              </div>
              {rejecting === r.id ? (
                <div style={{ marginTop: 8, display: "flex", flexDirection: "column", gap: 6 }}>
                  <textarea aria-label="Reason for rejecting" value={reason} onChange={(e) => setReason(e.target.value)} rows={2} style={{ fontSize: 13, border: "1px solid #D0D5DD", borderRadius: 8, padding: 8 }} placeholder="Recorded in the audit trail" />
                  <div style={{ display: "flex", gap: 8 }}>
                    <button type="button" style={btnSec} onClick={() => setRejecting(null)}>Cancel</button>
                    <button type="button" style={btnPri} disabled={!reason.trim() || decide.isPending} onClick={() => decide.mutate({ id: r.id, ok: false, reason: reason.trim() })}>Reject</button>
                  </div>
                </div>
              ) : (
                <div style={{ marginTop: 8, display: "flex", gap: 8 }}>
                  <button type="button" style={btnSec} disabled={decide.isPending} onClick={() => setRejecting(r.id)}>Reject…</button>
                  <button type="button" style={btnPri} disabled={decide.isPending} onClick={() => decide.mutate({ id: r.id, ok: true })}>Approve</button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </Dialog>
  );
}
