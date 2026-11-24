"use client";

import type { CSSProperties, InputHTMLAttributes, ReactNode } from "react";
import Link from "next/link";
import { useState } from "react";

/* Shared pieces of "Layout A" (Login, Signup, Check email, Confirmed, Forgot, Reset) — every value
 * below is lifted from Noxtill Auth & Onboarding.dc.html. */

export const C = {
  ink: "#182420",
  secondary: "#4A5A53",
  muted: "#6A7972",
  slate: "#4A5A53",
  hairline: "#E4E7E5",
  inputBorder: "#E4E7E5",
  divider: "#E7EAE8",
  primary: "#0C4B3B",
  confirm: "#0C4B3B",
  active: "#0C4B3B",
  complete: "#0C4B3B",
  mint: "#E6F4ED",
  mintSoft: "#E6F4ED",
  danger: "#B94A3D",
};

export function AuthCard({ children, wide, padding, style }: { children: ReactNode; wide?: boolean; padding?: string; style?: CSSProperties }) {
  return (
    <div
      className="nx-auth-card"
      style={{
        width: "100%",
        maxWidth: wide ? 520 : 440,
        borderRadius: 24,
        padding: padding ?? "26px 32px 28px",
        boxShadow: "0 24px 64px rgba(4,34,25,0.34)",
        background: "#fff",
        animation: "nxFade .45s ease both",
        ...style,
      }}
    >
      {children}
    </div>
  );
}

export function LogoN({ width = 64 }: { width?: number }) {
  return (
    <div style={{ display: "flex", justifyContent: "center" }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- brand asset rendered at an exact design width */}
      <img src="/brand/noxtill-n.png" alt="Noxtill" style={{ width, height: "auto", display: "block" }} />
    </div>
  );
}

export function Title({ children, size = 25, margin = "8px 0 4px" }: { children: ReactNode; size?: number; margin?: string }) {
  return (
    <h1 style={{ fontSize: size, lineHeight: 1.15, fontWeight: 700, letterSpacing: "-.02em", textAlign: "center", margin, color: C.ink }}>
      {children}
    </h1>
  );
}

export function Subtitle({ children, size = 14, margin = "0 0 16px", lineHeight }: { children: ReactNode; size?: number; margin?: string; lineHeight?: number }) {
  return <p style={{ fontSize: size, color: C.secondary, textAlign: "center", margin, lineHeight }}>{children}</p>;
}

export function FieldLabel({ children, htmlFor }: { children: ReactNode; htmlFor?: string }) {
  return (
    <label htmlFor={htmlFor} style={{ display: "block", fontSize: 12, fontWeight: 600, marginBottom: 6, color: C.ink }}>
      {children}
    </label>
  );
}

const inputStyle: CSSProperties = {
  width: "100%",
  height: 42,
  border: `1px solid ${C.inputBorder}`,
  borderRadius: 12,
  padding: "0 14px",
  fontSize: 14,
  color: C.ink,
  background: "#F3F5F4",
};

export function MailIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="2" y="4" width="20" height="16" rx="2" />
      <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
    </svg>
  );
}

export function LockIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="3" y="11" width="18" height="11" rx="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  );
}

const leadingIcon: CSSProperties = { position: "absolute", left: 14, top: 13, color: C.secondary, pointerEvents: "none", display: "flex" };

export function TextField({ style, invalid, icon, ...props }: InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean; icon?: ReactNode }) {
  const own: CSSProperties = { ...inputStyle, ...(icon ? { paddingLeft: 40 } : null), ...(invalid ? { border: `1px solid ${C.danger}` } : null) };
  if (!icon) return <input {...props} style={{ ...own, ...style }} />;
  // Spacing the caller passes (marginBottom) belongs on the wrapper so the icon stays inside the field.
  return (
    <div style={{ position: "relative", ...style }}>
      <span style={leadingIcon}>{icon}</span>
      <input {...props} style={own} />
    </div>
  );
}

export function PasswordField({
  value,
  onChange,
  placeholder,
  marginBottom = 16,
  autoComplete,
  id,
  invalid,
  icon = true,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  marginBottom?: number;
  autoComplete?: string;
  id?: string;
  invalid?: boolean;
  icon?: boolean;
}) {
  const [show, setShow] = useState(false);
  return (
    <div style={{ position: "relative", marginBottom }}>
      {icon && (
        <span style={leadingIcon}>
          <LockIcon />
        </span>
      )}
      <input
        id={id}
        type={show ? "text" : "password"}
        placeholder={placeholder}
        value={value}
        autoComplete={autoComplete}
        onChange={(e) => onChange(e.target.value)}
        style={{ ...inputStyle, padding: icon ? "0 44px 0 40px" : "0 44px 0 14px", ...(invalid ? { border: `1px solid ${C.danger}` } : null) }}
      />
      <button
        type="button"
        onClick={() => setShow((v) => !v)}
        aria-label={show ? "Hide password" : "Show password"}
        style={{ position: "absolute", right: 6, top: 3, width: 36, height: 36, border: 0, background: "transparent", cursor: "pointer", color: C.secondary, display: "grid", placeItems: "center" }}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z" />
          <circle cx="12" cy="12" r="3" />
          {show && <path d="M3 3l18 18" />}
        </svg>
      </button>
    </div>
  );
}

