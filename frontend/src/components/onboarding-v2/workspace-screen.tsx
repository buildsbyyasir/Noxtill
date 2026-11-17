"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, ArrowLeft, Compass, Info, Search, ShieldCheck, X } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { ApiError } from "@/lib/api-client";
import { V2_KEYS, fetchV2Preview, saveV2Selection, startV2Provisioning, type V2Module, type V2Preview, type V2Session } from "@/lib/onboarding-v2-api";
import { Card, ErrorBox, primaryBtn, secondaryBtn } from "./ui";

type Pending = { action: "enable" | "disable"; target: V2Module; related: V2Module[] };

function Toggle({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={onClick} className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${on ? "bg-[#0C4B3B]" : "bg-[#D8D0BF]"}`}>
      <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${on ? "translate-x-6" : "translate-x-1"}`} />
    </button>
  );
}

export function WorkspaceScreen({ session, onBack, onStarted }: { session: V2Session; onBack: () => void; onStarted: (s: V2Session) => void }) {
  const { data: preview, error: loadError } = useQuery({ queryKey: [...V2_KEYS.preview, session.confirmedSubcategoryId], queryFn: fetchV2Preview, gcTime: 0 });
  if (loadError) return <Card>Unable to load your workspace configuration. Please refresh.</Card>;
  if (!preview) return <Card>Loading your personalized workspace configuration...</Card>;
  return <WorkspaceInner preview={preview} onBack={onBack} onStarted={onStarted} />;
}

