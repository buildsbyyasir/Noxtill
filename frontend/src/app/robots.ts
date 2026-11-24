import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo/site";

/**
 * Production robots.txt for Noxtill (App Router).
 * Drop-in: app/robots.ts — replaces a static public/robots.txt.
 * Next.js serves this at /robots.txt.
 *
 * Rules mirror the live robots.txt verified 16 Nov 2026, plus:
 *  - /signin, /forgot-password, /reset-password, /verify (auth, were missing)
 *  - /*?* query-string variants of private surfaces are covered by the
 *    path rules; do not add a blanket "Disallow: /*?*" — it would block
 *    legitimate ?utm / ?ref tracking URLs from being crawled with params.
 *
 * NOTE: robots.txt Disallow does NOT de-index a URL. Auth/app pages
 * must ALSO send noindex (see lib/seo/metadata.ts + root layout).
 * Do not publish a public page under /reviews*, /bookings*, /finance*
 * etc. without updating this file — those prefixes are app surfaces.
 */
export default function robots(): MetadataRoute.Robots {
  const disallow = [
    "/app/",
    "/api/",
    "/admin/",
    "/login",
    "/signin",
    "/signup",
    "/forgot-password",
    "/reset-password",
    "/verify",
    "/setup",
    "/dashboard",
    "/orders",
    "/sales",
    "/products",
    "/inventory",
    "/customers",
    "/credit",
    "/marketing",
    "/assistant",
    "/social",
    "/advertising",
    "/competitive",
    "/deliveries",
    "/expenses",
    "/business-brain",
    "/unified-inbox",
    "/bookings",
    "/staff",
    "/branches",
    "/reviews",
    "/profit",
    "/integrations",
    "/listings",
    "/receptionist",
    "/digitizer",
    "/reports",
    "/settings",
    "/finance",
    "/payments",
    "/helpdesk",
    "/field-service",
    "/projects",
    "/people",
    "/contracts",
    "/assets-maintenance",
    "/portal/",
    "/pay/",
    "/sign/",
    "/t/",
    "/r/",
    "/rq/",
    "/track/",
    "/unsubscribe",
    // Parameter hygiene (SEO-01): print/module/tab variants of public
    // pages are duplicates of the clean URL — keep them out of the crawl.
    "/*?print=",
    "/*?module=",
    "/*?tab=",
  ];

  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow,
      },
      // AI crawlers: allow the public marketing site, same as above.
      // If Noxtill later decides to block AI training crawlers, add
      // explicit rules for GPTBot / CCBot / anthropic-ai here — do not
      // guess; that is a business decision, not a default.
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    // No Host: line — it is non-standard in robots.txt (SEO-01).
  };
}