/** Weak / Fair / Strong — same thresholds as the design prototype. */
export function strengthOf(pw: string): 0 | 1 | 2 | 3 {
  return pw.length >= 10 ? 3 : pw.length >= 7 ? 2 : pw.length > 0 ? 1 : 0;
}

export function StrengthMeter({ password, marginBottom = 20 }: { password: string; marginBottom?: number }) {
  const score = strengthOf(password);
  const color = (n: number) => (score >= n ? (score === 3 ? C.complete : score === 2 ? "#D97706" : C.danger) : C.divider);
  const label = score === 3 ? "Strong" : score === 2 ? "Fair" : score === 1 ? "Weak" : "";
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom }} aria-live="polite">
      {[1, 2, 3].map((n) => (
        <div key={n} style={{ flex: 1, height: 5, borderRadius: 99, background: color(n) }} />
      ))}
      <span style={{ fontSize: 12, fontWeight: 700, color: C.secondary, minWidth: 54, textAlign: "right" }}>{label}</span>
    </div>
  );
}

export function ArrowRight({ size = 18, width = 2.4 }: { size?: number; width?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

export function ArrowLeft({ size = 18, width = 2.1 }: { size?: number; width?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round">
      <path d="M19 12H5M11 6l-6 6 6 6" />
    </svg>
  );
}

export function PrimaryButton({
  children,
  onClick,
  type = "button",
  disabled,
  height = 42,
  background = C.primary,
  hover = "primary",
  style,
}: {
  children: ReactNode;
  onClick?: () => void;
  type?: "button" | "submit";
  disabled?: boolean;
  height?: number;
  background?: string;
  hover?: "primary" | "confirm";
  style?: CSSProperties;
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={hover === "confirm" ? "nx-hover-confirm" : "nx-hover-primary"}
      style={{
        width: "100%",
        height,
        border: 0,
        borderRadius: 12,
        background,
        color: "#fff",
        fontSize: 14,
        fontWeight: 600,
        cursor: "pointer",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 10,
        opacity: disabled ? 0.7 : 1,
        ...style,
      }}
    >
      {children}
    </button>
  );
}

export function OrDivider({ label, margin = "14px 0" }: { label: string; margin?: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 14, margin }}>
      <div style={{ height: 1, background: C.divider, flex: 1 }} />
      <span style={{ fontSize: 12, color: C.secondary }}>{label}</span>
      <div style={{ height: 1, background: C.divider, flex: 1 }} />
    </div>
  );
}

export function InfoNote({ children, margin = "0 0 20px", tone = "neutral" }: { children: ReactNode; margin?: string; tone?: "neutral" | "success" | "danger" }) {
  const bg = tone === "success" ? C.mintSoft : tone === "danger" ? "#FEF2F2" : "#F6F8FA";
  const fg = tone === "success" ? C.primary : tone === "danger" ? "#B91C1C" : C.slate;
  const icon = tone === "success" ? C.confirm : tone === "danger" ? C.danger : C.secondary;
  return (
    <div role={tone === "danger" ? "alert" : undefined} style={{ display: "flex", gap: 12, alignItems: "flex-start", background: bg, borderRadius: 12, padding: "14px 16px", margin }}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={icon} strokeWidth="1.8" style={{ flex: "none", marginTop: 1 }}>
        <circle cx="12" cy="12" r="9.5" />
        <path d="M12 11v5M12 7.6v.5" strokeLinecap="round" />
      </svg>
      <p style={{ margin: 0, fontSize: 14.5, color: fg, lineHeight: 1.5 }}>{children}</p>
    </div>
  );
}

export function BackToLogin({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: 10, border: 0, background: "transparent", padding: 6, cursor: "pointer", fontSize: 15.5, fontWeight: 600, color: C.slate }}
    >
      <ArrowLeft />
      Back to login
    </button>
  );
}