function WorkspaceInner({ preview, onBack, onStarted }: { preview: V2Preview; onBack: () => void; onStarted: (s: V2Session) => void }) {
  const [selected, setSelected] = useState<string[]>(preview.selectedModuleIds);
  const [explore, setExplore] = useState(false);
  const [plans, setPlans] = useState(false);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("All");
  const [pending, setPending] = useState<Pending | null>(null);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const byId = useMemo(() => new Map(preview.allModules.map((m) => [m.id, m])), [preview]);

  // Transitive requirements not yet enabled / enabled modules that rely on `id`.
  const missingFor = (id: string, current: string[]) => {
    const have = new Set(current);
    const out: V2Module[] = [];
    const seen = new Set<string>();
    const visit = (mid: string) => {
      for (const dep of byId.get(mid)?.requires ?? []) {
        if (seen.has(dep)) continue;
        seen.add(dep);
        visit(dep);
        const m = byId.get(dep);
        if (m && !have.has(dep)) out.push(m);
      }
    };
    visit(id);
    return out;
  };
  const dependentsOf = (id: string, current: string[]) => preview.allModules.filter((m) => current.includes(m.id) && m.id !== id && m.requires.includes(id));

  async function persist(ids: string[]) {
    setSelected(ids);
    try {
      const res = await saveV2Selection(ids);
      setSelected(res.selectedModuleIds);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to update selection.");
    }
  }

  function toggle(m: V2Module) {
    if (!selected.includes(m.id)) {
      const missing = missingFor(m.id, selected);
      if (missing.length) return setPending({ action: "enable", target: m, related: missing });
      return void persist([...selected, m.id]);
    }
    const deps = dependentsOf(m.id, selected);
    if (deps.length) return setPending({ action: "disable", target: m, related: deps });
    void persist(selected.filter((id) => id !== m.id));
  }

  function confirmPending() {
    if (!pending) return;
    const ids = pending.related.map((r) => r.id);
    const next = pending.action === "enable" ? Array.from(new Set([...selected, pending.target.id, ...ids])) : selected.filter((id) => id !== pending.target.id && !ids.includes(id));
    setPending(null);
    void persist(next);
  }

  async function start() {
    setStarting(true);
    setError(null);
    try {
      await saveV2Selection(selected);
      const res = await startV2Provisioning();
      onStarted(res.session);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not start workspace creation.");
      setStarting(false);
    }
  }

  const groupA = selected.map((id) => byId.get(id)).filter((m): m is V2Module => Boolean(m));
  const groupB = preview.suggestedModules.filter((s) => !selected.includes(s.moduleId)).map((s) => ({ mod: byId.get(s.moduleId), reason: s.reason })).filter((x): x is { mod: V2Module; reason: string } => Boolean(x.mod));
  const plan = preview.plans.find((p) => p.key === preview.recommendedPlanKey) ?? preview.plans[0];
  const cats = ["All", ...Array.from(new Set(preview.allModules.map((m) => m.category)))];
  const filtered = preview.allModules.filter((m) => {
    if (cat !== "All" && m.category !== cat) return false;
    const s = q.trim().toLowerCase();
    return !s || m.name.toLowerCase().includes(s) || m.description.toLowerCase().includes(s) || m.category.toLowerCase().includes(s);
  });

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-[#D8D0BF] bg-white p-6 shadow-xs sm:p-8">
        <button type="button" onClick={onBack} className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#4A5A53] hover:text-[#182420] cursor-pointer">
          <ArrowLeft className="h-3.5 w-3.5" />
          Back
        </button>
        <h1 className="text-2xl font-bold tracking-tight text-[#182420] sm:text-[28px]">{preview.businessName} — Your Business Workspace</h1>
        <p className="mt-1.5 text-sm text-[#4A5A53]">
          Set up for a <strong className="text-[#182420]">{preview.subcategoryName}</strong> · {preview.terminology.customers} · {preview.terminology.bookings} · {preview.terminology.products}
        </p>
        <ErrorBox message={error} />

        <section className="mt-7">
          <div className="flex items-center justify-between gap-2 border-b border-[#D8D0BF] pb-2">
            <div>
              <h2 className="text-sm font-bold text-[#182420]">On and ready</h2>
              <p className="text-xs text-[#4A5A53]">Recommended modules enabled for your day-one workflow.</p>
            </div>
            <span className="font-mono text-xs font-semibold tabular-nums text-[#0C4B3B]">{groupA.length} active</span>
          </div>
          <div className="divide-y divide-[#D8D0BF]/60">
            {groupA.map((m) => (
              <div key={m.id} className="flex items-start justify-between gap-4 py-3.5">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-[#182420]">
                    <span>{m.name}</span>
                    <span className="text-xs font-normal text-[#4A5A53]">· Enabled{m.requiresConnection ? " · Not connected (setup later)" : ""}</span>
                  </div>
                  <p className="mt-0.5 text-xs text-[#4A5A53]">{m.description}</p>
                </div>
                <Toggle on label={`Disable ${m.name}`} onClick={() => toggle(m)} />
              </div>
            ))}
          </div>
        </section>

        {groupB.length > 0 && (
          <section className="mt-8">
            <div className="border-b border-[#D8D0BF] pb-2">
              <h2 className="text-sm font-bold text-[#182420]">Recommended — off for now</h2>
              <p className="text-xs text-[#4A5A53]">Relevant additions you can enable whenever you are ready.</p>
            </div>
            <div className="divide-y divide-[#D8D0BF]/60">
              {groupB.map(({ mod, reason }) => (
                <div key={mod.id} className="flex items-start justify-between gap-4 py-3.5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-[#182420]">
                      <span>{mod.name}</span>
                      <span className="text-xs font-normal text-[#4A5A53]">· Disabled{mod.requiresConnection ? " · Setup required" : ""}</span>
                    </div>
                    <p className="mt-0.5 text-xs text-[#4A5A53]">{reason}</p>
                  </div>
                  <Toggle on={false} label={`Enable ${mod.name}`} onClick={() => toggle(mod)} />
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="mt-7 flex flex-col justify-between gap-3 border-t border-[#D8D0BF] pt-5 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-sm font-bold text-[#182420]">Explore all modules</h2>
            <p className="text-xs text-[#4A5A53]">Browse all {preview.allModules.length} Noxtill business modules.</p>
          </div>
          <button type="button" onClick={() => setExplore(true)} className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-[#D8D0BF] bg-[#FAF7F0] px-4 py-2.5 text-xs font-semibold text-[#182420] hover:border-[#0C4B3B] hover:bg-white cursor-pointer">
            <Compass className="h-4 w-4 text-[#0C4B3B]" />
            Explore all modules
          </button>
        </section>
        <p className="mt-5 flex items-center gap-2 text-xs text-[#4A5A53]">
          <Info className="h-3.5 w-3.5 shrink-0 text-[#0C4B3B]" />
          <span>This is a starting point, not a limit. You can change your modules anytime in Settings.</span>
        </p>
      </div>

      <div className="rounded-2xl border border-[#D8D0BF] bg-white p-6 shadow-xs sm:p-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="text-xs font-semibold text-[#0C4B3B]">Recommended plan for your team</div>
            <h2 className="mt-0.5 text-xl font-bold text-[#182420]">
              {plan.name} — <span className="tabular-nums">${plan.price}/mo</span>
            </h2>
            <p className="mt-0.5 text-xs text-[#4A5A53]">Includes {plan.userLimit} team seats.</p>
          </div>
          <button type="button" onClick={() => setPlans(true)} className="whitespace-nowrap text-xs font-semibold text-[#0C4B3B] hover:underline cursor-pointer">
            See all plans
          </button>
        </div>
        <ul className="mt-4 space-y-1.5 text-xs text-[#4A5A53]">
          {preview.recommendedReasons.map((r) => (
            <li key={r}>• {r}</li>
          ))}
        </ul>
        <div className="mt-4 flex items-start gap-2 rounded-xl border border-[#D8D0BF] bg-[#FAF7F0] p-3 text-xs text-[#4A5A53]">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#0C4B3B]" />
          <span>
            You start with a <strong>14-day free trial</strong> and no card is charged today. Pick a plan any time in Billing.
          </span>
        </div>
        <div className="mt-6 flex flex-col justify-between gap-3 border-t border-[#D8D0BF]/60 pt-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <button type="button" onClick={onBack} className={secondaryBtn}>
              <ArrowLeft className="h-4 w-4" />
              Back
            </button>
            <span className="text-xs text-[#4A5A53]">Dashboard and Settings are always included.</span>
          </div>
          <button type="button" disabled={starting || selected.length === 0} onClick={start} className={primaryBtn}>
            {starting ? "Creating workspace..." : "Start using Noxtill"}
          </button>
        </div>
      </div>

      {explore && (
        <div role="dialog" aria-modal="true" aria-labelledby="explore-title" className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#D8D0BF] bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#D8D0BF] px-6 py-4">
              <div>
                <h2 id="explore-title" className="text-lg font-bold text-[#182420]">
                  Explore all Noxtill modules
                </h2>
                <p className="text-xs text-[#4A5A53]">Search, review dependencies, and customize your workspace.</p>
              </div>
              <button type="button" aria-label="Close modules explorer" onClick={() => setExplore(false)} className="p-1 text-[#4A5A53] hover:text-[#182420] cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-3 border-b border-[#D8D0BF]/70 bg-[#FAF7F0] px-6 py-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4A5A53]" />
                <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search modules..." aria-label="Search modules" className="w-full rounded-xl border border-[#D8D0BF] bg-white py-2 pl-9 pr-4 text-sm text-[#182420] focus:border-[#0C4B3B] focus:outline-none" />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {cats.map((c) => (
                  <button key={c} type="button" onClick={() => setCat(c)} className={`rounded-lg px-2.5 py-1 text-xs font-medium cursor-pointer ${cat === c ? "bg-[#0C4B3B] text-white" : "border border-[#D8D0BF] bg-white text-[#4A5A53] hover:text-[#182420]"}`}>
                    {c}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex-1 divide-y divide-[#D8D0BF]/60 overflow-y-auto px-6 py-4">
              {filtered.map((m) => {
                const on = selected.includes(m.id);
                const deps = m.requires.map((id) => byId.get(id)?.name).filter(Boolean);
                return (
                  <div key={m.id} className="flex items-start justify-between gap-4 py-3.5">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-[#182420]">
                        <span>{m.name}</span>
                        <span className="text-xs font-normal text-[#4A5A53]">
                          · {m.category}
                          {m.requiresConnection ? " · External setup" : ""}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-[#4A5A53]">{m.description}</p>
                      {deps.length > 0 && <p className="mt-1 text-[11px] text-[#4A5A53]">Requires: {deps.join(", ")}</p>}
                    </div>
                    <button type="button" onClick={() => toggle(m)} className={`shrink-0 rounded-xl px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${on ? "border border-[#0C4B3B]/30 bg-[#E3F2EA] text-[#0C4B3B]" : "bg-[#0C4B3B] text-white hover:bg-[#093A2E]"}`}>
                      {on ? "Enabled" : "Enable"}
                    </button>
                  </div>
                );
              })}
              <div className="mt-3 pt-5">
                <h3 className="mb-2 text-xs font-bold text-[#4A5A53]">Included in every workspace (always active)</h3>
                <div className="grid grid-cols-1 gap-2 text-xs text-[#4A5A53] sm:grid-cols-2">
                  {preview.systemModules.map((s) => (
                    <div key={s.id} className="rounded-lg border border-[#D8D0BF]/60 bg-[#FAF7F0] p-2.5">
                      <div className="font-semibold text-[#182420]">{s.name}</div>
                      <div className="mt-0.5 text-[11px]">{s.description}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {plans && (
        <div role="dialog" aria-modal="true" aria-labelledby="plans-title" className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[88vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-[#D8D0BF] bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#D8D0BF] pb-4">
              <h2 id="plans-title" className="text-lg font-bold text-[#182420]">
                Noxtill plans
              </h2>
              <button type="button" aria-label="Close plans dialog" onClick={() => setPlans(false)} className="text-[#4A5A53] hover:text-[#182420] cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-4">
              {preview.plans.map((p) => (
                <div key={p.key} className={`rounded-xl border p-4 ${p.key === preview.recommendedPlanKey ? "border-[#0C4B3B] bg-[#FAF7F0]" : "border-[#D8D0BF] bg-white"}`}>
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-bold text-[#182420]">{p.name}</h3>
                    {p.key === preview.recommendedPlanKey && <span className="text-[11px] font-semibold text-[#0C4B3B]">Recommended</span>}
                  </div>
                  <div className="mt-2 text-2xl font-bold tabular-nums text-[#182420]">
                    ${p.price}
                    <span className="text-xs font-normal text-[#4A5A53]">/mo</span>
                  </div>
                  <p className="mt-2 text-xs text-[#4A5A53]">{p.userLimit} team seats</p>
                </div>
              ))}
            </div>
            <p className="mt-4 text-xs text-[#4A5A53]">Month-to-month prices. Annual pricing and full feature lists are on the pricing page.</p>
          </div>
        </div>
      )}

      {pending && (
        <div role="dialog" aria-modal="true" aria-labelledby="dep-title" className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#D8D0BF] bg-white p-6 shadow-xl">
            <h3 id="dep-title" className="flex items-center gap-2 text-base font-bold text-[#182420]">
              <AlertTriangle className="h-4 w-4 text-[#B67A14]" />
              {pending.action === "enable" ? `Enable ${pending.target.name}?` : `Disable ${pending.target.name}?`}
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-[#4A5A53]">
              {pending.action === "enable"
                ? `${pending.target.name} requires the following module(s) to function properly:`
                : `The following active module(s) depend on ${pending.target.name} and will also be disabled (no historical data will be deleted):`}
            </p>
            <ul className="mt-3 space-y-1.5 text-xs font-semibold text-[#182420]">
              {pending.related.map((m) => (
                <li key={m.id}>• {m.name}</li>
              ))}
            </ul>
            <div className="mt-5 flex justify-end gap-2.5">
              <button type="button" onClick={() => setPending(null)} className="rounded-xl border border-[#D8D0BF] px-4 py-2 text-xs font-semibold text-[#182420] cursor-pointer">
                Cancel
              </button>
              <button type="button" onClick={confirmPending} className="rounded-xl bg-[#0C4B3B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#093A2E] cursor-pointer">
                {pending.action === "enable" ? "Enable with dependencies" : "Disable modules"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
