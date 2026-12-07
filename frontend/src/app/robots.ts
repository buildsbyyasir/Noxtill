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
 *
 * SEO-01 (24 Nov 2026, snap-audit-a): the bare prefix "Disallow:
 * /integrations" also blocked the public page /integrations-directory
 * (robots prefix matching; verified: it is the ONLY sitemap path hit by
 * any rule below — checked all 260 PUBLIC_PAGES paths). First fixed
 * with an explicit "Allow: /integrations-directory" (longest matching
 * rule wins), then narrowed properly on 7 Dec 2026 (SEO indexing):
 * "Disallow: /integrations" became "Disallow: /integrations/" +
 * "Disallow: /integrations$", which block the app route and its
 * children without matching /integrations-directory. The Allow line
 * is retained as belt-and-braces; it is now redundant, not load-bearing.
 *
 * Narrowing (same change): every other bare app prefix below maps to a
 * real (app) route directory WITH sub-routes at branch head d707ae3c
 * (bookings, dashboard, integrations, marketing, reviews, sales,
 * settings, staff, orders, products, inventory, customers, credit,
 * payments, reports, finance, helpdesk, field-service, projects,
 * people, contracts, assets-maintenance, branches, profit, listings,
 * receptionist, digitizer, deliveries, business-brain, unified-inbox
 * — each verified with child routes), so a "$" form would unblock
 * real app sub-routes and a trailing-"/" form would unblock the app
 * route's own home URL. They stay bare prefixes deliberately.
 * The one verified leaf, /expenses (page.tsx + layout.tsx, zero child
 * routes at head), is narrowed to "/expenses$"; /integrations is
 * narrowed to "/integrations/" + "/integrations$" (7 Dec 2026, SEO
 * indexing) -- the trailing-slash rule still blocks its sub-routes.
 * Auth leaves (/login,
 * /signin, /signup, /forgot-password, /reset-password, /verify,
 * /setup, /unsubscribe) were NOT narrowed: the (auth) listing could
 * not be re-read at head (GitHub API 429, see MANIFEST) — the bare
 * prefix is the safe default and blocks no public page.
 * "/super-admin" is NEW: the top-level route dir exists at head and
 * was not disallowed. It is an admin surface, not a public page.
 */
export default function robots(): MetadataRoute.Robots {
  const disallow = [
    "/app/",
    "/api/",
    "/admin/",
    "/super-admin",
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
    "/expenses$",
    "/business-brain",
    "/unified-inbox",
    "/bookings",
    "/staff",
    "/branches",
    "/reviews",
    "/profit",
    "/integrations/",
    "/integrations$",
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
        allow: ["/", "/integrations-directory"],
        disallow,
      },
      // AI crawlers: allow the public marketing site, same as above.
      // If Noxtill later decides to block AI training crawlers, add
      // explicit rules for GPTBot / CCBot / anthropic-ai here — do not
      // guess; that is a business decision, not a default.
      // Verified live 7 Dec 2026: GPTBot, OAI-SearchBot, PerplexityBot
      // and ChatGPT-User all receive HTTP 200 on / and /robots.txt.
      // Retrieval crawlers are intentionally allowed; training-crawler
      // blocking (if ever wanted) is a separate business decision.
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    // No Host: line — it is non-standard in robots.txt (SEO-01).
  };
}
