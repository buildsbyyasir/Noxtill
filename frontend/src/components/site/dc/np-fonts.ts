import { npBricolage as bricolage, npCaveat as caveat, npInstrument as instrument, npMono as mono, npPoppins as poppins, npSourceSerif as sourceSerif } from "@/fonts";

/**
 * Typefaces of the pages imported from docs/Noxtill Pages (the designs load these from Google Fonts).
 * They are self-hosted (src/fonts) under their real family names, so the designs' literal font stacks
 * ('Source Serif 4', 'Instrument Sans', …) resolve unchanged. (next/font needs literal option objects.)
 *
 * Fallbacks: the single-use families (Instrument Sans, Source Serif 4, Bricolage Grotesque, Caveat)
 * keep `adjustFontFallback: false` so glyph fallback (→, ✓, ★) matches the designs. Poppins and
 * JetBrains Mono do NOT set it: they share their file with the root layout's definitions, and
 * Next.js only merges the duplicate calls into one emitted file (one preload instead of two) when
 * the configs are identical — re-adding `adjustFontFallback: false` to poppins/mono brings the
 * duplicate preloads back (PERF-02). No design CSS reads the `--font-np-*` variables (all stacks
 * are literal), so sharing the emission changes no rendered text.
 */

export const npFontVars = [instrument, sourceSerif, bricolage, caveat, mono, poppins].map((f) => f.variable).join(" ");
