import { findCountryByIso2 } from './shared/countries';

type Headers = Record<string, string | string[] | undefined>;

/**
 * Country headers set by the edge (CDN / hosting proxy) from the visitor's real IP. These are the
 * only IP-derived signals trusted here; the visitor's IP itself is never sent to a third party.
 */
const EDGE_COUNTRY_HEADERS = [
  'cf-ipcountry', // Cloudflare
  'x-vercel-ip-country', // Vercel
  'cloudfront-viewer-country', // AWS CloudFront
] as const;

const first = (v: string | string[] | undefined) =>
  (Array.isArray(v) ? v[0] : v)?.trim().toUpperCase();

/**
 * Best-effort country of the visitor as an ISO-3166 alpha-2 code the onboarding form supports, or
 * null when the edge didn't say (local dev, direct hits) or said something unusable (Cloudflare's
 * `XX` unknown / `T1` Tor, or a country the onboarding list deliberately omits).
 */
export function detectCountry(
  headers: Headers,
): { country: string; source: 'edge' } | null {
  for (const name of EDGE_COUNTRY_HEADERS) {
    const code = first(headers[name]);
    if (code && /^[A-Z]{2}$/.test(code) && code !== 'XX' && code !== 'T1') {
      if (findCountryByIso2(code)) return { country: code, source: 'edge' };
    }
  }
  return null;
}
