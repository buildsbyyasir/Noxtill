"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Footer language menu — see `lib/site-translate.ts` for how the translation works.
 *
 * PERF-11: the translate module is dynamically imported instead of statically imported, so the
 * 17-language list and the Google widget loader are not in the initial bundle. The module is
 * fetched once on mount (the chunk is cached after that, so the menu-open and language-choose
 * handlers below are cache hits in practice). Until it loads, the button shows "English" and
 * the menu is empty — the same initial state as before, since the selected language could only
 * ever be read in the browser after mount anyway.
 */
type TranslateModule = typeof import("@/lib/site-translate");

export function LanguageSelector() {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState("en");
  const [translate, setTranslate] = useState<TranslateModule | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let live = true;
    import("@/lib/site-translate").then((m) => {
      if (!live) return;
      setTranslate(m);
      // The cookie can only be read in the browser, so it can't be the initial state.
      const current = m.readLanguage();
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSelected(current);
      if (current !== "en") m.loadTranslateScript();
    });
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    if (open) {
      void import("@/lib/site-translate").then((m) => m.loadTranslateScript());
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open]);

  function choose(code: string) {
    setOpen(false);
    if (code === selected) return;
    setSelected(code);
    void import("@/lib/site-translate").then((m) => m.applyLanguage(code));
  }

  const languages = translate?.LANGUAGES ?? [];
  const label = translate ? translate.languageLabel(selected) : "English";

  return (
    <div ref={ref} className="nxf-lang-wrap">
      <button type="button" onClick={() => setOpen(!open)} className="nxf-lang-btn notranslate" aria-expanded={open} aria-haspopup="listbox" aria-label="Select language">
        <span>{label}</span>
        <svg
          width="12"
          height="12"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{ transition: "transform 0.2s ease", transform: open ? "rotate(180deg)" : "none" }}
          aria-hidden="true"
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {open && (
        <div className="nxf-lang-menu notranslate" role="listbox" aria-label="Available languages" style={{ maxHeight: 280, overflowY: "auto" }}>
          {languages.map((lang) => (
            <button
              key={lang.code}
              type="button"
              role="option"
              aria-selected={lang.code === selected}
              onClick={() => choose(lang.code)}
              className={`nxf-lang-item ${lang.code === selected ? "active" : ""}`}
            >
              {lang.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
