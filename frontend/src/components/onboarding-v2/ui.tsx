"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, ChevronDown, Search } from "lucide-react";
import { ONBOARDING_COUNTRIES, countryByIso, type OnboardingCountry } from "@/components/onboarding-flow/countries";

export const inputCls =
  "w-full rounded-xl border border-[#D8D0BF] bg-[#FAF7F0]/50 px-4 py-3 text-sm text-[#182420] placeholder-[#6A7972] focus:border-[#0C4B3B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0C4B3B]/15";
export const primaryBtn =
  "rounded-xl bg-[#0C4B3B] px-7 py-3 text-sm font-semibold text-white hover:bg-[#093A2E] transition-colors disabled:opacity-60 cursor-pointer";
export const secondaryBtn =
  "inline-flex items-center gap-1.5 rounded-xl border border-[#D8D0BF] bg-white px-5 py-3 text-sm font-semibold text-[#182420] hover:bg-[#FAF7F0] transition-colors cursor-pointer";

export function Card({ children }: { children: ReactNode }) {
  return <div className="rounded-2xl border border-[#D8D0BF] bg-white p-6 sm:p-10 shadow-xs">{children}</div>;
}

export function BackLink({ onClick, children = "Back" }: { onClick: () => void; children?: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="mb-5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#4A5A53] hover:text-[#182420] cursor-pointer">
      <ArrowLeft className="h-3.5 w-3.5" />
      {children}
    </button>
  );
}

export function ErrorBox({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div role="alert" className="mt-5 rounded-xl border border-[#B94A3D]/30 bg-[#B94A3D]/8 px-4 py-3 text-sm text-[#913328]">
      {message}
    </div>
  );
}

export function Flag({ country }: { country: OnboardingCountry }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={country.flag} alt="" aria-hidden className="h-3.5 w-5 shrink-0 rounded-[2px] object-cover ring-1 ring-black/10" />;
}

/** Click-outside + searchable dropdown used for both the country and the dial-code pickers. */
export function SearchableCountry({
  value,
  onChange,
  label,
  optional = true,
  mode = "name",
  emptyLabel,
}: {
  value: string;
  onChange: (iso: string) => void;
  label: string;
  optional?: boolean;
  mode?: "name" | "dial";
  emptyLabel: string;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);
  const selected = value ? countryByIso(value) : null;
  const list = ONBOARDING_COUNTRIES.filter((c) => `${c.name} ${c.iso} ${c.dial} ${c.currency}`.toLowerCase().includes(q.trim().toLowerCase()));
  const small = mode === "dial";
  return (
    <div ref={ref} className={small ? "relative shrink-0" : "relative"}>
      {!small && (
        <div className="mb-1.5 flex items-center justify-between">
          <span className="text-sm font-semibold text-[#182420]">{label}</span>
          {selected ? (
            <button type="button" onClick={() => onChange("")} className="text-xs text-[#0C4B3B] hover:underline cursor-pointer">
              Skip / Clear
            </button>
          ) : (
            optional && <span className="text-xs text-[#4A5A53]">Optional</span>
          )}
        </div>
      )}
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={
          small
            ? "inline-flex h-full items-center gap-2 rounded-xl border border-[#D8D0BF] bg-[#FAF7F0]/50 px-3 py-3 font-mono text-xs font-medium text-[#182420] hover:bg-white cursor-pointer"
            : "flex w-full items-center justify-between rounded-xl border border-[#D8D0BF] bg-[#FAF7F0]/50 px-4 py-3 text-left text-sm text-[#182420] hover:bg-white cursor-pointer"
        }
      >
        <span className="inline-flex min-w-0 items-center gap-2.5">
          {selected ? (
            <>
              <Flag country={selected} />
              <span className="truncate">{small ? selected.dial : `${selected.name} (${selected.currency})`}</span>
            </>
          ) : (
            <span>{emptyLabel}</span>
          )}
        </span>
        <ChevronDown className="h-4 w-4 shrink-0 text-[#4A5A53]" />
      </button>
      {open && (
        <div className={`absolute z-30 mt-1.5 overflow-hidden rounded-xl border border-[#D8D0BF] bg-white shadow-lg ${small ? "left-0 w-64" : "w-full"}`}>
          <div className="flex items-center gap-2 border-b border-[#D8D0BF]/60 p-2">
            <Search className="h-3.5 w-3.5 text-[#4A5A53]" />
            <input type="text" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search country..." aria-label="Search country" className="w-full text-xs text-[#182420] focus:outline-none" />
          </div>
          <ul className="max-h-52 overflow-y-auto py-1">
            {!small && (
              <li>
                <button
                  type="button"
                  onClick={() => {
                    onChange("");
                    setOpen(false);
                  }}
                  className="w-full px-3.5 py-2 text-left text-xs text-[#4A5A53] hover:bg-[#FAF7F0] cursor-pointer"
                >
                  {emptyLabel}
                </button>
              </li>
            )}
            {list.map((c) => (
              <li key={c.iso}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(c.iso);
                    setOpen(false);
                    setQ("");
                  }}
                  className="flex w-full items-center justify-between gap-2 px-3.5 py-2 text-left text-xs text-[#182420] hover:bg-[#FAF7F0] cursor-pointer"
                >
                  <span className="inline-flex min-w-0 items-center gap-2.5">
                    <Flag country={c} />
                    <span className="truncate">{c.name}</span>
                  </span>
                  <span className="shrink-0 font-mono text-[#4A5A53]">{small ? c.dial : c.currency}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