export function GoogleIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden>
      <path fill="#4285F4" d="M23 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.2a5.3 5.3 0 0 1-2.3 3.5v2.9h3.7c2.2-2 3.4-5 3.4-8.6z" />
      <path fill="#34A853" d="M12 24c3.1 0 5.7-1 7.6-2.8l-3.7-2.9c-1 .7-2.3 1.1-3.9 1.1-3 0-5.5-2-6.4-4.7H1.8v3A11.9 11.9 0 0 0 12 24z" />
      <path fill="#FBBC05" d="M5.6 14.7a7 7 0 0 1 0-4.6v-3H1.8a12 12 0 0 0 0 10.7z" />
      <path fill="#EA4335" d="M12 4.8c1.7 0 3.2.6 4.4 1.7l3.3-3.3A11.6 11.6 0 0 0 1.8 7.1l3.8 3a7.1 7.1 0 0 1 6.4-5.3z" />
    </svg>
  );
}

export function MicrosoftIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 21 21" aria-hidden>
      <path fill="#F25022" d="M0 0h10v10H0z" />
      <path fill="#7FBA00" d="M11 0h10v10H11z" />
      <path fill="#00A4EF" d="M0 11h10v10H0z" />
      <path fill="#FFB900" d="M11 11h10v10H11z" />
    </svg>
  );
}

export function FacebookIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden>
      <circle cx="12" cy="12" r="12" fill="#1877F2" />
      <path fill="#fff" d="M15.1 15.5l.5-3.5h-3.3V9.8c0-1 .5-1.9 2-1.9h1.5V5c0 0-1.4-.2-2.7-.2-2.8 0-4.6 1.7-4.6 4.7V12H5.4v3.5h3.1V24c.6.1 1.3.1 1.9.1s1.3 0 1.9-.1v-8.5h2.8z" />
    </svg>
  );
}

/** Generic passkey glyph (person + key) — no vendor biometric imagery. */
export function PasskeyIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={C.ink} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="9" cy="7.5" r="3.5" />
      <path d="M2.5 20v-1.5A5.5 5.5 0 0 1 8 13h2.5" />
      <circle cx="17.5" cy="13.5" r="2.5" />
      <path d="M17.5 16v5.5M17.5 19h2" />
    </svg>
  );
}

export function SocialButton({ children, onClick, disabled, title, tone = "plain" }: { children: ReactNode; onClick: () => void; disabled?: boolean; title?: string; tone?: "plain" | "mint" }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-disabled={disabled}
      className="nx-hover-soft"
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 12,
        height: 38,
        border: `1px solid ${tone === "mint" ? "#CFE6DA" : "#DCE1DF"}`,
        background: tone === "mint" ? C.mint : "#fff",
        borderRadius: 12,
        fontSize: 14,
        fontWeight: 500,
        color: C.ink,
        cursor: "pointer",
        width: "100%",
      }}
    >
      {children}
    </button>
  );
}

export function FormError({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" style={{ margin: "-6px 0 14px", fontSize: 14, color: C.danger, fontWeight: 600, lineHeight: 1.45 }}>
      {message}
    </p>
  );
}

/** Logo, headline and the Sign In / Sign Up switch shared by the login and signup cards. */
export function AuthHeader({ active }: { active: "signin" | "signup" | null }) {
  const tab = (isActive: boolean): CSSProperties => ({
    display: "block",
    textAlign: "center",
    borderRadius: 999,
    padding: "8px 0",
    fontSize: 14,
    whiteSpace: "nowrap",
    textDecoration: "none",
    ...(isActive
      ? { background: "linear-gradient(90deg,#8BE6BD,#5BD69F)", color: "#07382B", fontWeight: 600, boxShadow: "0 1px 2px rgba(0,0,0,.06)" }
      : { color: C.secondary, fontWeight: 500 }),
  });
  return (
    <>
      <LogoN />
      <Title>Set up your workspace</Title>
      <Subtitle margin="0 0 16px">2 minutes. No credit card.</Subtitle>
      {active && (
        <div role="tablist" aria-label="Authentication mode" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", borderRadius: 999, background: "#F1F3F2", padding: 4, marginBottom: 16 }}>
          <Link role="tab" aria-selected={active === "signin"} href="/login" className="nx-tab" style={tab(active === "signin")}>
            Sign In
          </Link>
          <Link role="tab" aria-selected={active === "signup"} href="/signup" className="nx-tab" style={tab(active === "signup")}>
            Sign Up
          </Link>
        </div>
      )}
    </>
  );
}

export function FormHeading({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div style={{ marginBottom: 14 }}>
      <h2 style={{ fontSize: 18, fontWeight: 700, color: C.ink, margin: 0 }}>{title}</h2>
      <p style={{ fontSize: 12, color: C.secondary, margin: "2px 0 0" }}>{subtitle}</p>
    </div>
  );
}
