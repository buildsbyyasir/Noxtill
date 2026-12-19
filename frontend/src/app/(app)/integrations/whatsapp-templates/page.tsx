"use client";

import { useCallback, useEffect, useState } from "react";
import { apiFetch, ApiError } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Template = { id: string; name: string; status: string; category: string; language: string };

const LANGUAGES = [
  { value: "en_US", label: "English (US)" },
  { value: "en_GB", label: "English (UK)" },
  { value: "en", label: "English" },
  { value: "ur", label: "Urdu" },
  { value: "ar", label: "Arabic" },
  { value: "hi", label: "Hindi" },
];

/** Lists and creates WhatsApp message templates on the connected WhatsApp Business Account. */
export default function WhatsAppTemplatesPage() {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [category, setCategory] = useState("UTILITY");
  const [language, setLanguage] = useState("en_US");
  const [bodyText, setBodyText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await apiFetch<{ data: Template[] }>("/integrations/whatsapp/templates");
      setTemplates(res.data ?? []);
    } catch (err) {
      setLoadError(err instanceof ApiError ? err.message : "Could not load templates.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads the templates once on mount; the state updates come from the fetch result
    void load();
  }, [load]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setCreated(null);
    try {
      const res = await apiFetch<{ id: string | null; status: string | null }>("/integrations/whatsapp/templates", {
        method: "POST",
        body: JSON.stringify({ name: name.trim(), category, language, bodyText: bodyText.trim() }),
      });
      setCreated(`Template "${name.trim()}" sent to Meta. Status: ${res.status ?? "PENDING"}.`);
      setName("");
      setBodyText("");
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Meta did not accept this template. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-8 p-6">
      <div className="space-y-1">
        <h1 className="text-xl font-semibold">WhatsApp message templates</h1>
        <p className="text-sm text-muted-foreground">
          Templates let you message customers after the 24-hour window. Meta reviews each new template before it can
          be sent.
        </p>
      </div>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-medium">Your templates</h2>
          <Button type="button" variant="outline" onClick={() => void load()} disabled={loading}>
            {loading ? "Loading..." : "Refresh"}
          </Button>
        </div>
        {loadError && <p className="text-sm text-red-600">{loadError}</p>}
        {!loading && !loadError && templates.length === 0 && (
          <p className="text-sm text-muted-foreground">No templates yet.</p>
        )}
        {templates.length > 0 && (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-muted-foreground">
                <th className="py-1">Name</th>
                <th className="py-1">Category</th>
                <th className="py-1">Language</th>
                <th className="py-1">Status</th>
              </tr>
            </thead>
            <tbody>
              {templates.map((t) => (
                <tr key={t.id} className="border-t">
                  <td className="py-1">{t.name}</td>
                  <td className="py-1">{t.category}</td>
                  <td className="py-1">{t.language}</td>
                  <td className="py-1">{t.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <form onSubmit={submit} className="space-y-4" autoComplete="off">
        <h2 className="font-medium">Create a template</h2>
        <label className="block space-y-1 text-sm">
          <span>Name (lowercase letters, numbers and _ only)</span>
          <Input
            value={name}
            onChange={(e) => setName(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "_"))}
            placeholder="order_update"
            maxLength={512}
            required
          />
        </label>
        <label className="block space-y-1 text-sm">
          <span>Category</span>
          <select
            className="w-full rounded-md border bg-background px-3 py-2"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="UTILITY">Utility (updates about an order or booking)</option>
            <option value="MARKETING">Marketing (offers and news)</option>
          </select>
        </label>
        <label className="block space-y-1 text-sm">
          <span>Language</span>
          <select
            className="w-full rounded-md border bg-background px-3 py-2"
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
          >
            {LANGUAGES.map((l) => (
              <option key={l.value} value={l.value}>
                {l.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block space-y-1 text-sm">
          <span>Message text</span>
          <textarea
            className="min-h-28 w-full rounded-md border bg-background px-3 py-2"
            value={bodyText}
            onChange={(e) => setBodyText(e.target.value)}
            maxLength={1024}
            required
          />
          <span className="text-xs text-muted-foreground">Plain text only. Variables like {"{{1}}"} are not supported yet.</span>
        </label>
        {error && <p className="text-sm text-red-600">{error}</p>}
        {created && <p className="text-sm text-green-700">{created}</p>}
        <Button type="submit" disabled={busy || bodyText.includes("{{")}>
          {busy ? "Sending to Meta..." : "Create template"}
        </Button>
      </form>
    </div>
  );
}
