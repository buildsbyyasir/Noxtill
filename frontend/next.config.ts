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
      { source: "/features/ai-insights", destination: "/features/ai-powered-insights", statusCode: 308 },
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
    ];
  },
  async rewrites() {
    const backendUrl =
      process.env.INTERNAL_BACKEND_URL ||
      process.env.NEXT_PUBLIC_API_URL ||
      "http://127.0.0.1:5000";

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
