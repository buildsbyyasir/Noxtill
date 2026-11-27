/**
 * Site-wide language switch powered by Google's website translation widget — no per-language
 * message files. Choosing a language sets Google's `googtrans` cookie and drives the widget's hidden
 * dropdown, which translates the page in place; the cookie keeps it applied on every other page.
 * The Google script is only fetched once someone opens a language menu or has already chosen a
 * language, so visitors who never touch it make no third-party request.
 */
export const LANGUAGES: { code: string; label: string }[] = [
  { code: "en", label: "English" },
  { code: "es", label: "Español" },
  { code: "fr", label: "Français" },
  { code: "de", label: "Deutsch" },
  { code: "pt", label: "Português" },
  { code: "it", label: "Italiano" },
  { code: "nl", label: "Nederlands" },
  { code: "ar", label: "العربية" },
  { code: "ur", label: "اردو" },
  { code: "hi", label: "हिन्दी" },
  { code: "bn", label: "বাংলা" },
  { code: "tr", label: "Türkçe" },
  { code: "ru", label: "Русский" },
  { code: "zh-CN", label: "中文 (简体)" },
  { code: "ja", label: "日本語" },
  { code: "ko", label: "한국어" },
  { code: "id", label: "Bahasa Indonesia" },
];

const SCRIPT_ID = "google-translate-script";
const HOST_ID = "google_translate_element";
const CALLBACK = "nxGoogleTranslateInit";

type GoogleTranslateWindow = Window & {
  [CALLBACK]?: () => void;
  google?: { translate?: { TranslateElement?: new (opts: object, id: string) => unknown } };
};

export function readLanguage(): string {
  if (typeof document === "undefined") return "en";
  const m = document.cookie.match(/(?:^|;\s*)googtrans=\/[^/]*\/([^;]+)/);
  return m ? decodeURIComponent(m[1]) : "en";
}

export function languageLabel(code: string): string {
  return LANGUAGES.find((l) => l.code === code)?.label ?? "English";
}

function writeCookie(code: string) {
  const host = window.location.hostname;
  const base = "path=/; SameSite=Lax";
  if (code === "en") {
    const past = "expires=Thu, 01 Jan 1970 00:00:00 GMT";
    document.cookie = `googtrans=; ${past}; ${base}`;
    document.cookie = `googtrans=; ${past}; ${base}; domain=${host}`;
    document.cookie = `googtrans=; ${past}; ${base}; domain=.${host}`;
    return;
  }
  const value = `/en/${code}`;
  document.cookie = `googtrans=${value}; ${base}`;
  // Google reads the cookie on the bare host too; set both so it survives either lookup.
  if (host.includes(".")) document.cookie = `googtrans=${value}; ${base}; domain=${host}`;
}

/** Fetches Google's widget once and mounts it in a hidden element (created here, so any menu can call this). */
export function loadTranslateScript() {
  if (typeof document === "undefined" || document.getElementById(SCRIPT_ID)) return;
  if (!document.getElementById(HOST_ID)) {
    const host = document.createElement("div");
    host.id = HOST_ID;
    host.style.display = "none";
    document.body.appendChild(host);
  }
  // Hide Google's top banner / hover tooltips — our own menus drive the widget.
  const style = document.createElement("style");
  style.textContent = `
    iframe.goog-te-banner-frame, .goog-te-banner-frame.skiptranslate { display: none !important; }
    body { top: 0 !important; }
    #goog-gt-tt, .goog-tooltip, .goog-text-highlight { display: none !important; box-shadow: none !important; background: transparent !important; }`;
  document.head.appendChild(style);

  const w = window as GoogleTranslateWindow;
  w[CALLBACK] = () => {
    const Element = w.google?.translate?.TranslateElement;
    if (!Element) return;
    new Element({ pageLanguage: "en", includedLanguages: LANGUAGES.map((l) => l.code).join(","), autoDisplay: false }, HOST_ID);
  };
  const s = document.createElement("script");
  s.id = SCRIPT_ID;
  s.async = true;
  s.src = `https://translate.google.com/translate_a/element.js?cb=${CALLBACK}`;
  document.body.appendChild(s);
}

/** Translates the page to `code`. English (or a widget that hasn't loaded yet) reloads with the cookie set. */
export function applyLanguage(code: string) {
  writeCookie(code);
  const combo = document.querySelector<HTMLSelectElement>("select.goog-te-combo");
  if (combo && code !== "en") {
    combo.value = code;
    combo.dispatchEvent(new Event("change"));
  } else {
    window.location.reload();
  }
}
