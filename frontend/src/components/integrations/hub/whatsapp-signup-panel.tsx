"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  completeWhatsAppSignupSession,
  createWhatsAppSignupSession,
  fetchWhatsAppSignupConfig,
  recordWhatsAppSignupEvent,
  testWhatsAppConnection,
  type WhatsAppSignupEvent,
  type WhatsAppSignupMode,
  type WhatsAppSignupSession,
} from "@/lib/integrations-hub-api";
import { Bullets, Note, PanelFrame, RowsBox } from "./hub-chrome";
import { errorMessage, R } from "./hub-ui";
import { useIntegrations } from "./integrations-store";
import { useRefreshHub } from "./use-hub";

type FacebookLoginResponse = {
  authResponse?: { code?: string };
  status?: string;
};

type FacebookSdk = {
  init: (options: {
    appId: string;
    autoLogAppEvents: boolean;
    xfbml: boolean;
    version: string;
  }) => void;
  login: (
    callback: (response: FacebookLoginResponse) => void,
    options: {
      config_id: string;
      response_type: "code";
      override_default_response_type: true;
      extras: Record<string, unknown>;
    },
  ) => void;
};

declare global {
  interface Window {
    FB?: FacebookSdk;
    fbAsyncInit?: () => void;
  }
}

let facebookSdkPromise: Promise<FacebookSdk> | null = null;
let initializedFacebookAppId: string | null = null;

function loadFacebookSdk(appId: string, version: string): Promise<FacebookSdk> {
  if (window.FB) {
    if (initializedFacebookAppId !== appId) {
      window.FB.init({ appId, autoLogAppEvents: false, xfbml: false, version });
      initializedFacebookAppId = appId;
    }
    return Promise.resolve(window.FB);
  }
  if (facebookSdkPromise) return facebookSdkPromise;

  facebookSdkPromise = new Promise<FacebookSdk>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      facebookSdkPromise = null;
      reject(new Error("Meta login could not load. Check your connection and retry."));
    }, 15_000);
    window.fbAsyncInit = () => {
      const sdk = window.FB;
      if (!sdk) {
        window.clearTimeout(timer);
        facebookSdkPromise = null;
        reject(new Error("Meta login could not initialize. Retry in a moment."));
        return;
      }
      sdk.init({ appId, autoLogAppEvents: false, xfbml: false, version });
      initializedFacebookAppId = appId;
      window.clearTimeout(timer);
      resolve(sdk);
    };

    if (!document.getElementById("facebook-jssdk")) {
      const script = document.createElement("script");
      script.id = "facebook-jssdk";
      script.src = "https://connect.facebook.net/en_US/sdk.js";
      script.async = true;
      script.defer = true;
      script.crossOrigin = "anonymous";
      script.onerror = () => {
        window.clearTimeout(timer);
        facebookSdkPromise = null;
        reject(new Error("Meta login could not load. Check your connection and retry."));
      };
      document.head.appendChild(script);
    }
  });
  return facebookSdkPromise;
}

type SignupState = "idle" | "opening" | "waiting" | "completing" | "connected" | "failed";

const MODES: Array<{
  id: WhatsAppSignupMode;
  title: string;
  body: string;
  bullets: string[];
}> = [
  {
    id: "coexistence",
    title: "Keep my existing WhatsApp Business number",
    body: "Connect an eligible number that is already active in the WhatsApp Business mobile app.",
    bullets: [
      "Keep using the WhatsApp Business app and Noxtill together",
      "Do not delete the app or deregister your number",
      "Keep the phone available to approve Meta’s in-app linking step",
      "Meta checks eligibility and controls the verification steps",
    ],
  },
  {
    id: "standard_cloud_api",
    title: "Connect a dedicated API number",
    body: "Use a new or properly released number for WhatsApp Cloud API messaging through Noxtill.",
    bullets: [
      "Best for a team inbox managed through Noxtill",
      "You will verify the number in Meta's signup flow",
      "This number will not continue to work in the regular WhatsApp Business app under this route",
    ],
  },
];

