"use client";

import { useState } from "react";
import { apiFetch, ApiError } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Result = { displayPhoneNumber: string | null; verifiedName: string | null };

/** Connects a WhatsApp Cloud API number with a Meta system-user token the owner pastes here. */
export default function WhatsAppDirectConnectPage() {
  const [wabaId, setWabaId] = useState("");
  const [phoneNumberId, setPhoneNumberId] = useState("");
  const [accessToken, setAccessToken] = useState("");
  const [registrationPin, setRegistrationPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<Result | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<Result>("/integrations/whatsapp/direct-connect", {
        method: "POST",
        body: JSON.stringify({
          wabaId: wabaId.trim(),
          phoneNumberId: phoneNumberId.trim(),
          accessToken: accessToken.trim(),
          ...(registrationPin.trim() ? { registrationPin: registrationPin.trim() } : {}),
        }),
      });
      setAccessToken("");
      setRegistrationPin("");
      setDone(res);
    } catch (err) {
      setError(err instanceof ApiError ? `${err.message} (${err.code})` : "Connection failed. Try again.");
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="mx-auto max-w-lg space-y-3 p-6">
        <h1 className="text-xl font-semibold">WhatsApp connected</h1>
        <p className="text-sm">
          {done.verifiedName ?? "Your number"} {done.displayPhoneNumber ? `(${done.displayPhoneNumber})` : ""} is now
          connected to this workspace.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="mx-auto max-w-lg space-y-4 p-6" autoComplete="off">
      <h1 className="text-xl font-semibold">Connect WhatsApp with a system user token</h1>
      <p className="text-sm text-muted-foreground">
        Use this when the Meta popup keeps choosing the wrong WhatsApp account. The token is checked with Meta and
        stored encrypted. It is never shown again.
      </p>
      <label className="block space-y-1 text-sm">
        <span>WhatsApp Business Account ID</span>
        <Input value={wabaId} onChange={(e) => setWabaId(e.target.value)} inputMode="numeric" required />
      </label>
      <label className="block space-y-1 text-sm">
        <span>Phone number ID</span>
        <Input value={phoneNumberId} onChange={(e) => setPhoneNumberId(e.target.value)} inputMode="numeric" required />
      </label>
      <label className="block space-y-1 text-sm">
        <span>System user access token</span>
        <Input
          type="password"
          value={accessToken}
          onChange={(e) => setAccessToken(e.target.value)}
          autoComplete="off"
          required
        />
      </label>
      <label className="block space-y-1 text-sm">
        <span>Two-step PIN (only if Meta asks for it)</span>
        <Input
          type="password"
          value={registrationPin}
          onChange={(e) => setRegistrationPin(e.target.value)}
          inputMode="numeric"
          maxLength={6}
          autoComplete="off"
        />
      </label>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <Button type="submit" disabled={busy}>
        {busy ? "Connecting..." : "Connect WhatsApp"}
      </Button>
    </form>
  );
}
