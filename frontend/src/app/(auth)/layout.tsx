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

/** Auth screens: one white card centred on the emerald backdrop (Noxtill auth design). */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={`nx-flow ${jakarta.variable}`} style={{ background: "radial-gradient(120% 90% at 15% 15%, #16835D 0%, #0C4B3B 48%, #073328 100%)", position: "relative", overflow: "hidden" }}>
      <svg aria-hidden className="pointer-events-none fixed inset-0 h-full w-full" style={{ opacity: 0.8 }} viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="nxAuthWaveL" x1="0%" y1="100%" x2="80%" y2="0%">
            <stop offset="0%" stopColor="#35D492" stopOpacity="0.92" />
            <stop offset="55%" stopColor="#12805A" stopOpacity="0.6" />
            <stop offset="100%" stopColor="#0C4B3B" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="nxAuthWaveR" x1="100%" y1="20%" x2="20%" y2="100%">
            <stop offset="0%" stopColor="#38D996" stopOpacity="0.9" />
            <stop offset="50%" stopColor="#14855E" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#08362B" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d="M-120,960 C120,660 320,560 560,640 C780,710 920,880 1120,960 L-120,960 Z" fill="url(#nxAuthWaveL)" />
        <path d="M1540,180 C1260,300 1080,540 1040,940 L1560,940 Z" fill="url(#nxAuthWaveR)" />
        <path d="M-80,-40 C160,120 420,160 660,-60 L-80,-60 Z" fill="#10694C" fillOpacity="0.35" />
      </svg>
      <main
        style={{
          position: "relative",
          zIndex: 1,
          minHeight: "100vh",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          padding: "32px 16px 48px",
          gap: 18,
        }}
      >
        {children}
      </main>
    </div>
  );
}
