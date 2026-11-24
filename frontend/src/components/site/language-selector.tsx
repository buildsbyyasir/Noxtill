"use client";

import { useEffect, useRef, useState } from "react";
import { LANGUAGES, applyLanguage, languageLabel, loadTranslateScript, readLanguage } from "@/lib/site-translate";

/** Footer language menu — see `lib/site-translate.ts` for how the translation works. */
export function LanguageSelector() {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState("en");
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // The cookie can only be read in the browser, so it can't be the initial state.
    const current = readLanguage();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSelected(current);
    if (current !== "en") loadTranslateScript();
  }, []);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    if (open) {
      loadTranslateScript();
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open]);

  function choose(code: string) {
    setOpen(false);
    if (code === selected) return;
    setSelected(code);
    applyLanguage(code);
  }

  return (
    <div ref={ref} className="nxf-lang-wrap">
      <button type="button" onClick={() => setOpen(!open)} className="nxf-lang-btn notranslate" aria-expanded={open} aria-haspopup="listbox" aria-label="Select language">
        <span>{languageLabel(selected)}</span>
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
          {LANGUAGES.map((lang) => (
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
