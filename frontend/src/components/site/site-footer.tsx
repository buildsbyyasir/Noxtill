import type { ReactElement } from "react";
import Link from "next/link";
import { ChatWidget } from "@/components/site/chat-widget";
import { FooterNewsletter } from "@/components/site/footer-newsletter";
import {
  AI_AGENTS_LIST,
  BUSINESS_NEEDS_CLUSTERS,
  FOOTER_BOTTOM,
  FOOTER_COLUMNS,
  FOOTER_SOCIALS,
} from "@/lib/marketing/footer-links";

/**
 * Site-wide footer — rebuilt pixel-close to the master-theme design (dark
 * navy/green background, 6 link columns, 12 business-need cards, 7 AI-agent
 * chips, newsletter card, bottom legal bar). All inline-styled with the
 * Noxtill brand palette (deep green + bright green accents).
 */

const BG = "#0C1512";
const PANEL = "#111F1A";
const PANEL_BORDER = "rgba(255,255,255,0.08)";
const BRAND_GREEN = "#0F7A4E";
const BRAND_GREEN_DARK = "#0A5C3B";
const TEXT_PRIMARY = "#F1F5F3";
const TEXT_SECONDARY = "#9AA8A2";
const TEXT_MUTED = "#6C7A74";

function SocialIcon({ name }: { name: string }) {
  const common = { width: 18, height: 18, fill: "currentColor" } as const;
  if (name === "LinkedIn")
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" {...common}>
        <path d="M4.98 3.5C4.98 4.88 3.87 6 2.5 6S0 4.88 0 3.5 1.11 1 2.5 1s2.48 1.12 2.48 2.5zM.22 8.5h4.56V23H.22zM8.34 8.5h4.37v2h.06c.61-1.15 2.11-2.37 4.34-2.37 4.64 0 5.5 3.05 5.5 7.02V23h-4.56v-6.63c0-1.58-.03-3.6-2.2-3.6-2.2 0-2.54 1.72-2.54 3.49V23H8.34z" />
      </svg>
    );
  if (name === "X")
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" {...common}>
        <path d="M18.244 2H21.5l-7.5 8.57L22.5 22h-6.82l-5.35-6.98L4.1 22H.84l8.04-9.19L.5 2h6.98l4.84 6.4L18.244 2zm-1.2 18h1.88L6.04 4H4.02l13.024 16z" />
      </svg>
    );
  if (name === "Instagram")
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" {...common}>
        <path d="M12 2.16c3.2 0 3.58.01 4.85.07 1.17.05 1.8.25 2.22.41.56.22.96.48 1.38.9s.68.82.9 1.38c.16.42.36 1.05.41 2.22.06 1.27.07 1.65.07 4.85s-.01 3.58-.07 4.85c-.05 1.17-.25 1.8-.41 2.22-.22.56-.48.96-.9 1.38s-.82.68-1.38.9c-.42.16-1.05.36-2.22.41-1.27.06-1.65.07-4.85.07s-3.58-.01-4.85-.07c-1.17-.05-1.8-.25-2.22-.41a3.7 3.7 0 0 1-1.38-.9 3.7 3.7 0 0 1-.9-1.38c-.16-.42-.36-1.05-.41-2.22C2.17 15.58 2.16 15.2 2.16 12s.01-3.58.07-4.85c.05-1.17.25-1.8.41-2.22.22-.56.48-.96.9-1.38s.82-.68 1.38-.9c.42-.16 1.05-.36 2.22-.41C8.42 2.17 8.8 2.16 12 2.16zM12 0C8.74 0 8.33.01 7.05.07 5.78.13 4.9.33 4.14.63a5.86 5.86 0 0 0-2.12 1.38A5.86 5.86 0 0 0 .63 4.14c-.3.76-.5 1.64-.56 2.91C.01 8.33 0 8.74 0 12s.01 3.67.07 4.95c.06 1.27.26 2.15.56 2.91.31.8.73 1.48 1.39 2.13s1.34 1.08 2.12 1.38c.76.3 1.64.5 2.91.56C8.33 23.99 8.74 24 12 24s3.67-.01 4.95-.07c1.27-.06 2.15-.26 2.91-.56.8-.31 1.48-.73 2.13-1.39s1.08-1.34 1.38-2.12c.3-.76.5-1.64.56-2.91.06-1.28.07-1.69.07-4.95s-.01-3.67-.07-4.95c-.06-1.27-.26-2.15-.56-2.91a5.86 5.86 0 0 0-1.38-2.12A5.86 5.86 0 0 0 19.86.63c-.76-.3-1.64-.5-2.91-.56C15.67.01 15.26 0 12 0zm0 5.84A6.16 6.16 0 1 0 12 18.16 6.16 6.16 0 0 0 12 5.84zm0 10.16a4 4 0 1 1 0-8 4 4 0 0 1 0 8zm6.4-11.85a1.44 1.44 0 1 0 0 2.88 1.44 1.44 0 0 0 0-2.88z" />
      </svg>
    );
  if (name === "YouTube")
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" {...common}>
        <path d="M23.498 6.186a3 3 0 0 0-2.11-2.123C19.5 3.5 12 3.5 12 3.5s-7.5 0-9.388.563A3 3 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3 3 0 0 0 2.11 2.123C4.5 20.5 12 20.5 12 20.5s7.5 0 9.388-.563a3 3 0 0 0 2.11-2.123C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.75 15.568V8.432L15.818 12 9.75 15.568z" />
      </svg>
    );
  if (name === "Facebook")
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" {...common}>
        <path d="M24 12.07C24 5.4 18.63 0 12 0S0 5.4 0 12.07C0 18.1 4.39 23.1 10.13 24v-8.44H7.08v-3.49h3.05V9.41c0-3.02 1.79-4.69 4.53-4.69 1.31 0 2.69.24 2.69.24v2.97h-1.52c-1.49 0-1.96.93-1.96 1.89v2.26h3.33l-.53 3.49h-2.8V24C19.61 23.1 24 18.1 24 12.07z" />
      </svg>
    );
  return null;
}

