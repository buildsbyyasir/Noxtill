import { NextResponse, type NextRequest } from "next/server";

/**
 * Merged proxy — P1-04 server-side app guard (snap-o) + SEC-01 CSP
 * Report-Only (snap-p). ONE file: `frontend/src/proxy.ts`.
 *
 * There is deliberately no `frontend/middleware.ts` alongside it: Next.js
 * 16.3.6 renamed the middleware convention to `proxy.ts` (the old name
 * still runs but prints a deprecation warning), and having both files
 * fails the build.
 *
 * P1-04 — what the guard does (snap-o):
 * - The app routes live in the `(app)` route group, which does not affect
 *   the URL: `/dashboard`, `/orders`, `/sales`, … are top-level paths.
 *   Their only guard until now was the client-side `RequireSession`
 *   component, which renders nothing and redirects after hydration — but
 *   the server still answered the first request with a 200 and the app
 *   shell. This proxy runs before any layout or page renders: for an app
 *   route it looks for the session cookie and, when there is none,
 *   redirects to `/login?next=<original path>` instead of serving the
 *   shell. Cookie check is PRESENCE ONLY, not validity — the session is
 *   two HttpOnly cookies (`__Host-nx_at` on HTTPS, `nx_at` on plain-http
 *   dev); an expired or forged cookie passes this check and is then
 *   rejected by `RequireSession` / the backend's 401 handling.
 * - Return-URL behaviour is preserved: `/login` already honours a `next`
 *   search param, and `safeNext` only accepts same-site paths.
 * - `Cache-Control: private, no-store` is set on every matched response
 *   (redirects and pass-throughs alike): app routes, `/login`, `/signup`
 *   and `/onboarding`. Until now `/dashboard` shipped
 *   `Cache-Control: s-maxage=31536000` (shared-cacheable), which must
 *   never apply to authenticated or auth pages.
 * - `/onboarding` is guarded too (signed-in owners whose workspace is not
 *   set up yet). `/check-email`, `/verify-email`, `/setup-mfa` and
 *   `/forgot-password` are deliberately NOT guarded: they are part of the
 *   sign-in flow, and their server-side gating is the flow itself.
 *
 * SEC-01 — CSP Report-Only ONLY (snap-p). Source of truth:
 * phase2/security-header-policy.md §4.2 Table A. This proxy owns CSP and
 * NOTHING else. All static headers (HSTS, X-Frame-Options, nosniff,
 * Referrer-Policy, Permissions-Policy, COOP/CORP, X-DNS-Prefetch-Control,
 * X-XSS-Protection) live in deploy/aws/Caddyfile. Do not add them here.
 *
 * REPORT-ONLY, NEVER ENFORCE (yet). No `Content-Security-Policy`
 * (enforcing) header is set anywhere by this change. Enforcement is
 * blocked until EVERY criterion in policy §4.7 is met, including at
 * least 14 days of clean Report-Only logs in production.
 *
 * NONCE (policy §4.3 / open decision O-5) — READ THIS BEFORE ENFORCING:
 * A fresh cryptographically random nonce is generated per request and
 * placed in the Report-Only header AND forwarded to the app as the
 * `x-nonce` request header, so the rendering layer can later attach it
 * to the inline theme/locale bootstrap script (frontend/src/app/layout.tsx
 * NO_FLASH_SCRIPT) and so the framework's own RSC-payload scripts can
 * use it — IF the installed Next.js version (16.3.6) propagates a
 * proxy nonce to its own inline scripts. That propagation is UNVERIFIED:
 * there is no build in this environment to prove it, and the root layout
 * is deliberately NOT edited here (no nonce attribute is baked into any
 * HTML by this change, so there is NO stale-nonce-in-a-shared-cached-page
 * risk from this change: the nonce lives only in the per-request response
 * header). In Report-Only mode an unattached nonce is harmless and
 * expected: inline-script violations are REPORTED (that is the
 * measurement), not blocked. Enforcement MUST NOT ship until the nonce
 * mechanism (proxy -> layout inline script + RSC payload) and the
 * shared-cache behaviour (s-maxage=31536000) are proven in staging and
 * the Report-Only logs show no stale-nonce reuse across visitors.
 *
 * REPORTING ENDPOINT (policy §4.6 / O-8) — OPEN: no `report-uri` is
 * included because no reporting endpoint exists today. Without one,
 * violations are visible only in the browser console, not collected.
 * Do NOT invent a report-uri URL. Pick Option 1 (same-origin endpoint)
 * or Option 2 (third-party service) and add it here before the
 * production Report-Only rollout, or the 14-day clock collects nothing.
 *
 * Table A hosts are reproduced exactly as the policy specifies, including
 * the Translate hosts (the keep/remove decision O-6 is NOT made here)
 * and the three hotlinked image hosts (Unsplash, Pexels, SimpleIcons —
 * the enforcement CSP tightens only AFTER the self-hosting work in
 * SEC-02).
 *
 * CLARITY (snap-audit-g, 24 Nov 2026): Microsoft Clarity (project
 * zef5yx1wn4) added to script-src / connect-src / img-src — the tag
 * loads from www.clarity.ms, its library from scripts.clarity.ms, and
 * beacons go to *.clarity.ms and c.bing.com (Microsoft's documented
 * Clarity hosts; the wildcard is required, not just www). The inline
 * Clarity bootstrap rendered by components/seo/Analytics.tsx carries
 * no nonce (same as the existing NO_FLASH_SCRIPT and the GTM inline
 * snippet); in Report-Only mode that is reported, not blocked — the
 * nonce-propagation question in the NONCE note above still applies
 * before any enforcement. Table A in the policy doc was updated in
 * step with this change.
 */

