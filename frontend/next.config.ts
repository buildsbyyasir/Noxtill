import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // The build outgrew Vercel's 8 GB build container (the compile worker was OOM-killed). Lower peak
  // memory, per Next's memory-usage guide (node_modules/next/dist/docs/01-app/02-guides/memory-usage.md).
  experimental: {
    webpackMemoryOptimizations: true,
    // a custom `webpack` function below turns the separate build worker off unless it is asked for
    webpackBuildWorker: true,
    serverSourceMaps: false,
  },
  enablePrerenderSourceMaps: false,
  productionBrowserSourceMaps: false,
  // Do not advertise the framework in the X-Powered-By header.
  poweredByHeader: false,
  webpack: (config, { dev }) => {
    // Keep webpack's module cache out of memory in production builds.
    if (!dev) config.cache = false;
    return config;
  },
  // `next build` runs with --webpack (the hook above); `next dev` stays on Turbopack, Next 16's
  // default. Without this, Next refuses to start dev because a webpack config is present.
  turbopack: {},
  images: {
    remotePatterns: [{ protocol: "https", hostname: "images.unsplash.com" }],
    // Serve modern formats first (SEO / Core Web Vitals), with automatic
    // fallback for older browsers. Added 16 Nov 2026.
    formats: ["image/avif", "image/webp"],
  },
  async headers() {
    // Spec §7.4: the reset page never leaks its URL (token) through the Referer header.
    // (Unchanged from the branch tip.)
    //
    // snap-p (SEC-01 / policy §5.1; P1-04): Cache-Control fix for auth/app
    // routes, as defence-in-depth alongside the same rule in
    // deploy/aws/Caddyfile (Caddy is the primary owner and wins if the two
    // ever disagree — the values are identical, so there is no conflict).
    // /login already returns this; /signup and /dashboard return
    // s-maxage=31536000 today. No other header is added here: static
    // security headers are owned by Caddy, CSP is owned by
    // frontend/src/proxy.ts (Report-Only). Do not add them here.
    const privateNoStore = "private, no-cache, no-store, max-age=0, must-revalidate";
    return [
      // One entry per source (Next.js merges duplicate sources, but a
      // single entry per route is unambiguous).
      { source: "/reset-password", headers: [
        { key: "Referrer-Policy", value: "no-referrer" },
        { key: "Cache-Control", value: privateNoStore },
      ] },
      { source: "/login", headers: [{ key: "Cache-Control", value: privateNoStore }] },
      { source: "/signup", headers: [{ key: "Cache-Control", value: privateNoStore }] },
      { source: "/forgot-password", headers: [{ key: "Cache-Control", value: privateNoStore }] },
      { source: "/verify", headers: [{ key: "Cache-Control", value: privateNoStore }] },
      { source: "/setup", headers: [{ key: "Cache-Control", value: privateNoStore }] },
      { source: "/dashboard", headers: [{ key: "Cache-Control", value: privateNoStore }] },
      { source: "/app/:path*", headers: [{ key: "Cache-Control", value: privateNoStore }] },
    ];
  },
  async redirects() {
    return [
      // One canonical host: www.noxtill.com → noxtill.com (308), path and query kept.
      {
        source: "/:path*",
        has: [{ type: "host", value: "www.noxtill.com" }],
        destination: "https://noxtill.com/:path*",
        statusCode: 308,
      },
      // /legal was a second copy of the Legal & Trust Center; /trust is its one URL (the /legal/* documents stay).
      { source: "/legal", destination: "/trust", statusCode: 308 },
      // Pre-Legal-&-Trust policy URLs now live under /legal.
      { source: "/terms", destination: "/legal/terms", permanent: true },
      { source: "/privacy", destination: "/legal/privacy", permanent: true },
      { source: "/cookie-policy", destination: "/legal/cookies", permanent: true },
      { source: "/refund-policy", destination: "/legal/refunds", permanent: true },
      // Legal & Trust Center v2 (docs/Noxtill pricing page built): the hub is /trust and /legal (same page); the pages the
      // earlier Legal & Trust build had under these URLs now live at the registry's routes.
      { source: "/legal/do-not-sell", destination: "/privacy/do-not-sell-or-share", permanent: true },
      { source: "/legal/regional-addenda", destination: "/legal/regional-privacy", permanent: true },
      { source: "/privacy-choices", destination: "/privacy/choices", permanent: true },
      // The real blog (docs/Noxtill Header Build/Blog*.dc.html) replaced the placeholder resources page.
      { source: "/resources/blog", destination: "/blog", permanent: true },
      // One canonical auth URL: /login. /signin was a temporary 307;
      // made permanent (308) 16 Nov 2026 — same for /platform/finance,
      // which permanently lives at /platform/finance-accounting.
      { source: "/signin", destination: "/login", permanent: true },
      {
        source: "/platform/finance",
        destination: "/platform/finance-accounting",
        permanent: true,
      },
      // The marketing header/pages (docs/Noxtill Header Build) link to their own URL scheme. Where an
      // equivalent page already exists, send visitors there. Permanent (308): owner confirmed 308 for
      // all permanent redirects 24 Nov 2026 (Gate C); these 12 aliases have permanent homes.
      // Destinations were checked to exist.
      ...(
        [
          ["/demo", "/book-a-demo"],
          ["/sign-up", "/signup"],
          ["/resources/guides/all-in-one-business-software", "/blog/all-in-one-business-software-small-business"],
          ["/resources/guides/move-to-noxtill-in-2-weeks", "/guides/move-to-noxtill-in-2-weeks"],
          ["/resources/guides/set-up-online-booking", "/guides/set-up-online-booking"],
          ["/resources/guides/small-business-inventory-management", "/guides/inventory-management"],
          ["/resources/guides/ai-assistant-for-small-business", "/guides/ai-assistant"],
          ["/legal/messaging-compliance", "/legal/messaging-consent"],
          ["/legal/aup", "/legal/acceptable-use"],
          ["/book-demo", "/book-a-demo"],
          ["/contact-sales", "/contact"],
          ["/security", "/trust/security"],
          ["/ai-transparency", "/legal/ai-transparency"],
          ["/platform/modules", "/platform"],
          ["/platform/branches", "/solutions/run-several-locations"],
          ["/nightly-close/sample-report", "/nightly-close"],
          ["/business-health-check", "/tools/business-health-score"],
          ["/solutions/fast-sale", "/platform/fast-sale"],
          ["/ai/phone-receptionist/how-it-works", "/ai/phone-receptionist"],
          ["/industries", "/solutions"],
        ] as const
      ).map(([source, destination]) => ({ source, destination, permanent: true })),
      // Dead sub-page URLs (Moz 4xx, Phase 1 crawl): the parent pages link to
      // sub-pages that were never built. Permanent (308) to the parent page;
      // the linking anchors in the parent design JSONs were repointed too.
      { source: "/features/video-meetings/how-it-works", destination: "/features/video-meetings", statusCode: 308 },
      { source: "/features/video-meetings/overview", destination: "/features/video-meetings", statusCode: 308 },
      { source: "/features/audio-conference-calls/overview", destination: "/features/audio-conference-calls", statusCode: 308 },
      { source: "/features/audio-conference-calls/schedule", destination: "/features/audio-conference-calls", statusCode: 308 },
      { source: "/features/screen-sharing/how-it-works", destination: "/features/screen-sharing", statusCode: 308 },
      { source: "/features/screen-sharing/video", destination: "/features/screen-sharing", statusCode: 308 },
      { source: "/features/instagram-messenger-inbox", destination: "/features/instagram-messenger", statusCode: 308 },
      // (Gate B, snap-audit-e: /features/rescheduling itself now 308s to /platform/bookings, so point here directly — no chains.)
      { source: "/features/appointment-rescheduling", destination: "/platform/bookings", statusCode: 308 },
      // Gate B (decided 24 Nov 2026): /features/follow-ups-reminders is canonical;
      // the twin slug redirects to it permanently (308).
      { source: "/features/follow-ups-and-reminders", destination: "/features/follow-ups-reminders", statusCode: 308 },
      // Gate B (decided 24 Nov 2026, SEO audit keep-table; snap-audit-e): duplicate
      // page families consolidated — each twin 308s to its kept page. Destinations
      // are live routes, never another redirect source (no chains).
      // AI receptionist — keep /ai/phone-receptionist
      { source: "/product/ai-receptionist", destination: "/ai/phone-receptionist", statusCode: 308 },
      { source: "/features/ai-receptionist", destination: "/ai/phone-receptionist", statusCode: 308 },
      { source: "/agents/phone-receptionist", destination: "/ai/phone-receptionist", statusCode: 308 },
      // Appointment booking — keep /platform/bookings
      { source: "/product/bookings", destination: "/platform/bookings", statusCode: 308 },
      { source: "/features/appointment-calendar", destination: "/platform/bookings", statusCode: 308 },
      { source: "/features/booking-management", destination: "/platform/bookings", statusCode: 308 },
      { source: "/features/online-booking", destination: "/platform/bookings", statusCode: 308 },
      { source: "/features/rescheduling", destination: "/platform/bookings", statusCode: 308 },
      { source: "/features/service-calendar", destination: "/platform/bookings", statusCode: 308 },
      { source: "/features/technician-scheduling", destination: "/platform/bookings", statusCode: 308 },
      // Business health check — keep /tools/business-health-score
      { source: "/product/health-score", destination: "/tools/business-health-score", statusCode: 308 },
      { source: "/tools/business-health-check", destination: "/tools/business-health-score", statusCode: 308 },
      // Reviews — keep /platform/reviews-reputation
      { source: "/product/reviews", destination: "/platform/reviews-reputation", statusCode: 308 },
      { source: "/features/review-management", destination: "/platform/reviews-reputation", statusCode: 308 },
      { source: "/solutions/collect-more-reviews", destination: "/platform/reviews-reputation", statusCode: 308 },
      // Nightly close — keep /nightly-close
      { source: "/product/nightly-close", destination: "/nightly-close", statusCode: 308 },
      // Remaining 02 broken-link destinations (SEO-04), each verified as a
      // functioning live route before redirecting — 308, plan default.
      { source: "/features/ai-insights", destination: "/features/business-brain", statusCode: 308 },
      { source: "/features/ai-phone-operations", destination: "/features/ai-call-answering", statusCode: 308 },
      { source: "/features/customer-segmentation", destination: "/features/segmentation", statusCode: 308 },
      { source: "/features/payments-billing", destination: "/platform/payments-billing", statusCode: 308 },
      { source: "/features/team-assignment-inbox", destination: "/features/team-assignment", statusCode: 308 },
      { source: "/trial", destination: "/signup", statusCode: 308 },
      // snap-audit-f (Workstream F): /tools/ → /free-tools/ merge. These three slugs already
      // exist as interactive workbenches in the registry (/free-tools/*) and /tools/[slug]
      // already redirects them server-side (307 via redirect()); these 308s make the move
      // permanent, per the owner-confirmed 308 convention. The four legacy-only /tools/ pages
      // (business-health-check, business-health-score, no-show-cost-calculator,
      // review-response-generator) have no /free-tools/ equivalent yet and keep serving.
      { source: "/tools/discount-calculator", destination: "/free-tools/discount-calculator", statusCode: 308 },
      { source: "/tools/profit-margin-calculator", destination: "/free-tools/profit-margin-calculator", statusCode: 308 },
      { source: "/tools/qr-code-generator", destination: "/free-tools/qr-code-generator", statusCode: 308 },
      // Round-2 consolidated (25 Nov 2026): Gate B product/agents/features A-M/N-Z + /tools/ merge.
      // All 308 (statusCode: 308); no destination is itself a redirect source (no chains).
      // product:
      // CHAIN-FIX: staged -> /features/ai-powered-insights, itself a redirect source (A-M); final keeper
      { source: "/product/ai-insights", destination: "/features/business-brain", statusCode: 308 },
      // CHAIN-FIX: staged -> /features/ai-powered-insights, itself a redirect source (A-M); final keeper
      { source: "/product/assistant", destination: "/ai/assistant", statusCode: 308 },
      { source: "/features/ai-business-assistant", destination: "/ai/assistant", statusCode: 308 },
      { source: "/agents/business-assistant", destination: "/ai/assistant", statusCode: 308 },
      { source: "/product/catalogue", destination: "/platform/products-services", statusCode: 308 },
      { source: "/product/credit", destination: "/platform/credit", statusCode: 308 },
      { source: "/product/fast-sale", destination: "/platform/fast-sale", statusCode: 308 },
      { source: "/product/inbox", destination: "/platform/unified-inbox", statusCode: 308 },
      { source: "/product/inventory", destination: "/platform/inventory", statusCode: 308 },
      { source: "/product/listings", destination: "/platform/business-listings", statusCode: 308 },
      { source: "/product/marketing", destination: "/platform/marketing-campaigns", statusCode: 308 },
      { source: "/product/multi-location", destination: "/solutions/run-several-locations", statusCode: 308 },
      { source: "/product/orders", destination: "/platform/orders", statusCode: 308 },
      { source: "/product/photo-digitizer", destination: "/ai/photo-digitizer", statusCode: 308 },
      { source: "/product/pnl", destination: "/platform/profit-analytics", statusCode: 308 },
      { source: "/product/reports", destination: "/platform/reports", statusCode: 308 },
      { source: "/product/social", destination: "/platform/social-media", statusCode: 308 },
      { source: "/product/staff", destination: "/platform/staff", statusCode: 308 },
      { source: "/agents/sales-agent", destination: "/features/ai-sales-agent", statusCode: 308 },
      // agents:
      { source: "/agents/booking-agent", destination: "/features/ai-booking-agent", statusCode: 308 },
      { source: "/agents/marketing-agent", destination: "/features/ai-marketing-agent", statusCode: 308 },
      { source: "/agents/seo-agent", destination: "/features/ai-seo-agent", statusCode: 308 },
      { source: "/agents/support-agent", destination: "/features/ai-support-agent", statusCode: 308 },
      // am:
      { source: "/features/ai-agents-workflows", destination: "/ai/agents-workflows", statusCode: 308 },
      { source: "/features/ai-agents-and-workflows", destination: "/ai/agents-workflows", statusCode: 308 },
      { source: "/features/ai-powered-insights", destination: "/features/business-brain", statusCode: 308 },
      { source: "/features/auto-dialer-and-power-dialer", destination: "/features/auto-dialer-power-dialer", statusCode: 308 },
      { source: "/features/call-transfer-and-routing", destination: "/features/call-transfer-routing", statusCode: 308 },
      { source: "/features/instagram-and-messenger", destination: "/features/instagram-messenger", statusCode: 308 },
      { source: "/features/ivr-and-call-menus", destination: "/features/ivr-call-menus", statusCode: 308 },
      { source: "/features/loyalty-and-memberships", destination: "/features/loyalty-memberships", statusCode: 308 },
      // nz:
      { source: "/features/quick-checkout", destination: "/platform/fast-sale", statusCode: 308 },
      { source: "/features/receipt-and-invoice-scan", destination: "/features/receipt-invoice-scan", statusCode: 308 },
      { source: "/features/review-and-approve-data", destination: "/features/review-approve-data", statusCode: 308 },
      { source: "/features/triggers-and-actions", destination: "/features/triggers-actions", statusCode: 308 },
      { source: "/features/work-orders", destination: "/platform/field-service", statusCode: 308 },
      // tools:
      { source: "/tools", destination: "/free-tools", statusCode: 308 },
      { source: "/tools/break-even-calculator", destination: "/free-tools/break-even-calculator", statusCode: 308 },
      { source: "/tools/invoice-generator", destination: "/free-tools/invoice-generator", statusCode: 308 },
      { source: "/tools/google-review-link-generator", destination: "/free-tools/google-review-link-generator", statusCode: 308 },
      { source: "/tools/whatsapp-link-generator", destination: "/free-tools/whatsapp-link-generator", statusCode: 308 },
      { source: "/tools/utm-campaign-link-builder", destination: "/free-tools/utm-campaign-link-builder", statusCode: 308 },
      { source: "/tools/email-signature-generator", destination: "/free-tools/email-signature-generator", statusCode: 308 },
      { source: "/tools/missed-call-revenue-calculator", destination: "/free-tools/missed-call-revenue-calculator", statusCode: 308 },
    ];
  },
  async rewrites() {
    const backendUrl =
      process.env.INTERNAL_BACKEND_URL ||
      process.env.NEXT_PUBLIC_API_URL ||
      // Local backend/.env uses PORT=5001. On macOS, port 5000 is commonly
      // occupied by ControlCenter and returns a misleading 403 Forbidden.
      "http://127.0.0.1:5001";

    // Normalize backend base URL by stripping trailing /api or /api/v1 if present
    const cleanBackendUrl = backendUrl.replace(/\/api(\/v1)?\/?$/, "");

    return [
      {
        source: "/api/:path*",
        destination: `${cleanBackendUrl}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
