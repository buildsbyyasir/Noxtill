"use client";

import { useMemo, useState } from "react";
import { Check, ChevronDown, ChevronRight, Search } from "lucide-react";
import { ApiError } from "@/lib/api-client";
import { confirmV2Category, type V2Catalog, type V2Session } from "@/lib/onboarding-v2-api";
import { BackLink, Card, ErrorBox, primaryBtn, secondaryBtn } from "./ui";

function search(catalog: V2Catalog, raw: string) {
  const q = raw.trim().toLowerCase();
  if (!q) return catalog.categories.map((category) => ({ category, subs: category.subcategories }));
  const out: { category: V2Catalog["categories"][number]; subs: V2Catalog["categories"][number]["subcategories"] }[] = [];
  for (const category of catalog.categories) {
    const catHit = category.name.toLowerCase().includes(q) || category.description.toLowerCase().includes(q) || category.aliases.some((a) => a.toLowerCase().includes(q));
    const subs = category.subcategories.filter((s) => s.name.toLowerCase().includes(q) || s.aliases.some((a) => a.toLowerCase().includes(q)));
    if (catHit || subs.length) out.push({ category, subs: subs.length ? subs : category.subcategories });
  }
  return out;
}

export function CategoryScreen({ session, catalog, onBack, onConfirmed }: { session: V2Session; catalog: V2Catalog; onBack: () => void; onConfirmed: (s: V2Session) => void }) {
  const cls = session.classification;
  const catId = session.confirmedCategoryId ?? cls?.categoryId ?? null;
  const subId = session.confirmedSubcategoryId ?? cls?.subcategoryId ?? null;
  const cat = catalog.categories.find((c) => c.id === catId);
  const sub = cat?.subcategories.find((s) => s.id === subId);
  const reliable = (cls?.mode === "suggested" || cls?.mode === "alternatives") && Boolean(cat && sub);

  const [manual, setManual] = useState(!reliable);
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<string | null>(catId);
  const [selCat, setSelCat] = useState<string | null>(catId);
  const [selSub, setSelSub] = useState<string | null>(subId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const results = useMemo(() => search(catalog, query), [catalog, query]);

  async function submit(c: string, s: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await confirmV2Category(c, s);
      onConfirmed(res.session);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to save business category.");
      setBusy(false);
    }
  }

  const pickedCat = catalog.categories.find((c) => c.id === selCat);
  const pickedSub = pickedCat?.subcategories.find((s) => s.id === selSub);

  return (
    <Card>
      <BackLink onClick={onBack}>Back to business details</BackLink>
      <h1 className="text-2xl font-bold tracking-tight text-[#182420] sm:text-[28px]">Choose your business category</h1>
      <ErrorBox message={error} />

      {!manual && cat && sub ? (
        <div className="mt-6">
          <div className="rounded-2xl border border-[#0C4B3B]/25 bg-[#FAF7F0] p-6">
            <p className="text-xs font-semibold text-[#4A5A53]">Recommended match for {session.businessName}</p>
            <div className="mt-3 space-y-1">
              <div className="text-xs text-[#4A5A53]">{cat.name}</div>
              <h2 className="text-2xl font-bold text-[#182420]">{sub.name}</h2>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-[#4A5A53]">{cls?.reason || cat.description}</p>
          </div>
          {(cls?.alternatives.length ?? 0) > 0 && (
            <div className="mt-4">
              <p className="mb-2 text-xs font-semibold text-[#4A5A53]">Other close matches:</p>
              <div className="flex flex-wrap gap-2">
                {cls!.alternatives.map((alt) => {
                  const ac = catalog.categories.find((c) => c.id === alt.categoryId);
                  const as = ac?.subcategories.find((s) => s.id === alt.subcategoryId);
                  if (!ac || !as) return null;
                  return (
                    <button key={as.id} type="button" disabled={busy} onClick={() => submit(ac.id, as.id)} className="rounded-xl border border-[#D8D0BF] bg-white px-3.5 py-2 text-xs font-medium text-[#182420] hover:border-[#0C4B3B] hover:bg-[#FAF7F0] cursor-pointer">
                      {ac.name} · {as.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          <div className="mt-7 flex flex-col items-stretch gap-3 sm:flex-row sm:items-center">
            <button type="button" disabled={busy} onClick={() => submit(cat.id, sub.id)} className={`${primaryBtn} px-6`}>
              {busy ? "Saving..." : "Yes, continue"}
            </button>
            <button type="button" onClick={() => setManual(true)} className={secondaryBtn}>
              Change business type
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-5">
          <p className="text-sm text-[#4A5A53]">
            Select your main industry category and the subcategory that best describes <strong>{session.businessName}</strong>.
          </p>
          <div className="relative mt-4">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4A5A53]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search categories or business types (e.g. dental, bakery, plumbing)..."
              aria-label="Search business categories"
              className="w-full rounded-xl border border-[#D8D0BF] bg-[#FAF7F0]/60 py-2.5 pl-10 pr-4 text-sm text-[#182420] placeholder-[#6A7972] focus:border-[#0C4B3B] focus:bg-white focus:outline-none"
            />
          </div>
          <div className="mt-4 max-h-[420px] space-y-2.5 overflow-y-auto pr-1">
            {results.length === 0 ? (
              <div className="rounded-xl border border-[#D8D0BF] bg-[#FAF7F0] p-6 text-center text-sm text-[#4A5A53]">
                No matching categories found. Try another term or select <strong>Other Businesses</strong>.
              </div>
            ) : (
              results.map(({ category, subs }) => {
                const open = query.trim().length > 0 || expanded === category.id;
                const isSel = selCat === category.id;
                return (
                  <div key={category.id} className={`rounded-xl border transition-colors ${isSel ? "border-[#0C4B3B] bg-[#FAF7F0]/70" : "border-[#D8D0BF] bg-white"}`}>
                    <button
                      type="button"
                      aria-expanded={open}
                      onClick={() => {
                        if (expanded === category.id && selCat === category.id) return setExpanded(null);
                        setExpanded(category.id);
                        if (selCat !== category.id) {
                          setSelCat(category.id);
                          setSelSub(null);
                        }
                      }}
                      className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left cursor-pointer"
                    >
                      <div>
                        <div className="text-sm font-semibold text-[#182420]">{category.name}</div>
                        <div className="mt-0.5 text-xs text-[#4A5A53]">{category.description}</div>
                      </div>
                      {open ? <ChevronDown className="h-4 w-4 shrink-0 text-[#4A5A53]" /> : <ChevronRight className="h-4 w-4 shrink-0 text-[#4A5A53]" />}
                    </button>
                    {open && (
                      <div className="rounded-b-xl border-t border-[#D8D0BF]/60 bg-white/70 px-4 py-3">
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {subs.map((s) => {
                            const active = selCat === category.id && selSub === s.id;
                            return (
                              <button
                                key={s.id}
                                type="button"
                                onClick={() => {
                                  setSelCat(category.id);
                                  setSelSub(s.id);
                                }}
                                className={`flex items-center justify-between rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors cursor-pointer ${active ? "border-[#0C4B3B] bg-[#0C4B3B] text-white" : "border-[#D8D0BF] bg-white text-[#182420] hover:bg-[#FAF7F0]"}`}
                              >
                                <span>{s.name}</span>
                                {active && <Check className="h-3.5 w-3.5 shrink-0" />}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
          <div className="mt-6 flex flex-col justify-between gap-4 border-t border-[#D8D0BF] pt-5 sm:flex-row sm:items-center">
            <div className="text-xs text-[#4A5A53]">
              <span className="font-semibold text-[#182420]">Selected: </span>
              {pickedCat && pickedSub ? `${pickedCat.name} · ${pickedSub.name}` : pickedCat ? `${pickedCat.name} · Choose a subcategory` : "None selected yet"}
            </div>
            <div className="flex items-center gap-3">
              {reliable && (
                <button type="button" onClick={() => setManual(false)} className="rounded-xl border border-[#D8D0BF] bg-white px-4 py-2.5 text-xs font-semibold text-[#182420] hover:bg-[#FAF7F0] cursor-pointer">
                  Back to suggestion
                </button>
              )}
              <button type="button" disabled={!pickedCat || !pickedSub || busy} onClick={() => pickedCat && pickedSub && submit(pickedCat.id, pickedSub.id)} className={`${primaryBtn} px-6 py-2.5`}>
                {busy ? "Saving..." : "Continue"}
              </button>
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}
