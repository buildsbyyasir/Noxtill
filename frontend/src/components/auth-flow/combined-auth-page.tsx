"use client";

import { useEffect, useState, type FormEvent, type InputHTMLAttributes, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, Eye, EyeOff, Lock, Mail, Phone, User } from "lucide-react";
import { ApiError } from "@/lib/api-client";
import {
  fetchProviderStartUrl,
  login,
  signup,
  type SignInStep,
  type SocialProvider,
  type SignupPayload,
} from "@/lib/auth-api";
import { scorePassword, STRENGTH_LABEL } from "@/lib/password-strength";
import { looksLikePhone } from "@/components/auth/smart-identifier-field";
import { establishSession } from "@/components/auth-flow/session";
import { SignInSteps } from "@/components/auth-flow/sign-in-steps";
import { Turnstile } from "@/components/auth-flow/turnstile";
import { isPasskeyCancel, passkeysSupported, signInWithPasskey } from "@/lib/passkeys";
import { useAuthProviders } from "@/components/auth-flow/social-buttons";
import { PasskeyIcon } from "@/components/auth-flow/auth-ui";
import { toast } from "@/lib/toast";

type AuthMode = "login" | "signup";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PROVIDER_LABEL: Record<SocialProvider, string> = {
  google: "Google",
  microsoft: "Microsoft",
  facebook: "Facebook",
};

const SIGN_IN_ERRORS: Record<string, string> = {
  provider_cancelled: "Sign-in was cancelled.",
  cancelled: "Sign-in was cancelled.",
  provider_state: "Your sign-in expired — please try again.",
  invalid_state: "Your sign-in expired — please try again.",
  provider_exchange: "Sign-in couldn't be completed — please try again.",
  provider_error: "Sign-in couldn't be completed — please try again.",
  provider_unavailable: "That sign-in method isn't available right now — use your email instead.",
  account_exists: "We couldn't sign you in with that account. Log in, then connect it from Settings → Security.",
  sign_in_expired: "Your sign-in expired — please try again.",
  provider_email_unverified: "That provider's email address isn't verified. Verify it, or log in with your email.",
  rate_limited: "Too many sign-in attempts. Wait a few minutes and try again.",
};

function AuthField({
  icon,
  trailing,
  error,
  id,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & {
  icon: ReactNode;
  trailing?: ReactNode;
  error?: string | null;
}) {
  const errorId = id ? `${id}-error` : undefined;
  return (
    <div className="nx-legacy-auth-field" data-invalid={error ? "true" : undefined}>
      {icon}
      <input
        id={id}
        className="nx-legacy-auth-input"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        {...props}
      />
      {trailing ? <div className="nx-legacy-auth-trail">{trailing}</div> : null}
      {error ? <p id={errorId} className="nx-legacy-auth-error" role="alert">{error}</p> : null}
    </div>
  );
}

function PasswordToggle({ shown, onToggle }: { shown: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={shown ? "Hide password" : "Show password"}
      style={{ border: 0, background: "transparent", padding: 0, display: "flex", cursor: "pointer" }}
    >
      {shown ? <EyeOff aria-hidden strokeWidth={1.8} /> : <Eye aria-hidden strokeWidth={1.8} />}
    </button>
  );
}

function IdentifierIcon({ value }: { value: string }) {
  const phone = !value.trim().includes("@") && looksLikePhone(value);
  return phone ? (
    <Phone className="nx-legacy-auth-lead" aria-hidden strokeWidth={1.8} />
  ) : (
    <Mail className="nx-legacy-auth-lead" aria-hidden strokeWidth={1.8} />
  );
}

function PasswordStrength({ password }: { password: string }) {
  if (!password) return null;
  const score = scorePassword(password);
  const color = score <= 1 ? "#c0392b" : score === 2 ? "#d49a23" : score === 3 ? "#15985f" : "#0e5c45";
  return (
    <div className="nx-legacy-auth-strength" aria-live="polite">
      <div className="nx-legacy-auth-strength-bars">
        {[0, 1, 2, 3].map((index) => (
          <span key={index} style={{ background: index < score ? color : "#e3e7e4" }} />
        ))}
      </div>
      <span>{STRENGTH_LABEL[score]}</span>
    </div>
  );
}

function ProviderIcon({ provider }: { provider: SocialProvider }) {
  if (provider === "google") {
    return (
      <svg viewBox="0 0 48 48" aria-hidden>
        <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
        <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
        <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
        <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
      </svg>
    );
  }
  if (provider === "microsoft") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden>
        <path fill="#F25022" d="M1 1h10.5v10.5H1z" />
        <path fill="#7FBA00" d="M12.5 1H23v10.5H12.5z" />
        <path fill="#00A4EF" d="M1 12.5h10.5V23H1z" />
        <path fill="#FFB900" d="M12.5 12.5H23V23H12.5z" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" aria-hidden>
      <circle cx="12" cy="12" r="12" fill="#1877F2" />
      <path fill="#fff" d="M16.7 15.5 17.2 12h-3.3V9.8c0-1 .5-1.9 2-1.9h1.5v-3s-1.4-.2-2.7-.2c-2.7 0-4.5 1.6-4.5 4.6V12h-3v3.5h3V24a12 12 0 0 0 3.7 0v-8.5h2.8z" />
    </svg>
  );
}

