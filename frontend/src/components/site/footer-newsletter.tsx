"use client";

import { useState } from "react";
import { EMAIL_RE } from "@/components/site/legal/use-legal";
import { submitLegalForm } from "@/lib/legal-public-api";

/**
 * Bare newsletter form for the dark site-footer. The surrounding card
 * (title, subtitle, privacy line, social icons) is drawn by site-footer.tsx —
 * this component owns the input + submit + status line only.
 */
export function FooterNewsletter() {
  const [email, setEmail] = useState("");
  const [hp, setHp] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState(false);
  const [tried, setTried] = useState(false);
  const valid = EMAIL_RE.test(email);

  const subscribe = (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (hp) return;
    if (!valid) {
      setMsg("Enter a valid email address.");
      setErr(true);
      return;
    }
    setBusy(true);
    setMsg("");
    setErr(false);
    submitLegalForm({ route: "newsletter", fields: { email }, page: "/footer", website: hp })
      .then(() => {
        setBusy(false);
        setErr(false);
        setEmail("");
        setTried(false);
        setMsg("Thanks — you're subscribed.");
      })
      .catch(() => {
        setBusy(false);
        setErr(true);
        setMsg("We couldn't sign you up just now. Please try again.");
      });
  };

  const panelBorder = "rgba(255,255,255,0.14)";
  const errBorder = "#F87171";

  return (
    <div>
      <form onSubmit={subscribe} noValidate>
        <label
          htmlFor="nxf-email"
          style={{
            position: "absolute",
            width: 1,
            height: 1,
            overflow: "hidden",
            clip: "rect(0 0 0 0)",
            whiteSpace: "nowrap",
          }}
        >
          Email address
        </label>
        <div
          style={{
            display: "flex",
            alignItems: "stretch",
            gap: 0,
            background: "#0B1310",
            border: `1px solid ${tried && !valid ? errBorder : panelBorder}`,
            borderRadius: 10,
            overflow: "hidden",
          }}
        >
          <input
            id="nxf-email"
            type="email"
            autoComplete="email"
            placeholder="Enter your email address"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={tried && !valid}
            aria-describedby="nxf-msg"
            style={{
              flex: 1,
              minWidth: 0,
              padding: "12px 14px",
              background: "transparent",
              border: 0,
              outline: 0,
              color: "#F1F5F3",
              fontSize: 14,
              fontFamily: "inherit",
            }}
          />
          <button
            type="submit"
            disabled={busy}
            style={{
              flex: "none",
              padding: "0 18px",
              background: busy ? "#0A5C3B" : "#0F7A4E",
              color: "#FFFFFF",
              border: 0,
              fontSize: 14,
              fontWeight: 700,
              fontFamily: "inherit",
              cursor: busy ? "default" : "pointer",
              letterSpacing: "-0.005em",
              transition: "background .15s",
            }}
          >
            {busy ? "Submitting…" : "Subscribe →"}
          </button>
        </div>
        <input
          type="text"
          name="company_website"
          tabIndex={-1}
          autoComplete="off"
          aria-hidden="true"
          value={hp}
          onChange={(e) => setHp(e.target.value)}
          style={{ position: "absolute", left: "-9999px", width: 1, height: 1 }}
        />
      </form>

      <p
        id="nxf-msg"
        role="status"
        aria-live="polite"
        style={{
          margin: "10px 0 0",
          minHeight: 18,
          fontSize: 13,
          color: err ? "#F87171" : "#6BE1A5",
          fontWeight: 600,
        }}
      >
        {msg}
      </p>
    </div>
  );
}
