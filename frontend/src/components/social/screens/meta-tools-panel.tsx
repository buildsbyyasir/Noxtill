"use client";

import React from "react";
import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api-client";

interface LeadForm {
  id: string;
  name: string;
  status?: string;
  leadsCount?: number;
  createdTime?: string;
}

interface PartnershipPost {
  id: string;
  platform?: string;
  mediaType?: string;
  caption?: string;
  permalink?: string;
  createdTime?: string;
  creator?: string;
  adEligibility?: string;
  permissionStatus?: string;
}

const card: React.CSSProperties = {
  background: "#fff",
  border: "1px solid #E6EAF0",
  borderRadius: 16,
  overflow: "hidden",
};
const head: React.CSSProperties = {
  padding: "13px 17px",
  borderBottom: "1px solid #F0F2F5",
};
const row: React.CSSProperties = {
  padding: "11px 17px",
  borderTop: "1px solid #F2F4F7",
  display: "flex",
  gap: 12,
  alignItems: "center",
  flexWrap: "wrap",
};
const muted: React.CSSProperties = {
  padding: "24px 17px",
  fontSize: 12.5,
  color: "#98A2B3",
};

function errorText(error: unknown) {
  return (
    (error as Error | null)?.message ?? "Could not load this from Facebook."
  );
}

/** The connected Facebook Page's Lead Ads forms and the creator posts that tag it as a paid partner. */
export function MetaToolsPanel() {
  const forms = useQuery({
    queryKey: ["social-facebook-lead-forms"],
    queryFn: () =>
      apiFetch<{ data: LeadForm[] }>("/social/facebook/lead-forms"),
    retry: false,
  });
  const partnership = useQuery({
    queryKey: ["social-facebook-partnership-content"],
    queryFn: () =>
      apiFetch<{ data: PartnershipPost[] }>(
        "/social/facebook/partnership-content",
      ),
    retry: false,
  });

  return (
    <>
      <div style={card}>
        <div style={head}>
          <h3
            style={{
              margin: 0,
              fontSize: 14.5,
              fontWeight: 800,
              color: "#101828",
            }}
          >
            Facebook lead forms
          </h3>
          <div style={{ fontSize: 12, color: "#667085", marginTop: 3 }}>
            Instant forms on your Facebook Page. New submissions arrive in
            Captured leads above.
          </div>
        </div>
        {forms.isLoading ? (
          <div style={muted}>Loading lead forms…</div>
        ) : forms.isError ? (
          <div style={muted}>{errorText(forms.error)}</div>
        ) : !forms.data?.data.length ? (
          <div style={muted}>
            Your Page has no lead forms yet. Create one in Meta Ads Manager and
            its leads will show here.
          </div>
        ) : (
          forms.data.data.map((f) => (
            <div key={f.id} style={row}>
              <span
                style={{ fontSize: 12.5, fontWeight: 700, color: "#101828" }}
              >
                {f.name}
              </span>
              {f.status && (
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 800,
                    color: "#3538CD",
                    background: "#EEF4FF",
                    borderRadius: 20,
                    padding: "3px 9px",
                  }}
                >
                  {f.status}
                </span>
              )}
              <span
                style={{ marginLeft: "auto", fontSize: 12, color: "#475467" }}
              >
                {f.leadsCount ?? 0} leads
              </span>
            </div>
          ))
        )}
      </div>

      <div style={card}>
        <div style={head}>
          <h3
            style={{
              margin: 0,
              fontSize: 14.5,
              fontWeight: 800,
              color: "#101828",
            }}
          >
            Partnership content
          </h3>
          <div style={{ fontSize: 12, color: "#667085", marginTop: 3 }}>
            Creator posts that tag your Page or Instagram account as a paid
            partner, and whether you can run them as ads.
          </div>
        </div>
        {partnership.isLoading ? (
          <div style={muted}>Loading partnership content…</div>
        ) : partnership.isError ? (
          <div style={muted}>{errorText(partnership.error)}</div>
        ) : !partnership.data?.data.length ? (
          <div style={muted}>
            No creator has tagged you as a paid partner yet.
          </div>
        ) : (
          partnership.data.data.map((p) => (
            <div key={p.id} style={row}>
              <span
                style={{ fontSize: 12.5, fontWeight: 700, color: "#101828" }}
              >
                {p.creator ?? "Creator"}
              </span>
              <span style={{ fontSize: 12, color: "#667085" }}>
                {p.platform ?? ""} {p.mediaType ? `· ${p.mediaType}` : ""}
              </span>
              <span
                style={{ fontSize: 12, color: "#475467", flex: "1 1 240px" }}
              >
                {(p.caption ?? "").slice(0, 120)}
              </span>
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 800,
                  color: "#0E8442",
                  background: "#E8F7EE",
                  borderRadius: 20,
                  padding: "3px 9px",
                }}
              >
                {p.adEligibility ?? p.permissionStatus ?? "Unknown"}
              </span>
              {p.permalink && (
                <a
                  href={p.permalink}
                  target="_blank"
                  rel="noreferrer"
                  style={{ fontSize: 12, fontWeight: 700, color: "#3538CD" }}
                >
                  Open post
                </a>
              )}
            </div>
          ))
        )}
      </div>
    </>
  );
}