export function CombinedAuthPage({
  initialMode,
  next,
  providerError,
  reset,
  socialStatus,
}: {
  initialMode: AuthMode;
  next?: string | null;
  providerError?: string;
  reset?: string;
  socialStatus?: string;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [identifier, setIdentifier] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState<string | null>(providerError ? SIGN_IN_ERRORS[providerError] ?? "Sign-in failed — please try again." : null);
  const [submitting, setSubmitting] = useState(false);
  const [passkeyBusy, setPasskeyBusy] = useState(false);
  const [socialBusy, setSocialBusy] = useState<SocialProvider | null>(null);
  const [step, setStep] = useState<Exclude<SignInStep, { status: "authenticated" }> | null>(null);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const { data: providers } = useAuthProviders();
  const trimmedIdentifier = identifier.trim();
  const identifierIsPhone = !trimmedIdentifier.includes("@") && looksLikePhone(trimmedIdentifier);
  const passkeyAvailable = Boolean(providers?.passkeys && passkeysSupported());
  const availableSocialProviders = (["google", "microsoft", "facebook"] as SocialProvider[]).filter((provider) => providers?.[provider]);
  const socialOptionsShown = availableSocialProviders.length > 0 || passkeyAvailable;

  useEffect(() => {
    if (reset) toast.success("Password updated — log in with your new password.");
    if (socialStatus === "linked") toast.success("Sign-in provider connected.");
  }, [reset, socialStatus]);

  async function handleStep(result: SignInStep) {
    if (result.status === "authenticated") {
      router.push(await establishSession(result, next));
      return;
    }
    setStep(result);
  }

  function chooseMode(nextMode: AuthMode) {
    setMode(nextMode);
    setStep(null);
    setError(null);
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (mode === "login") {
      if (!trimmedIdentifier || !password) return setError("Enter your email or phone number and password.");
      if (identifierIsPhone && trimmedIdentifier.replace(/\D/g, "").length < 7) return setError("Enter a valid phone number.");
      if (!identifierIsPhone && !EMAIL_RE.test(trimmedIdentifier)) return setError("Enter a valid email address.");
      setSubmitting(true);
      try {
        const result = await login({ emailOrPhone: trimmedIdentifier, password, rememberMe: remember, turnstileToken: turnstileToken ?? undefined });
        setSubmitting(false);
        setPassword("");
        await handleStep(result);
      } catch (err) {
        setSubmitting(false);
        setError(err instanceof ApiError ? (err.status === 401 ? "Those sign-in details don't match an account." : err.message) : "Something went wrong — please try again.");
      }
      return;
    }

    if (ownerName.trim().length < 2) return setError("Enter your full name.");
    if (identifierIsPhone) {
      if (trimmedIdentifier.replace(/\D/g, "").length < 7) return setError("Enter a valid phone number.");
    } else if (!EMAIL_RE.test(trimmedIdentifier)) {
      return setError("Enter a valid email address.");
    }
    const passwordLength = [...password.normalize("NFKC")].length;
    if (passwordLength < 12) return setError("Use at least 12 characters.");
    if (passwordLength > 128) return setError("Use at most 128 characters.");
    if (password !== confirmPassword) return setError("Passwords do not match.");

    const signupPayload: SignupPayload = {
      name: ownerName.trim(),
      password,
      turnstileToken: turnstileToken ?? undefined,
    };
    if (identifierIsPhone) signupPayload.phone = trimmedIdentifier;
    else signupPayload.email = trimmedIdentifier.toLowerCase();

    setSubmitting(true);
    try {
      const result = await signup(signupPayload);
      const destination = await establishSession(result);
      const deliveryFailed = destination === "/check-email" && !result.verificationEmailSent;
      router.push(deliveryFailed ? "/check-email?delivery=failed" : destination);
    } catch (err) {
      setSubmitting(false);
      setError(err instanceof ApiError && err.code === "ACCOUNT_EXISTS"
        ? "This email or phone already has an account — log in instead."
        : err instanceof ApiError
          ? (err.fields ? Object.values(err.fields)[0]?.[0] ?? err.message : err.message)
          : "Something went wrong — please try again.");
    }
  }

  async function beginProvider(provider: SocialProvider) {
    if (socialBusy) return;
    setSocialBusy(provider);
    setError(null);
    try {
      const { url } = await fetchProviderStartUrl(provider);
      window.location.assign(url);
    } catch {
      setSocialBusy(null);
      setError(`Couldn't start ${PROVIDER_LABEL[provider]} sign-in — please try again.`);
    }
  }

  async function onPasskey() {
    if (passkeyBusy) return;
    setError(null);
    setPasskeyBusy(true);
    try {
      await handleStep(await signInWithPasskey());
    } catch (err) {
      if (!isPasskeyCancel(err)) setError(err instanceof ApiError ? err.message : "Passkey sign-in was cancelled or couldn't be verified.");
    } finally {
      setPasskeyBusy(false);
    }
  }

  const socialButtons = (
    <>
      {socialOptionsShown && <div className="nx-legacy-auth-divider">or</div>}
      {socialOptionsShown && (
        <div className="nx-legacy-auth-social">
          {availableSocialProviders.map((provider) => (
            <button type="button" key={provider} disabled={socialBusy !== null || submitting} onClick={() => void beginProvider(provider)}>
              <ProviderIcon provider={provider} />
              {socialBusy === provider ? `Connecting to ${PROVIDER_LABEL[provider]}…` : `Continue with ${PROVIDER_LABEL[provider]}`}
            </button>
          ))}
          {passkeyAvailable && (
            <button type="button" disabled={passkeyBusy || submitting || socialBusy !== null} onClick={() => void onPasskey()}>
              <PasskeyIcon />
              {passkeyBusy ? "Verifying passkey…" : "Continue with Passkey"}
            </button>
          )}
        </div>
      )}
    </>
  );

  return (
    <>
      <div className="nx-legacy-auth-logo">
        <Image src="/brand/noxtill-logo.png" alt="Noxtill" width={695} height={176} priority />
      </div>
      <h1 className="nx-legacy-auth-title">Set up your workspace</h1>
      <p className="nx-legacy-auth-tagline">2 minutes. No credit card.</p>

      <div className="nx-legacy-auth-switch" role="tablist" aria-label="Sign in or sign up">
        <button type="button" role="tab" aria-selected={mode === "login"} onClick={() => chooseMode("login")}>Sign In</button>
        <button type="button" role="tab" aria-selected={mode === "signup"} onClick={() => chooseMode("signup")}>Sign Up</button>
      </div>

      <h2 className="nx-legacy-auth-heading">{mode === "login" ? "Welcome back" : "Create your account"}</h2>
      <p className="nx-legacy-auth-sub">{mode === "login" ? "Sign in to your account." : "Create your account to get started."}</p>

      {step ? (
        <SignInSteps step={step} onResult={handleStep} onBack={() => { setStep(null); setError(null); }} />
      ) : (
        <form onSubmit={onSubmit} className="nx-legacy-auth-form" noValidate>
          {mode === "login" ? (
            <>
              <div className="nx-legacy-auth-fields">
                <AuthField
                  id="auth-login-identifier"
                  icon={<IdentifierIcon value={identifier} />}
                  aria-label="Email or phone number"
                  placeholder="Enter your email or phone"
                  autoComplete="username"
                  inputMode={identifierIsPhone ? "tel" : "email"}
                  value={identifier}
                  onChange={(event) => setIdentifier(event.target.value)}
                />
                <AuthField
                  id="auth-login-password"
                  icon={<Lock className="nx-legacy-auth-lead" aria-hidden strokeWidth={1.8} />}
                  aria-label="Password"
                  placeholder="Enter your password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  trailing={<PasswordToggle shown={showPassword} onToggle={() => setShowPassword((value) => !value)} />}
                />
              </div>
              <div className="nx-legacy-auth-row">
                <label className="nx-legacy-auth-check">
                  <input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} />
                  <span className="nx-legacy-auth-box"><Check aria-hidden strokeWidth={3.5} /></span>
                  Remember me
                </label>
                <Link href="/forgot-password" className="nx-legacy-auth-link">Forgot password?</Link>
              </div>
              <Turnstile onToken={setTurnstileToken} />
              {error && <p className="nx-legacy-auth-error" role="alert">{error}</p>}
              <button type="submit" className="nx-legacy-auth-primary" disabled={submitting}>
                <Lock aria-hidden strokeWidth={2} />
                {submitting ? "Signing In…" : "Sign In"}
                <ArrowRight aria-hidden strokeWidth={2} />
              </button>
            </>
          ) : (
            <>
              <div className="nx-legacy-auth-fields">
                <AuthField
                  id="auth-signup-name"
                  icon={<User className="nx-legacy-auth-lead" aria-hidden strokeWidth={1.8} />}
                  aria-label="Your name"
                  placeholder="Enter your full name"
                  autoComplete="name"
                  value={ownerName}
                  onChange={(event) => setOwnerName(event.target.value)}
                />
                <AuthField
                  id="auth-signup-identifier"
                  icon={<IdentifierIcon value={identifier} />}
                  aria-label="Email address"
                  placeholder="Enter your email"
                  autoComplete="username"
                  inputMode="email"
                  value={identifier}
                  onChange={(event) => setIdentifier(event.target.value)}
                />
                <div>
                  <AuthField
                    id="auth-signup-password"
                    icon={<Lock className="nx-legacy-auth-lead" aria-hidden strokeWidth={1.8} />}
                    aria-label="Password"
                    placeholder="Create a password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    trailing={<PasswordToggle shown={showPassword} onToggle={() => setShowPassword((value) => !value)} />}
                  />
                  <div style={{ padding: "0 8px" }}><PasswordStrength password={password} /></div>
                </div>
                <AuthField
                  id="auth-signup-confirm-password"
                  icon={<Lock className="nx-legacy-auth-lead" aria-hidden strokeWidth={1.8} />}
                  aria-label="Confirm password"
                  placeholder="Confirm your password"
                  type={showConfirmPassword ? "text" : "password"}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  trailing={<PasswordToggle shown={showConfirmPassword} onToggle={() => setShowConfirmPassword((value) => !value)} />}
                />
              </div>
              <Turnstile onToken={setTurnstileToken} />
              {error && <p className="nx-legacy-auth-error" role="alert">{error}</p>}
              <button type="submit" className="nx-legacy-auth-primary" disabled={submitting}>
                <User aria-hidden strokeWidth={2} />
                {submitting ? "Starting Your Trial…" : "Start 14-Day Free Trial"}
                <ArrowRight aria-hidden strokeWidth={2} />
              </button>
            </>
          )}
        </form>
      )}

      {socialOptionsShown && socialButtons}
      <p className="nx-legacy-auth-foot">
        {mode === "login" ? "Don’t have an account?" : "Already have an account?"}
        <button type="button" onClick={() => chooseMode(mode === "login" ? "signup" : "login")}>
          {mode === "login" ? "Sign Up now" : "Sign In now"}
        </button>
      </p>
    </>
  );
}
