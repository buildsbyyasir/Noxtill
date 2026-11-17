"use client";

import { useState } from "react";
import { ArrowLeft, Check } from "lucide-react";
import { ApiError } from "@/lib/api-client";
import { saveV2Operations, type V2Session } from "@/lib/onboarding-v2-api";
import { BackLink, Card, ErrorBox, primaryBtn, secondaryBtn } from "./ui";

export function OperationsScreen({ session, onBack, onDone }: { session: V2Session; onBack: () => void; onDone: (s: V2Session) => void }) {
  const questions = session.operationsQuestions;
  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>(session.operationsAnswers ?? {});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const q = questions[idx];
  if (!q) return null;

  const back = () => (idx > 0 ? setIdx((i) => i - 1) : onBack());

  async function choose(value: string) {
    const next = { ...answers, [q.id]: value };
    setAnswers(next);
    if (idx < questions.length - 1) return setIdx((i) => i + 1);
    setSaving(true);
    setError(null);
    try {
      const res = await saveV2Operations(next);
      onDone(res.session);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to save your answers.");
      setSaving(false);
    }
  }

  return (
    <Card>
      <div className="mb-5 flex items-center justify-between gap-4">
        <button type="button" onClick={back} className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4A5A53] hover:text-[#182420] cursor-pointer">
          <ArrowLeft className="h-3.5 w-3.5" />
          Back
        </button>
        {questions.length > 1 && (
          <span className="text-xs tabular-nums text-[#4A5A53]">
            Question {idx + 1} of {questions.length}
          </span>
        )}
      </div>
      <p className="text-xs font-semibold text-[#0C4B3B]">{session.businessName}</p>
      <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-[#182420] sm:text-[26px]">{q.prompt}</h1>
      {q.helperText && <p className="mt-2 text-sm text-[#4A5A53]">{q.helperText}</p>}
      <ErrorBox message={error} />
      <div className="mt-6 space-y-3">
        {q.options.map((o) => {
          const selected = answers[q.id] === o.value;
          return (
            <button
              key={o.value}
              type="button"
              disabled={saving}
              onClick={() => choose(o.value)}
              className={`flex w-full items-center justify-between rounded-xl border px-5 py-4 text-left text-sm font-medium transition-colors cursor-pointer ${selected ? "border-[#0C4B3B] bg-[#E5F3EC] text-[#182420]" : "border-[#D8D0BF] bg-[#FAF7F0]/50 text-[#182420] hover:border-[#0C4B3B] hover:bg-white"}`}
            >
              <span>{o.label}</span>
              {selected && <Check className="h-4 w-4 text-[#0C4B3B]" />}
            </button>
          );
        })}
      </div>
      <div className="mt-6 flex items-center justify-between gap-3">
        <button type="button" onClick={back} className={secondaryBtn}>
          <ArrowLeft className="h-4 w-4" />
          Back
        </button>
        {answers[q.id] && (
          <button type="button" disabled={saving} onClick={() => choose(answers[q.id])} className={`${primaryBtn} px-6 py-2.5`}>
            {saving ? "Saving..." : "Continue"}
          </button>
        )}
      </div>
    </Card>
  );
}

export { BackLink };
