import type { Metadata } from "next";
import { nxJakarta as jakarta } from "@/fonts";
import "@/components/auth-flow/auth-flow.css";

// Auth pages are never indexed: noindex + nofollow for the whole
// (auth) group — /login, /signup, /forgot-password, /reset-password,
// /verify-email, /setup-mfa, /check-email. robots.txt also disallows
// them, but the meta tag is what removes an already-indexed URL.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

/** Layout A (Auth & Onboarding design): minimal white page, one centered card, no marketing panel. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={`nx-flow ${jakarta.variable}`}>
      <main
        className="nx-auth-zoom"
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          padding: "48px 20px 100px",
          gap: 18,
          background: "#fff",
        }}
      >
        {children}
      </main>
    </div>
  );
}