// Every route group directory under frontend/src/app/(app)/ — route groups
// do not affect the URL, so each of these is a top-level path.
const APP_SLUGS = [
  "advertising",
  "assets-maintenance",
  "assistant",
  "autonomous-commerce",
  "bookings",
  "branches",
  "business-brain",
  "business-intelligence",
  "business-simulator",
  "competitive",
  "contracts",
  "credit",
  "customer-portal",
  "customers",
  "dashboard",
  "deliveries",
  "diagnosis-center",
  "digital-twin",
  "digitizer",
  "expenses",
  "field-service",
  "finance",
  "helpdesk",
  "integrations",
  "inventory",
  "listings",
  "marketing",
  "opportunity-radar",
  "orders",
  "payments",
  "people",
  "phone",
  "procurement",
  "products",
  "profit",
  "projects",
  "receptionist",
  "reports",
  "reviews",
  "sales",
  "settings",
  "social",
  "staff",
  "unified-inbox",
  "website",
] as const;

const PRIVATE_NO_STORE = "private, no-store";

// Public files in /public can share a first path segment with an app route
// (for example /marketing/hb/assets/logo.png under the "marketing" app slug).
// A path that ends in a static-file extension is never an app page.
const STATIC_FILE = /\.(?:png|jpe?g|webp|avif|gif|svg|ico|mp4|webm|woff2?|ttf|otf|css|js|map|json|txt|xml|pdf)$/i;

function isAppRoute(pathname: string): boolean {
  if (STATIC_FILE.test(pathname)) return false;
  return APP_SLUGS.some(
    (slug) => pathname === `/${slug}` || pathname.startsWith(`/${slug}/`),
  );
}

function hasSessionCookie(request: NextRequest): boolean {
  // Production (HTTPS): __Host- prefix. Plain-http dev: no prefix.
  return request.cookies.has("__Host-nx_at") || request.cookies.has("nx_at");
}

function buildCspReportOnly(nonce: string): string {
  return [
    "default-src 'self'",
    "base-uri 'self'",
    "font-src 'self' https: data:",
    "form-action 'self'",
    "img-src 'self' data: https://images.unsplash.com https://images.pexels.com https://cdn.simpleicons.org https://*.clarity.ms",
    "object-src 'none'",
    `script-src 'self' 'nonce-${nonce}' https://challenges.cloudflare.com https://translate.google.com https://translate.googleapis.com https://*.clarity.ms`,
    "script-src-attr 'none'",
    "style-src 'self' https: 'unsafe-inline'",
    "style-src-attr 'unsafe-inline'",
    "connect-src 'self' https://challenges.cloudflare.com https://translate.googleapis.com https://*.clarity.ms https://c.bing.com",
    "frame-src 'self' https://challenges.cloudflare.com https://translate.google.com",
    "worker-src 'self'",
    "manifest-src 'self'",
    // NOTE (browser-compat, policy §4.7): 'frame-ancestors' and
    // 'upgrade-insecure-requests' are intentionally NOT in this
    // Report-Only policy - browsers ignore both directives in
    // report-only mode and log a warning on every page. Re-add
    // them to the future ENFORCING Content-Security-Policy header,
    // not here. Framing stays denied by Caddy's X-Frame-Options: DENY.
    // No report-uri: O-8 open, no endpoint exists yet (see header comment).
  ].join("; ");
}

function nextWithNonce(request: NextRequest, nonce: string): NextResponse {
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  const response = NextResponse.next({
    request: { headers: requestHeaders },
  });
  response.headers.set(
    "Content-Security-Policy-Report-Only",
    buildCspReportOnly(nonce),
  );
  return response;
}

export function proxy(request: NextRequest) {
  // Per-request nonce: 32 hex chars from a CSPRNG. Valid in a
  // nonce-source (base64-value alphabet) and never reused, never logged.
  const nonce = crypto.randomUUID().replace(/-/g, "");
  const { pathname, search } = request.nextUrl;

  if (isAppRoute(pathname) || pathname === "/onboarding") {
    if (!hasSessionCookie(request)) {
      const login = new URL("/login", request.url);
      // Preserve the return URL (validated same-site by safeNext on login).
      login.searchParams.set("next", `${pathname}${search}`);
      const redirect = NextResponse.redirect(login);
      redirect.headers.set("Cache-Control", PRIVATE_NO_STORE);
      redirect.headers.set(
        "Content-Security-Policy-Report-Only",
        buildCspReportOnly(nonce),
      );
      return redirect;
    }
    const pass = nextWithNonce(request, nonce);
    pass.headers.set("Cache-Control", PRIVATE_NO_STORE);
    return pass;
  }

  // Auth pages: no redirect logic here (an already-signed-in visitor may
  // still land on /login), only the private cache header.
  if (pathname === "/login" || pathname === "/signup") {
    const response = nextWithNonce(request, nonce);
    response.headers.set("Cache-Control", PRIVATE_NO_STORE);
    return response;
  }

  return nextWithNonce(request, nonce);
}

export const config = {
  // Broad matcher (snap-p): pages + app routes only. Excludes the API
  // (its CSP is the backend helmet() set, aligned separately), Next.js
  // internals, and the favicon. Static-asset responses may still carry
  // the header where they match; browsers ignore CSP-Report-Only on
  // non-HTML responses. The guard logic above only acts on app routes
  // and auth pages; everything else passes through with the CSP header.
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"],
};