function normalizeMetaMessage(data: unknown): Record<string, unknown> | null {
  if (typeof data === "string") {
    try {
      const parsed = JSON.parse(data) as unknown;
      return parsed && typeof parsed === "object"
        ? (parsed as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  }
  return data && typeof data === "object" ? (data as Record<string, unknown>) : null;
}

export function WhatsAppSignupPanel() {
  const config = useQuery({
    queryKey: ["integrations-hub", "whatsapp-signup-config"],
    queryFn: fetchWhatsAppSignupConfig,
    staleTime: 60_000,
  });
  const { notify, openDrawer } = useIntegrations();
  const refresh = useRefreshHub();
  const [mode, setMode] = useState<WhatsAppSignupMode>("coexistence");
  const [pin, setPin] = useState("");
  const [standardAcknowledged, setStandardAcknowledged] = useState(false);
  const [state, setState] = useState<SignupState>("idle");
  const [preparedFor, setPreparedFor] = useState<string | null>(null);
  const [prepareAttempt, setPrepareAttempt] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [connectedInfo, setConnectedInfo] = useState<{ phone: string | null; name: string | null } | null>(null);
  const [healthBusy, setHealthBusy] = useState(false);
  const sessionRef = useRef<WhatsAppSignupSession | null>(null);
  const sdkRef = useRef<FacebookSdk | null>(null);
  const codeRef = useRef<string | null>(null);
  const eventRef = useRef<WhatsAppSignupEvent | null>(null);
  const pinRef = useRef("");
  const completedRef = useRef(false);
  const startedRef = useRef(false);
  const timerRef = useRef<number | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const shouldPrepare = state === "idle" || state === "failed";
  const preparationKey = [
    mode,
    config.data?.appId ?? "",
    config.data?.configId ?? "",
    config.data?.graphApiVersion ?? "",
    prepareAttempt,
  ].join(":");
  const prepared = preparedFor === preparationKey;
  useEffect(() => {
    if (
      !shouldPrepare ||
      !config.data?.ready ||
      !config.data.appId ||
      !config.data.configId
    ) {
      return;
    }
    let active = true;
    sessionRef.current = null;
    sdkRef.current = null;
    startedRef.current = false;
    void (async () => {
      try {
        const session = await createWhatsAppSignupSession(mode);
        if (!active) {
          void recordWhatsAppSignupEvent(session.id, "ERROR").catch(() => undefined);
          return;
        }
        sessionRef.current = session;
        const sdk = await loadFacebookSdk(session.appId, session.graphApiVersion);
        if (!active) return;
        sdkRef.current = sdk;
        setError(null);
        setPreparedFor(preparationKey);
      } catch (cause) {
        const session = sessionRef.current;
        if (session) {
          void recordWhatsAppSignupEvent(session.id, "ERROR").catch(() => undefined);
        }
        sessionRef.current = null;
        setPreparedFor(null);
        if (active) {
          setState("failed");
          setError(errorMessage(cause));
        }
      }
    })();
    return () => {
      active = false;
      const pending = sessionRef.current;
      if (!startedRef.current && pending) {
        void recordWhatsAppSignupEvent(pending.id, "ERROR").catch(() => undefined);
        sessionRef.current = null;
      }
    };
  }, [
    config.data?.appId,
    config.data?.configId,
    config.data?.ready,
    config.data?.graphApiVersion,
    mode,
    preparationKey,
    prepareAttempt,
    shouldPrepare,
  ]);

  const tryComplete = useCallback(async () => {
    const session = sessionRef.current;
    const code = codeRef.current;
    const signupEvent = eventRef.current;
    if (!session || !code || !signupEvent || completedRef.current) return;
    completedRef.current = true;
    clearTimer();
    setState("completing");
    setError(null);
    const registrationPin = pinRef.current;
    pinRef.current = "";
    setPin("");
    try {
      const result = await completeWhatsAppSignupSession({
        session,
        code,
        event: signupEvent,
        ...(registrationPin ? { registrationPin } : {}),
      });
      setConnectedInfo({ phone: result.displayPhoneNumber, name: result.verifiedName });
      setState("connected");
      sessionRef.current = null;
      startedRef.current = false;
      codeRef.current = null;
      eventRef.current = null;
      refresh();
      notify(
        "WhatsApp connected",
        result.displayPhoneNumber
          ? `${result.displayPhoneNumber} is connected and passed the Meta account checks.`
          : "The WhatsApp number is connected and passed the Meta account checks.",
      );
      openDrawer("whatsapp");
    } catch (cause) {
      setError(errorMessage(cause));
      setState("failed");
      setPreparedFor(null);
      sessionRef.current = null;
      startedRef.current = false;
      codeRef.current = null;
      eventRef.current = null;
      refresh();
    }
  }, [clearTimer, notify, openDrawer, refresh]);

  useEffect(() => {
    const onMessage = (message: MessageEvent) => {
      // Meta's official SDK currently posts from www.facebook.com. Reject other origins,
      // self-messages and messages without a Window source; the server still validates all IDs.
      if (
        message.origin !== "https://www.facebook.com" ||
        !message.source ||
        message.source === window
      ) {
        return;
      }
      const payload = normalizeMetaMessage(message.data);
      if (payload?.type !== "WA_EMBEDDED_SIGNUP") return;
      const session = sessionRef.current;
      if (!session) return;
      const eventName = payload.event;
      if (eventName === "CANCEL" || eventName === "ERROR") {
        clearTimer();
        void recordWhatsAppSignupEvent(session.id, eventName).catch(() => undefined);
        sessionRef.current = null;
        pinRef.current = "";
        setPin("");
        setPreparedFor(null);
        setState("failed");
        setError(
          eventName === "CANCEL"
            ? "You cancelled the Meta setup. Your WhatsApp number was not connected. You can try again."
            : "Meta could not complete this setup. Check the Meta message and restart the flow.",
        );
        return;
      }
      if (
        eventName !== "FINISH" &&
        eventName !== "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING"
      ) {
        return;
      }
      const data = payload.data as Record<string, unknown> | undefined;
      const wabaId = data?.waba_id;
      const phoneNumberId = data?.phone_number_id;
      if (typeof wabaId !== "string") return;
      eventRef.current = {
        type: "WA_EMBEDDED_SIGNUP",
        event: eventName,
        data: {
          waba_id: wabaId,
          ...(typeof phoneNumberId === "string" ? { phone_number_id: phoneNumberId } : {}),
          ...(typeof data?.business_id === "string" ? { business_id: data.business_id } : {}),
        },
      };
      void tryComplete();
    };
    window.addEventListener("message", onMessage);
    return () => {
      window.removeEventListener("message", onMessage);
      clearTimer();
    };
  }, [clearTimer, tryComplete]);

  const startSignup = useCallback(() => {
    if (!prepared || !sessionRef.current || !sdkRef.current) return;
    if (mode === "standard_cloud_api" && !/^\d{6}$/.test(pin)) {
      setError("Enter a six-digit PIN for WhatsApp two-step verification.");
      return;
    }
    if (mode === "standard_cloud_api" && !standardAcknowledged) {
      setError("Confirm that this number is available for the dedicated Cloud API route before continuing.");
      return;
    }
    setError(null);
    setState("waiting");
    codeRef.current = null;
    eventRef.current = null;
    completedRef.current = false;
    startedRef.current = true;
    pinRef.current = pin;
    const session = sessionRef.current;
    const extras: Record<string, unknown> = {
      setup: {},
      sessionInfoVersion: "3",
      ...(mode === "coexistence"
        ? { featureType: "whatsapp_business_app_onboarding" }
        : {}),
    };
    timerRef.current = window.setTimeout(() => {
      if (completedRef.current || !sessionRef.current) return;
      void recordWhatsAppSignupEvent(session.id, "ERROR").catch(() => undefined);
      sessionRef.current = null;
      startedRef.current = false;
      setPreparedFor(null);
      setState("failed");
      setError("Meta did not return the full setup response before the secure session expired. Restart and finish the Meta flow.");
    }, Math.max(1_000, Date.parse(session.expiresAt) - Date.now() - 5_000));
    try {
      sdkRef.current.login(
        (response) => {
          const code = response.authResponse?.code;
          if (code) {
            codeRef.current = code;
            void tryComplete();
          } else if (sessionRef.current) {
            clearTimer();
            void recordWhatsAppSignupEvent(session.id, "CANCEL").catch(() => undefined);
            sessionRef.current = null;
            startedRef.current = false;
            setPreparedFor(null);
            setState("failed");
            setError("Meta sign-in was cancelled or did not return an authorization code. Start again and finish the Meta flow.");
          }
        },
        {
          config_id: session.configId,
          response_type: "code",
          override_default_response_type: true,
          extras,
        },
      );
    } catch (cause) {
      clearTimer();
      void recordWhatsAppSignupEvent(session.id, "ERROR").catch(() => undefined);
      sessionRef.current = null;
      startedRef.current = false;
      setPreparedFor(null);
      setState("failed");
      setError(errorMessage(cause));
    }
  }, [clearTimer, mode, pin, prepared, standardAcknowledged, tryComplete]);

  const runHealthCheck = async () => {
    setHealthBusy(true);
    setError(null);
    try {
      const result = await testWhatsAppConnection();
      notify("WhatsApp connection checked", `${result.status} · ${result.displayPhoneNumber ?? "number active"}`);
      refresh();
    } catch (cause) {
      setError(errorMessage(cause));
      refresh();
    } finally {
      setHealthBusy(false);
    }
  };

  const choice = MODES.find((item) => item.id === mode)!;
  const busy = state === "opening" || state === "waiting" || state === "completing";

  return (
    <PanelFrame
      kicker="Secure Meta connection"
      title={state === "connected" ? "WhatsApp is connected" : "Connect WhatsApp Business"}
      badge={state === "connected" ? "Verified" : "Two setup options"}
      badgeTone={state === "connected" ? "green" : "neutral"}
      primary={{
        label: state === "connected" ? "Open connection" : state === "opening" ? "Preparing Meta…" : state === "waiting" ? "Waiting for Meta…" : state === "completing" ? "Verifying connection…" : "Continue with Meta",
        disabled: state === "connected" ? false : busy || !config.data?.ready || !prepared || (mode === "standard_cloud_api" && (pin.length !== 6 || !standardAcknowledged)),
        onClick: state === "connected" ? () => openDrawer("whatsapp") : startSignup,
      }}
      secondary={state === "connected" ? "Done" : "Cancel"}
    >
      {state === "connected" ? (
        <>
          <RowsBox rows={[
            { label: "Connected number", value: connectedInfo?.phone ?? "Verified by Meta", tone: "pos" },
            { label: "Connection type", value: mode === "coexistence" ? "WhatsApp Business app + Cloud API" : "Dedicated WhatsApp Cloud API" },
            ...(connectedInfo?.name ? [{ label: "Meta business name", value: connectedInfo.name }] : []),
            { label: "Meta verification", value: "Business account, number, permissions and webhook subscription checked", tone: "pos" },
          ]} />
          <Note>Cloud API messages are subject to Meta’s WhatsApp pricing and messaging rules. You can pause or disconnect this number from its connection details.</Note>
          {mode === "coexistence" ? (
            <Note>New messages will appear after the connection is active. Importing older chat history is not available in this release.</Note>
          ) : null}
          <button type="button" onClick={runHealthCheck} disabled={healthBusy} style={outlineButton}>
            {healthBusy ? "Checking Meta connection…" : "Run connection health check"}
          </button>
          {error ? <ErrorBox>{error}</ErrorBox> : null}
        </>
      ) : (
        <>
          <div style={{ color: R.muted, fontSize: 13, lineHeight: 1.55 }}>
            Choose how you want to use WhatsApp with Noxtill. Meta handles login and number eligibility; Noxtill only marks the number connected after backend checks pass.
          </div>
          <div style={{ display: "grid", gap: 10 }}>
            {MODES.map((item) => {
              const selected = item.id === mode;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => { setMode(item.id); setStandardAcknowledged(false); setError(null); }}
                  disabled={busy}
                  aria-pressed={selected}
                  style={{
                    ...choiceCard,
                    borderColor: selected ? R.green : R.divider,
                    background: selected ? "#F1FBF5" : "#fff",
                  }}
                >
                  <span style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
                    <span aria-hidden="true" style={{ width: 17, height: 17, marginTop: 2, borderRadius: 999, border: `2px solid ${selected ? R.green : "#98A2B3"}`, display: "grid", placeItems: "center", flexShrink: 0 }}>
                      {selected ? <span style={{ width: 7, height: 7, borderRadius: 999, background: R.green }} /> : null}
                    </span>
                    <span style={{ textAlign: "left" }}>
                      <span style={{ display: "block", color: R.text, fontSize: 13, fontWeight: 750 }}>{item.title}</span>
                      <span style={{ display: "block", marginTop: 5, color: R.muted, fontSize: 12, lineHeight: 1.5 }}>{item.body}</span>
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
          <Bullets title={choice.title} items={choice.bullets} />
          {mode === "standard_cloud_api" ? (
            <label style={{ display: "flex", alignItems: "flex-start", gap: 9, color: R.text, fontSize: 12, lineHeight: 1.5 }}>
              <input
                type="checkbox"
                checked={standardAcknowledged}
                onChange={(event) => setStandardAcknowledged(event.target.checked)}
                disabled={busy}
                style={{ marginTop: 2 }}
              />
              I understand this dedicated API route does not keep an active WhatsApp Business App number working in the mobile app. I will continue only with a new or Meta-approved released number.
            </label>
          ) : null}
          {mode === "standard_cloud_api" ? (
            <label style={{ display: "grid", gap: 6, color: R.text, fontSize: 12, fontWeight: 700 }}>
              Six-digit two-step verification PIN
              <input
                inputMode="numeric"
                autoComplete="off"
                maxLength={6}
                value={pin}
                onChange={(event) => setPin(event.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="Set a 6-digit PIN and save it"
                disabled={busy}
                style={pinInput}
              />
              <span style={{ color: R.faint, fontSize: 11, fontWeight: 500, lineHeight: 1.45 }}>
                Meta uses this PIN for WhatsApp two-step verification. Noxtill sends it securely during signup and does not save it.
              </span>
            </label>
          ) : null}
          {config.isLoading ? <Note>Loading Meta signup readiness…</Note> : null}
          {config.isError ? <ErrorBox>Could not load WhatsApp setup readiness. Refresh the Integrations page and retry.</ErrorBox> : null}
          {config.data && !config.data.ready ? (
            <Note>
              WhatsApp signup is not ready on this server yet. Add these Meta settings, then refresh this screen: {config.data.missing.join(", ")}.
            </Note>
          ) : null}
          {config.data?.ready && !prepared && !busy ? (
            <div style={{ color: R.muted, fontSize: 12, lineHeight: 1.5 }}>
              Preparing the secure Meta window…
              {state === "failed" ? (
                <button type="button" onClick={() => setPrepareAttempt((attempt) => attempt + 1)} style={inlineRetryButton}>
                  Retry setup preparation
                </button>
              ) : null}
            </div>
          ) : null}
          {state === "waiting" || state === "completing" ? (
            <RowsBox rows={[
              { label: "Step 1", value: "Complete the Meta signup window and click Finish" },
              { label: "Step 2", value: state === "completing" ? "Noxtill is validating your business, number and permissions" : "Keep this Noxtill window open while Meta is running" },
            ]} />
          ) : null}
          {error ? <ErrorBox>{error}</ErrorBox> : null}
          <Note>
            Noxtill will not ask you to paste a Meta token or account ID. Meta controls whether an existing number qualifies for Coexistence and which verification steps appear.
          </Note>
        </>
      )}
    </PanelFrame>
  );
}

function ErrorBox({ children }: { children: string }) {
  return <div role="alert" style={{ border: "1px solid #FBD5D2", background: "#FEF3F2", color: "#B42318", borderRadius: 10, padding: "10px 12px", fontSize: 12.5, fontWeight: 600, lineHeight: 1.5 }}>{children}</div>;
}

const choiceCard: React.CSSProperties = {
  width: "100%",
  padding: "13px 12px",
  border: "1px solid",
  borderRadius: 12,
  cursor: "pointer",
  textAlign: "left",
};

const pinInput: React.CSSProperties = {
  width: "100%",
  height: 42,
  border: `1px solid ${R.divider}`,
  borderRadius: 10,
  padding: "0 12px",
  color: R.text,
  fontSize: 14,
  outlineColor: R.green,
};

const outlineButton: React.CSSProperties = {
  minHeight: 38,
  alignSelf: "flex-start",
  padding: "0 13px",
  borderRadius: 9,
  border: `1px solid ${R.btnBorder}`,
  background: "#fff",
  color: R.text,
  fontSize: 12,
  fontWeight: 700,
  cursor: "pointer",
};

const inlineRetryButton: React.CSSProperties = {
  display: "block",
  marginTop: 7,
  padding: 0,
  border: 0,
  background: "transparent",
  color: R.green,
  fontSize: 12,
  fontWeight: 700,
  cursor: "pointer",
};
