"use client";

import { useState } from "react";
import { ArrowLeft, MapPin, Users } from "lucide-react";
import { ApiError } from "@/lib/api-client";
import { saveV2Team, type LocationsRange, type TeamSize, type V2Session } from "@/lib/onboarding-v2-api";
import { BackLink, Card, ErrorBox, SearchableCountry, inputCls, primaryBtn, secondaryBtn } from "./ui";

const TEAM: { value: TeamSize; label: string }[] = [
  { value: "just_me", label: "Just me" },
  { value: "2_5", label: "2–5" },
  { value: "6_15", label: "6–15" },
  { value: "16_39", label: "16–39" },
  { value: "40_plus", label: "40+" },
];
const LOCS: { value: LocationsRange; label: string }[] = [
  { value: "1", label: "1" },
  { value: "2_3", label: "2–3" },
  { value: "4_9", label: "4–9" },
  { value: "10_plus", label: "10+" },
];

const chip = (active: boolean) =>
  `rounded-xl border py-3 px-3 text-sm font-semibold tabular-nums transition-colors cursor-pointer ${active ? "border-[#0C4B3B] bg-[#0C4B3B] text-white" : "border-[#D8D0BF] bg-[#FAF7F0]/50 text-[#182420] hover:border-[#0C4B3B] hover:bg-white"}`;

export function TeamScreen({ session, onBack, onDone }: { session: V2Session; onBack: () => void; onDone: (s: V2Session) => void }) {
  const [team, setTeam] = useState<TeamSize>(session.teamSize);
  const [locs, setLocs] = useState<LocationsRange>(session.locationsRange);
  const [country, setCountry] = useState(session.businessCountry);
  const [city, setCity] = useState(session.cityAddress);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await saveV2Team({ teamSize: team, locationsRange: locs, businessCountry: country, cityAddress: city });
      onDone(res.session);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to save team & location preferences.");
      setSaving(false);
    }
  }

  return (
    <Card>
      <BackLink onClick={onBack} />
      <h1 className="text-2xl font-bold tracking-tight text-[#182420] sm:text-[28px]">Team size and locations</h1>
      <p className="mt-2 text-sm text-[#4A5A53]">Used to recommend the plan that fits your team.</p>
      <ErrorBox message={error} />
      <form onSubmit={submit} className="mt-7 space-y-7">
        <div>
          <div className="mb-1 flex items-center gap-2 text-sm font-semibold text-[#182420]">
            <Users className="h-4 w-4 text-[#0C4B3B]" />
            <span>People who will use Noxtill</span>
          </div>
          <p className="mb-3 text-xs text-[#4A5A53]">Include yourself along with team members who will log in.</p>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
            {TEAM.map((o) => (
              <button key={o.value} type="button" onClick={() => setTeam(o.value)} className={chip(team === o.value)}>
                {o.label}
              </button>
            ))}
          </div>
        </div>
        <div>
          <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-[#182420]">
            <MapPin className="h-4 w-4 text-[#0C4B3B]" />
            <span>Business locations</span>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {LOCS.map((o) => (
              <button key={o.value} type="button" onClick={() => setLocs(o.value)} className={chip(locs === o.value)}>
                {o.label}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-1 gap-5 border-t border-[#D8D0BF]/60 pt-2 sm:grid-cols-2">
          <SearchableCountry label="Business Country" value={country} onChange={setCountry} emptyLabel="Skip / Not specified" />
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label htmlFor="team-city" className="text-sm font-semibold text-[#182420]">
                City or Business Address
              </label>
              <span className="text-xs text-[#4A5A53]">Optional</span>
            </div>
            <input id="team-city" value={city} onChange={(e) => setCity(e.target.value)} placeholder="e.g. Phoenix, AZ" className={inputCls} />
          </div>
        </div>
        <div className="flex items-center justify-between gap-3 pt-2">
          <button type="button" onClick={onBack} className={secondaryBtn}>
            <ArrowLeft className="h-4 w-4" />
            Back
          </button>
          <button type="submit" disabled={saving} className={primaryBtn}>
            {saving ? "Preparing workspace..." : "Continue"}
          </button>
        </div>
      </form>
    </Card>
  );
}
