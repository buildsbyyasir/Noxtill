"use client";

import { useEffect, useRef, useState } from "react";
import { Globe } from "lucide-react";
import { ApiError } from "@/lib/api-client";
import { fetchDetectedCountry, saveV2Details, startV2Analysis, type V2Session } from "@/lib/onboarding-v2-api";
import { ONBOARDING_COUNTRIES } from "@/components/onboarding-flow/countries";
import { Card, ErrorBox, SearchableCountry, inputCls, primaryBtn } from "./ui";

/** Splits a stored +E.164 number into the matching dial code and national digits. */
function splitPhone(e164: string, country: string) {
  const raw = e164.trim();
  if (raw.startsWith("+")) {
    const hit = [...ONBOARDING_COUNTRIES].sort((a, b) => b.dial.length - a.dial.length).find((c) => raw.startsWith(c.dial));
    if (hit) return { iso: country || hit.iso, rest: raw.slice(hit.dial.length) };
  }
  return { iso: country || "US", rest: raw };
}

export function DetailsScreen({ session, onStarted }: { session: V2Session; onStarted: (s: V2Session) => void }) {
  const init = splitPhone(session.businessPhoneE164, session.businessCountry);
  const [name, setName] = useState(session.businessName);
  const [desc, setDesc] = useState(session.businessDescription);
  const [website, setWebsite] = useState(session.businessWebsite);
  const [country, setCountry] = useState(session.businessCountry);
  const [dialIso, setDialIso] = useState(init.iso);
  const [phone, setPhone] = useState(init.rest);
  // SMS opt-in is never pre-ticked; it only counts for the number shown beside it. The label below
  // must match SMS_CONSENT_TEXT in backend/src/common/telephony/sms-consent.ts word for word.
  const [smsConsent, setSmsConsent] = useState(session.smsConsent === true);
  // An older API (deployed separately) rejects unknown fields, so the opt-in is only shown and sent
  // once the API reports its wording.
  const consentSupported = typeof session.smsConsentText === "string";
  const [detected, setDetected] = useState<string | null>(null);
  // What the owner has edited by hand — detection must never overwrite it.
  const touched = useRef({ country: false, phone: false });
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState<string | null>(null);

  const dialCode = ONBOARDING_COUNTRIES.find((c) => c.iso === dialIso)?.dial ?? "+1";
  const payload = { businessName: name, businessDescription: desc, businessWebsite: website, businessCountry: country, dialCode, phoneRaw: phone, ...(consentSupported ? { smsConsent: smsConsent && phone.trim() !== "" } : {}) };

  // First visit only: prefill the country (and the phone's calling code) from where the request came
  // from. It never overrides a country the owner already saved or picked while this was loading.
  useEffect(() => {
    if (session.businessCountry) return;
    let live = true;
    fetchDetectedCountry()
      .then(({ country: iso }) => {
        if (!live || !iso || touched.current.country) return;
        setCountry(iso);
        setDetected(iso);
        if (!touched.current.phone && !session.businessPhoneE164) setDialIso(iso);
      })
      .catch(() => undefined); // detection is a convenience — the form works without it
    return () => {
      live = false;
    };
  }, [session.businessCountry, session.businessPhoneE164]);

  // Debounced autosave once the two required fields are valid (resume on any device).
  useEffect(() => {
    if (!name.trim() || desc.trim().length < 5) return;
    const t = window.setTimeout(async () => {
      try {
        setNotice("saving");
        await saveV2Details(payload);
        setNotice("saved");
      } catch {
        setNotice("idle");
      }
    }, 800);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, desc, website, country, dialCode, phone, smsConsent]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!name.trim()) return setError("Please enter your business name.");
    if (desc.trim().length < 5) return setError("Please describe what your business does and what products or services you offer.");
    setSaving(true);
    try {
      await saveV2Details(payload);
      const res = await startV2Analysis();
      onStarted(res.session);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save business details.");
      setSaving(false);
    }
  }

  return (
    <Card>
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#182420] sm:text-[28px]">Tell us about your business</h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#4A5A53]">Share a little about your business. Noxtill will personalize your workspace around the way you work.</p>
        </div>
        {notice !== "idle" && <span className="shrink-0 pt-1 text-xs text-[#4A5A53]">{notice === "saving" ? "Saving..." : "Saved"}</span>}
      </div>
      <ErrorBox message={error} />
      <form onSubmit={submit} className="mt-7 space-y-5">
        <div>
          <label htmlFor="biz-name" className="mb-1.5 block text-sm font-semibold text-[#182420]">
            Business Name <span className="text-[#B94A3D]">*</span>
          </label>
          <input id="biz-name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Lopez Dental Care" className={inputCls} />
        </div>
        <div>
          <label htmlFor="biz-desc" className="mb-1.5 block text-sm font-semibold text-[#182420]">
            What does your business do and what products or services do you offer? <span className="text-[#B94A3D]">*</span>
          </label>
          <textarea
            id="biz-desc"
            required
            rows={4}
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
            placeholder="e.g. We operate a dental clinic offering general dentistry, teeth cleaning, cosmetic dental treatments and patient appointments."
            className={inputCls}
          />
        </div>
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label htmlFor="biz-website" className="text-sm font-semibold text-[#182420]">
              Business Website
            </label>
            <span className="text-xs text-[#4A5A53]">Optional</span>
          </div>
          <div className="relative">
            <Globe className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4A5A53]" />
            <input id="biz-website" value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="https://yourbusiness.com" className={`${inputCls} pl-10`} />
          </div>
        </div>
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div>
            <SearchableCountry
              label="Business Country"
              value={country}
              emptyLabel="Select country (optional)"
              onChange={(iso) => {
                touched.current.country = true;
                setDetected(null);
                setCountry(iso);
                if (iso && !touched.current.phone) setDialIso(iso);
              }}
            />
            {detected && detected === country && <p className="mt-1.5 text-xs text-[#4A5A53]">Detected from your connection — change it if it is wrong.</p>}
          </div>
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label htmlFor="biz-phone" className="text-sm font-semibold text-[#182420]">
                Business Phone Number
              </label>
              <span className="text-xs text-[#4A5A53]">Optional</span>
            </div>
            <div className="flex gap-2">
              <SearchableCountry label="Country calling code" mode="dial" value={dialIso} onChange={(iso) => {
                  touched.current.phone = true;
                  if (iso) setDialIso(iso);
                }} emptyLabel="+1" />
              <input id="biz-phone" type="tel" value={phone} onChange={(e) => {
                  touched.current.phone = true;
                  setPhone(e.target.value);
                }} placeholder="Phone number (skip)" className={inputCls} />
            </div>
          </div>
        </div>
        {consentSupported && phone.trim() !== "" && (
          <label className="flex items-start gap-2.5 text-xs leading-relaxed text-[#4A5A53]">
            <input
              type="checkbox"
              checked={smsConsent}
              onChange={(e) => setSmsConsent(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-[#0C4B3B]"
            />
            <span>
              Text me account alerts and sign-in codes from Noxtill at this number. Message frequency varies. Msg &amp; data rates may apply. Reply HELP for help, STOP to opt out. Consent is not a condition of using Noxtill. See our{" "}
              <a href="/legal/terms" target="_blank" rel="noreferrer" className="underline">Terms</a> and{" "}
              <a href="/legal/privacy" target="_blank" rel="noreferrer" className="underline">Privacy Policy</a>.
            </span>
          </label>
        )}
        <div className="flex items-center justify-end pt-3">
          <button type="submit" disabled={saving} className={primaryBtn}>
            {saving ? "Analyzing business..." : "Continue"}
          </button>
        </div>
      </form>
    </Card>
  );
}
