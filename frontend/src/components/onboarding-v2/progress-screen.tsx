"use client";

import { AlertCircle, ArrowLeft, CheckCircle2, Circle, Loader2 } from "lucide-react";
import type { V2Run } from "@/lib/onboarding-v2-api";

/** Full-screen green progress card. Every row is a real server stage — there are no fake percentages. */
export function ProgressScreen({
  mode,
  run,
  businessName,
  onBack,
  onRetry,
  onDashboard,
  leaving,
}: {
  mode: "analysis" | "provisioning";
  run: V2Run | null;
  businessName: string;
  onBack: () => void;
  onRetry?: () => void;
  onDashboard?: () => void;
  leaving?: boolean;
}) {
  const tasks = run?.tasks ?? [];
  const failed = run?.status === "failed";
  const done = mode === "provisioning" && run?.status === "done";
  const heading = failed ? "We hit a snag" : done ? "Your workspace is ready!" : mode === "analysis" ? "Reviewing your business details..." : "Setting up your workspace...";
  const sub = done
    ? `${businessName} is set up. Let's take you to your dashboard.`
    : mode === "analysis"
      ? "We're understanding your business and finding the category that fits best."
      : "Configuring the right tools and modules for your business.";
  return (
    <div className="relative flex min-h-screen w-full items-center justify-center overflow-hidden px-4 py-4" style={{ background: "radial-gradient(120% 90% at 15% 15%, #16835D 0%, #0C4B3B 48%, #073328 100%)" }}>
      <svg aria-hidden className="pointer-events-none fixed inset-0 h-full w-full opacity-80" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="nxv2WaveL" x1="0%" y1="100%" x2="80%" y2="0%">
            <stop offset="0%" stopColor="#35D492" stopOpacity="0.92" />
            <stop offset="55%" stopColor="#12805A" stopOpacity="0.6" />
            <stop offset="100%" stopColor="#0C4B3B" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="nxv2WaveR" x1="100%" y1="20%" x2="20%" y2="100%">
            <stop offset="0%" stopColor="#38D996" stopOpacity="0.9" />
            <stop offset="50%" stopColor="#14855E" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#08362B" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d="M-120,960 C120,660 320,560 560,640 C780,710 920,880 1120,960 L-120,960 Z" fill="url(#nxv2WaveL)" />
        <path d="M1540,180 C1260,300 1080,540 1040,940 L1560,940 Z" fill="url(#nxv2WaveR)" />
        <path d="M-80,-40 C160,120 420,160 660,-60 L-80,-60 Z" fill="#10694C" fillOpacity="0.35" />
      </svg>
      <div role="status" aria-live="polite" className="relative z-10 w-full max-w-[480px] rounded-[24px] bg-white px-7 py-8 shadow-[0_24px_64px_rgba(4,34,25,0.34)] sm:px-9 sm:py-10">
        <div className="flex flex-col items-center text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/noxtill-n.png" alt="Noxtill" className="mb-5 h-10 w-auto select-none object-contain" />
          {done && (
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[#E3F2EA] text-[#0C4B3B]">
              <CheckCircle2 className="h-7 w-7" />
            </div>
          )}
          <h1 className="text-2xl font-bold tracking-tight text-[#182420]">{heading}</h1>
          <p className="mt-2 text-sm text-[#4A5A53]">{sub}</p>
        </div>
        {!done && !failed && (
          <div className="mt-6 h-1.5 w-full overflow-hidden rounded-full bg-[#E6ECE9]">
            <div className="nx-indeterminate h-full w-2/5 rounded-full bg-[#0C4B3B]" />
          </div>
        )}
        <ul className="mt-6 space-y-3 rounded-2xl border border-[#D8D0BF]/70 bg-[#FAF7F0] p-4">
          {tasks.map((t) => (
            <li key={t.key} className="flex items-center gap-3 text-sm">
              {t.status === "completed" && <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0C4B3B]" aria-label="Completed" />}
              {t.status === "running" && <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#0C4B3B]" aria-label="Running" />}
              {t.status === "pending" && <Circle className="h-4 w-4 shrink-0 text-[#9DA9A3]" aria-label="Pending" />}
              {t.status === "failed" && <AlertCircle className="h-4 w-4 shrink-0 text-[#B94A3D]" aria-label="Attention needed" />}
              <span className={t.status === "completed" ? "font-medium text-[#182420]" : t.status === "running" ? "text-[#182420]" : "text-[#4A5A53]"}>{t.label}</span>
            </li>
          ))}
        </ul>
        {failed && (
          <div className="mt-5 rounded-xl border border-[#B94A3D]/30 bg-[#B94A3D]/8 p-3.5 text-xs text-[#913328]">
            <p>{run?.error || "Setup was interrupted. Your answers are saved."}</p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8D0BF] bg-white px-3.5 py-2 text-xs font-semibold text-[#182420] hover:bg-[#FAF7F0] cursor-pointer">
                <ArrowLeft className="h-3.5 w-3.5" />
                Back
              </button>
              {onRetry && (
                <button type="button" onClick={onRetry} className="rounded-lg bg-[#0C4B3B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#093A2E] cursor-pointer">
                  Retry setup safely
                </button>
              )}
            </div>
          </div>
        )}
        {done && onDashboard && (
          <button type="button" disabled={leaving} onClick={onDashboard} className="mt-6 w-full rounded-xl bg-[#0C4B3B] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#093A2E] disabled:opacity-60 cursor-pointer">
            {leaving ? "Opening..." : "Go to Dashboard →"}
          </button>
        )}
      </div>
    </div>
  );
}
