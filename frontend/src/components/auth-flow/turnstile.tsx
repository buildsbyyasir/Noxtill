"use client";

import { useEffect, useRef } from "react";

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, opts: { sitekey: string; action: "login" | "signup" | "forgot_password"; callback: (t: string) => void; "expired-callback"?: () => void; "error-callback"?: () => void }) => string;
      remove: (id: string) => void;
    };
  }
}

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
export const turnstileEnabled = Boolean(SITE_KEY) || process.env.NODE_ENV === "production";

/**
 * Bot challenge on sign-in, signup and password reset (auth security spec §10.2). Renders only
 * when NEXT_PUBLIC_TURNSTILE_SITE_KEY is configured; the token is verified server-side.
 */
export function Turnstile({ action, onToken, resetKey = 0 }: { action: "login" | "signup" | "forgot_password"; onToken: (token: string | null) => void; resetKey?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!SITE_KEY || !ref.current) return;
    let widgetId: string | undefined;
    const mount = () => {
      if (window.turnstile && ref.current) {
        widgetId = window.turnstile.render(ref.current, {
          sitekey: SITE_KEY,
          action,
          callback: (t) => onToken(t),
          "expired-callback": () => onToken(null),
          "error-callback": () => onToken(null),
        });
      }
    };
    if (window.turnstile) mount();
    else {
      const s = document.createElement("script");
      s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      s.async = true;
      s.onload = mount;
      document.head.appendChild(s);
    }
    return () => {
      if (widgetId) window.turnstile?.remove(widgetId);
    };
  }, [action, onToken, resetKey]);
  if (!SITE_KEY) {
    if (process.env.NODE_ENV !== "production") return null;
    return (
      <p role="alert" style={{ display: "flex", justifyContent: "center", margin: "0 0 16px", color: "#B94A3D", fontSize: 12 }}>
        Security verification is not configured. Please try again later.
      </p>
    );
  }
  return <div ref={ref} style={{ display: "flex", justifyContent: "center", margin: "0 0 16px" }} />;
}