/* Small outline icon for the business-need cards. Uses currentColor; sized 22. */
function ClusterIcon({ title }: { title: string }) {
  const p = {
    width: 22,
    height: 22,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.9,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  const icons: Record<string, ReactElement> = {
    "AI Phone Receptionist": (
      <svg {...p}><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.37 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.33 1.85.57 2.81.7A2 2 0 0 1 22 16.92z" /></svg>
    ),
    "Customers (CRM)": (
      <svg {...p}><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="8.5" cy="7" r="4" /><path d="M20 8v6M23 11h-6" /></svg>
    ),
    Bookings: (
      <svg {...p}><rect width="18" height="18" x="3" y="4" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></svg>
    ),
    "Unified Inbox": (
      <svg {...p}><path d="M22 12h-6l-2 3h-4l-2-3H2" /><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" /></svg>
    ),
    "Automations & Workflows": (
      <svg {...p}><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="m8.59 13.51 6.83 3.98M15.41 6.51l-6.82 3.98" /></svg>
    ),
    "SEO Autopilot": (
      <svg {...p}><path d="M3 3v18h18" /><path d="m19 9-5 5-4-4-3 3" /></svg>
    ),
    "Reviews & Reputation": (
      <svg {...p}><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" /></svg>
    ),
    "Fast Sale (POS)": (
      <svg {...p}><rect width="16" height="10" x="4" y="11" rx="2" /><path d="M8 11V7a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v4M9 3h6" /><circle cx="8" cy="16" r="0.5" fill="currentColor" /><circle cx="12" cy="16" r="0.5" fill="currentColor" /><circle cx="16" cy="16" r="0.5" fill="currentColor" /></svg>
    ),
    "Field Service": (
      <svg {...p}><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" /></svg>
    ),
    "Business Intelligence": (
      <svg {...p}><line x1="18" x2="18" y1="20" y2="10" /><line x1="12" x2="12" y1="20" y2="4" /><line x1="6" x2="6" y1="20" y2="14" /></svg>
    ),
    "AI Photo Digitizer": (
      <svg {...p}><rect width="18" height="14" x="3" y="5" rx="2" /><circle cx="12" cy="12" r="3" /></svg>
    ),
    "Autonomous Commerce": (
      <svg {...p}><circle cx="9" cy="21" r="1" /><circle cx="20" cy="21" r="1" /><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" /></svg>
    ),
  };
  return icons[title] ?? (
    <svg {...p}><circle cx="12" cy="12" r="10" /></svg>
  );
}

function AgentIcon({ title }: { title: string }) {
  const p = {
    width: 18,
    height: 18,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.9,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  const icons: Record<string, ReactElement> = {
    "AI Receptionist": <svg {...p}><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.37 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.33 1.85.57 2.81.7A2 2 0 0 1 22 16.92z" /></svg>,
    "AI Sales Agent": <svg {...p}><path d="M3 3h18l-2 12H5L3 3zM3 3H1M7 21a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM17 21a1 1 0 1 0 0-2 1 1 0 0 0 0 2z" /></svg>,
    "AI Booking Agent": <svg {...p}><rect width="18" height="18" x="3" y="4" rx="2" /><path d="M16 2v4M8 2v4M3 10h18M9 16l2 2 4-4" /></svg>,
    "AI Support Agent": <svg {...p}><circle cx="12" cy="12" r="10" /><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3M12 17h.01" /></svg>,
    "AI Marketing Agent": <svg {...p}><path d="m3 11 18-5v12L3 14v-3z" /><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6" /></svg>,
    "AI SEO Agent": <svg {...p}><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></svg>,
    "AI Business Assistant": <svg {...p}><circle cx="12" cy="12" r="3" /><path d="M12 1v6m0 10v6m11-11h-6M7 12H1m15.5-6.5-4.2 4.2m-4.2 4.2L4 18m15.5-2.5-4.2-4.2m-4.2-4.2L5 5" /></svg>,
  };
  return icons[title] ?? <svg {...p}><circle cx="12" cy="12" r="10" /></svg>;
}

export function SiteFooter() {
  return (
    <>
      <footer
        className="nl-noprint"
        style={{
          background: BG,
          color: TEXT_PRIMARY,
          fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
          borderTop: `1px solid ${PANEL_BORDER}`,
        }}
      >
        <div
          style={{
            maxWidth: 1400,
            margin: "0 auto",
            padding: "clamp(40px,4vw,72px) clamp(20px,3vw,40px)",
          }}
        >
          {/* ── TOP: brand + newsletter card ─────────────────── */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "minmax(0,1fr) minmax(0,1.1fr)",
              gap: "clamp(32px,4vw,56px)",
              alignItems: "start",
              paddingBottom: "clamp(32px,3vw,48px)",
              borderBottom: `1px solid ${PANEL_BORDER}`,
            }}
            className="nxf-top"
          >
            <div>
              <Link
                href="/"
                aria-label="Noxtill home"
                style={{ display: "inline-flex", alignItems: "center", gap: 12, color: TEXT_PRIMARY }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/brand/noxtill-logowhite.png"
                  alt="Noxtill"
                  width={2047}
                  height={461}
                  loading="lazy"
                  style={{ height: 36, width: "auto", display: "block" }}
                />
              </Link>
              <p
                style={{
                  margin: "20px 0 0",
                  fontSize: 17,
                  fontWeight: 600,
                  color: TEXT_PRIMARY,
                  lineHeight: 1.4,
                }}
              >
                One platform. A more capable business.
              </p>
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  marginTop: 14,
                  padding: "6px 12px",
                  borderRadius: 999,
                  background: "rgba(15,122,78,0.18)",
                  border: `1px solid rgba(15,122,78,0.35)`,
                  color: "#6BE1A5",
                  fontSize: 12,
                  fontWeight: 700,
                  letterSpacing: "0.02em",
                }}
              >
                AI-Powered Business Operating System
              </span>
              <ul
                style={{
                  listStyle: "none",
                  margin: "22px 0 0",
                  padding: 0,
                  display: "flex",
                  gap: 10,
                  flexWrap: "wrap",
                }}
              >
                {FOOTER_SOCIALS.map((s) => (
                  <li key={s.name}>
                    <a
                      href={s.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={s.name}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        width: 40,
                        height: 40,
                        borderRadius: 10,
                        background: PANEL,
                        border: `1px solid ${PANEL_BORDER}`,
                        color: TEXT_SECONDARY,
                        transition: "background .18s, color .18s, border-color .18s",
                      }}
                      className="nxf-social"
                    >
                      <SocialIcon name={s.name} />
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            <div
              style={{
                background: PANEL,
                border: `1px solid ${PANEL_BORDER}`,
                borderRadius: 18,
                padding: "clamp(22px,2vw,28px)",
              }}
            >
              <p style={{ margin: 0, fontSize: 20, fontWeight: 800, letterSpacing: "-0.01em" }}>
                Get Noxtill updates
              </p>
              <p style={{ margin: "6px 0 0", fontSize: 14, color: TEXT_SECONDARY, lineHeight: 1.5 }}>
                Product updates, new capabilities and business insights.
              </p>
              <div style={{ marginTop: 16 }}>
                <FooterNewsletter />
              </div>
              <p style={{ margin: "12px 0 0", fontSize: 12, color: TEXT_MUTED }}>
                No spam. Unsubscribe anytime. We respect your privacy.
              </p>
            </div>
          </div>

          {/* ── SIX LINK COLUMNS ─────────────────────────────── */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,160px),1fr))",
              gap: "clamp(24px,2.5vw,36px)",
              padding: "clamp(32px,3vw,48px) 0",
              borderBottom: `1px solid ${PANEL_BORDER}`,
            }}
          >
            {FOOTER_COLUMNS.map((col) => (
              <nav key={col.title} aria-label={col.title}>
                <p
                  style={{
                    margin: 0,
                    fontSize: 15,
                    fontWeight: 800,
                    color: TEXT_PRIMARY,
                    letterSpacing: "-0.01em",
                  }}
                >
                  {col.title}
                </p>
                <ul style={{ listStyle: "none", margin: "16px 0 0", padding: 0, display: "grid", gap: 10 }}>
                  {col.links.map((l) => (
                    <li key={l.label}>
                      <Link
                        href={l.href}
                        style={{
                          display: "inline-block",
                          fontSize: 14,
                          color: TEXT_SECONDARY,
                          lineHeight: 1.45,
                          transition: "color .15s",
                        }}
                        className="nxf-link"
                      >
                        {l.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            ))}
          </div>

          {/* ── EVERYTHING YOUR BUSINESS NEEDS ───────────────── */}
          <section style={{ padding: "clamp(32px,3vw,48px) 0" }}>
            <p style={{ margin: 0, fontSize: 22, fontWeight: 800, letterSpacing: "-0.015em" }}>
              Everything Your Business Needs
            </p>
            <p style={{ margin: "6px 0 0", fontSize: 14, color: TEXT_SECONDARY, lineHeight: 1.5 }}>
              Powerful tools to manage, automate and grow your business — all in one place.
            </p>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,280px),1fr))",
                gap: 14,
                marginTop: 22,
              }}
            >
              {BUSINESS_NEEDS_CLUSTERS.map((cluster) => (
                <Link
                  key={cluster.title}
                  href={cluster.href}
                  style={{
                    display: "block",
                    background: PANEL,
                    border: `1px solid ${PANEL_BORDER}`,
                    borderRadius: 14,
                    padding: 18,
                    color: TEXT_PRIMARY,
                    transition: "border-color .18s, background .18s, transform .18s",
                  }}
                  className="nxf-card"
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <span style={{ color: BRAND_GREEN, display: "inline-flex" }}>
                      <ClusterIcon title={cluster.title} />
                    </span>
                    <span style={{ fontSize: 15, fontWeight: 800, letterSpacing: "-0.01em" }}>
                      {cluster.title}
                    </span>
                  </div>
                  <ul style={{ listStyle: "none", margin: "10px 0 0", padding: 0, display: "flex", flexWrap: "wrap", gap: "4px 10px" }}>
                    {cluster.links.slice(0, 5).map((item, i) => (
                      <li key={item.label} style={{ fontSize: 12.5, color: TEXT_SECONDARY, display: "inline-flex", alignItems: "center", gap: 10 }}>
                        {i > 0 && <span style={{ color: TEXT_MUTED }}>·</span>}
                        {item.label}
                      </li>
                    ))}
                  </ul>
                </Link>
              ))}
            </div>
          </section>

          {/* ── MEET YOUR AI AGENTS ──────────────────────────── */}
          <section style={{ padding: "clamp(16px,2vw,24px) 0 clamp(32px,3vw,48px)" }}>
            <p style={{ margin: 0, fontSize: 18, fontWeight: 800, letterSpacing: "-0.01em" }}>
              Meet Your AI Agents
              <span style={{ fontSize: 13, fontWeight: 500, color: TEXT_SECONDARY, marginLeft: 10 }}>
                — Specialized AI agents to help you automate, communicate and grow.
              </span>
            </p>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,200px),1fr))",
                gap: 12,
                marginTop: 18,
              }}
            >
              {AI_AGENTS_LIST.map((agent) => (
                <Link
                  key={agent.title}
                  href={agent.href}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 12,
                    padding: "14px 14px",
                    background: PANEL,
                    border: `1px solid ${PANEL_BORDER}`,
                    borderRadius: 12,
                    color: TEXT_PRIMARY,
                    transition: "border-color .18s, background .18s",
                  }}
                  className="nxf-card"
                >
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      width: 34,
                      height: 34,
                      flex: "none",
                      borderRadius: 10,
                      background: "rgba(15,122,78,0.18)",
                      color: BRAND_GREEN,
                      border: `1px solid rgba(15,122,78,0.3)`,
                    }}
                  >
                    <AgentIcon title={agent.title} />
                  </span>
                  <span style={{ display: "block" }}>
                    <span style={{ display: "block", fontSize: 14, fontWeight: 800, letterSpacing: "-0.01em" }}>{agent.title}</span>
                    <span style={{ display: "block", fontSize: 12, color: TEXT_SECONDARY, marginTop: 2 }}>{agent.subtitle}</span>
                  </span>
                </Link>
              ))}
            </div>
          </section>

          {/* ── BOTTOM BAR ───────────────────────────────────── */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 20,
              paddingTop: "clamp(20px,2vw,28px)",
              borderTop: `1px solid ${PANEL_BORDER}`,
              flexWrap: "wrap",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <Link href="/" aria-label="Noxtill home" style={{ display: "inline-flex", alignItems: "center", color: TEXT_PRIMARY }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/brand/noxtill-logowhite.png"
                  alt="Noxtill"
                  width={2047}
                  height={461}
                  loading="lazy"
                  style={{ height: 22, width: "auto", display: "block" }}
                />
              </Link>
              <span style={{ fontSize: 13, color: TEXT_MUTED }}>
                © 2026 Noxtill LLC. All rights reserved.
              </span>
            </div>
            <nav
              aria-label="Legal shortcuts"
              style={{ display: "flex", flexWrap: "wrap", gap: "6px 10px", alignItems: "center" }}
            >
              {FOOTER_BOTTOM.map((b, i) => (
                <span key={b.label} style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
                  {i > 0 && <span aria-hidden="true" style={{ color: TEXT_MUTED }}>|</span>}
                  <Link
                    href={b.href}
                    style={{ fontSize: 12.5, color: TEXT_SECONDARY, transition: "color .15s" }}
                    className="nxf-link"
                  >
                    {b.label}
                  </Link>
                </span>
              ))}
            </nav>
          </div>
        </div>

        {/* scoped hover styles — inline would need JS */}
        <style>{`
          .nxf-link:hover { color: ${TEXT_PRIMARY} !important; }
          .nxf-social:hover { background: ${BRAND_GREEN_DARK} !important; color: #fff !important; border-color: ${BRAND_GREEN_DARK} !important; }
          .nxf-card:hover { border-color: rgba(15,122,78,0.55) !important; background: #16221D !important; }
          @media (max-width: 860px) {
            .nxf-top { grid-template-columns: 1fr !important; }
          }
        `}</style>
      </footer>
      <ChatWidget />
    </>
  );
}
