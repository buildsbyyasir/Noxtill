import type { Metadata } from "next";
import { nxJakarta as jakarta } from "@/fonts";
import "@/components/auth-flow/auth-flow.css";
import "./legacy-auth.css";
import { AuthLayoutShell } from "@/components/auth-flow/auth-layout-shell";

// Auth pages are never indexed: noindex + nofollow for the whole
// (auth) group — /login, /signup, /forgot-password, /reset-password,
// /verify-email, /setup-mfa, /check-email. robots.txt also disallows
// them, but the meta tag is what removes an already-indexed URL.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

/** Login and signup use the earlier workspace-card design; other auth steps keep the emerald shell. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return <AuthLayoutShell fontClassName={jakarta.variable}>{children}</AuthLayoutShell>;
}
