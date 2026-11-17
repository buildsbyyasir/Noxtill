import type { NextConfig } from "next";

const nextConfig: NextConfig = {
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
    formats: ["image/avif", "image/webp"],
  },
  async headers() {
    // Spec §7.4: the reset page never leaks its URL (token) through the Referer header.
    return [
      // Site-wide baseline security headers (no CSP here: it needs a per-script audit).
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=(self)" },
        ],
      },
      // Static brand/marketing assets are safe to cache for a day.
      { source: "/brand/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }] },
      { source: "/reset-password", headers: [{ key: "Referrer-Policy", value: "no-referrer" }] },
    ];
  },
  async redirects() {
    return [
      // One canonical host: www.noxtill.com → noxtill.com (301), path and query kept.
      {
        source: "/:path*",
        has: [{ type: "host", value: "www.noxtill.com" }],
        destination: "https://noxtill.com/:path*",
        statusCode: 301,
      },
      // /legal was a second copy of the Legal & Trust Center; /trust is its one URL (the /legal/* documents stay).
      { source: "/legal", destination: "/trust", statusCode: 301 },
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
      // The marketing header/pages (docs/Noxtill Header Build) link to their own URL scheme. Where an
      // equivalent page already exists, send visitors there (temporary: these URLs may get their own
      // pages). Destinations were checked to exist.
      // Permanent: /login is the canonical auth URL; Finance moved to finance-accounting.
      { source: "/signin", destination: "/login", permanent: true },
      { source: "/platform/finance", destination: "/platform/finance-accounting", permanent: true },
      ...(
        [
          ["/demo", "/book-a-demo"],
          ["/contact-sales", "/contact"],
          ["/security", "/trust/security"],
          ["/ai-transparency", "/legal/ai-transparency"],
          ["/platform/modules", "/platform"],
          ["/platform/branches", "/solutions/run-several-locations"],
          ["/nightly-close/sample-report", "/nightly-close"],
          ["/business-health-check", "/tools/business-health-check"],
          ["/solutions/fast-sale", "/platform/fast-sale"],
          ["/ai/phone-receptionist/how-it-works", "/ai/phone-receptionist"],
          ["/industries", "/solutions"],
        ] as const
      ).map(([source, destination]) => ({ source, destination, permanent: false })),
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
