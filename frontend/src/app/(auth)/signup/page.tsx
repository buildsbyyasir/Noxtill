"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ApiError } from "@/lib/api-client";
import { signup } from "@/lib/auth-api";
import {
  AuthCard,
  AuthHeader,
  C,
  FieldLabel,
  FormError,
  FormHeading,
  MailIcon,
  PasswordField,
  PrimaryButton,
  StrengthMeter,
  TextField,
} from "@/components/auth-flow/auth-ui";
import { SocialButtons } from "@/components/auth-flow/social-buttons";
import { Turnstile, turnstileEnabled } from "@/components/auth-flow/turnstile";
import { establishSession } from "@/components/auth-flow/session";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Signup — work email + password only; everything about the business is collected in Step 2. */
export default function SignupPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const normalized = email.trim().toLowerCase();
    if (!EMAIL_RE.test(normalized)) return setError("Enter a valid work email.");
    const length = [...password.normalize("NFKC")].length;
    if (length < 12) return setError("Use at least 12 characters — a few words make a strong, memorable passphrase.");
    if (length > 128) return setError("Use at most 128 characters.");
    if (turnstileEnabled && !turnstileToken) return setError("Complete the security check before continuing.");
    setSubmitting(true);
    try {
      const result = await signup({ email: normalized, password, turnstileToken: turnstileToken ?? undefined });
      router.push(await establishSession(result));
    } catch (err) {
      setSubmitting(false);
      setTurnstileToken(null);
      setTurnstileResetKey((key) => key + 1);
      if (err instanceof ApiError && err.code === "ACCOUNT_EXISTS") {
        setError("This email already has an account — log in instead.");
      } else {
        setError(err instanceof ApiError ? (err.fields ? Object.values(err.fields)[0]?.[0] ?? err.message : err.message) : "Something went wrong — please try again.");
      }
    }
  }

  return (
    <>
      <AuthCard>
        <AuthHeader active="signup" />
        <FormHeading title="Create your account" subtitle="Start setting up your business workspace" />
        <form onSubmit={onSubmit} noValidate>
          <FieldLabel htmlFor="email">Work email</FieldLabel>
          <TextField
            id="email"
            type="email"
            autoComplete="email"
            placeholder="Enter your email"
            icon={<MailIcon />}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            style={{ marginBottom: 14 }}
          />
          <FieldLabel htmlFor="password">Password</FieldLabel>
          <PasswordField id="password" value={password} onChange={setPassword} placeholder="Create a password" marginBottom={10} autoComplete="new-password" describedBy="password-hint" />
          {/* UX-16: states only the confirmed rule — PasswordService enforces 12–128 chars,
              no composition rules (backend/src/auth/security/password.service.ts). */}
          <p id="password-hint" style={{ fontSize: 12, color: C.secondary, margin: "0 0 10px", lineHeight: 1.5 }}>
            At least 12 characters — a few words make a strong, memorable passphrase.
          </p>
          <StrengthMeter password={password} marginBottom={14} />
          <Turnstile action="signup" onToken={setTurnstileToken} resetKey={turnstileResetKey} />
          <FormError message={error} />
          <PrimaryButton type="submit" disabled={submitting || (turnstileEnabled && !turnstileToken)}>
            {submitting ? "Creating account…" : "Create Account"}
          </PrimaryButton>
        </form>
        <SocialButtons />
        <p style={{ textAlign: "center", fontSize: 12, color: C.secondary, margin: "14px 0 8px" }}>
          Already have an account?{" "}
          <Link href="/login" style={{ fontWeight: 700 }}>
            Sign In now
          </Link>
        </p>
        <p style={{ textAlign: "center", fontSize: 11, color: C.muted, margin: 0, lineHeight: 1.6 }}>
          By creating an account you agree to our <Link href="/legal/terms">Terms of Service</Link> and <Link href="/legal/privacy">Privacy Policy</Link>.
        </p>
      </AuthCard>
      <p style={{ fontSize: 12, color: "rgba(255,255,255,.78)", display: "flex", gap: 14, alignItems: "center", margin: 0, flexWrap: "wrap", justifyContent: "center" }}>
        <span>©2026 Noxtill LLC. All Rights Reserved.</span>
        <span>|</span>
        <Link href="/legal/privacy" style={{ color: "inherit" }}>Privacy Policy</Link>
        <span>|</span>
        <Link href="/privacy/choices" style={{ color: "inherit" }}>Manage Cookies</Link>
      </p>
    </>
  );
}
