/**
 * CORS allow-list (SEC-03).
 *
 * The allow-list itself lives in the `CORS_ALLOWLIST` env var (production:
 * `https://noxtill.com, https://www.noxtill.com, https://noxill.zentraai.tech`
 * — see `deploy/aws/single-node.yml`; default when unset is
 * `http://localhost:3000`). This module holds the two pure functions
 * `backend/src/main.ts` wires into `app.enableCors()`, so the exact
 * predicate the framework enforces is unit-testable
 * (`backend/src/common/cors.spec.ts`).
 *
 * Rules, deliberately narrow:
 * - Exact match only. There is no wildcard, no suffix match, and no
 *   reflection of the request `Origin` — an untrusted origin receives no
 *   `Access-Control-Allow-Origin` header at all, and therefore no
 *   credentialed CORS grant (browsers refuse credentialed cross-origin
 *   requests without that header).
 * - Even a literal `*` in the list grants nothing: `isAllowedOrigin`
 *   compares the request origin against the list entries, and `*` never
 *   equals a real origin. (A `*` entry would also be a misconfiguration to
 *   fix, not a grant to rely on — the spec asserts the production list
 *   contains none.)
 * - A request with no `Origin` header (curl, same-origin fetch, server-to-
 *   server) is not a CORS request and gets no grant either.
 *
 * This module does NOT change the allow-list. If an origin must be added or
 * removed, change `CORS_ALLOWLIST` in the deployment config.
 */
export function parseCorsAllowlist(
  raw: string | undefined,
  fallback = 'http://localhost:3000',
): string[] {
  const list = (raw ?? fallback)
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  return [...new Set(list)];
}

export function isAllowedOrigin(
  origin: string | undefined | null,
  allowlist: readonly string[],
): boolean {
  if (!origin) return false;
  return allowlist.includes(origin);
}
