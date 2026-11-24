import type { MetadataRoute } from "next";
import { PUBLIC_PAGES, SITE_URL } from "@/lib/seo/site";

/**
 * Dynamic XML sitemap for Noxtill (App Router).
 * Drop-in: app/sitemap.ts — replaces the static sitemap.xml
 * (243 URLs, last modified 7 Nov 2026, many lastmod dates stale at
 * 2026-10-10). Next.js serves this at /sitemap.xml.
 *
 * Single source of truth: lib/seo/site.ts PUBLIC_PAGES, copied from
 * the live sitemap 16 Nov 2026. To add a page, add it there; to remove
 * one, remove it there AND check that no internal link still points
 * to it (a sitemap removal alone does not fix a broken link).
 *
 * Rules enforced here:
 *  - only canonical, indexable public pages (no /login, /signin,
 *    /app, /api, /admin — they are not in PUBLIC_PAGES at all);
 *  - absolute https URLs, no trailing slash (except root), no query;
 *  - lastModified is the page's real content-change date from the
 *    registry — update it when content changes, not on every deploy.
 *
 * If the public page count ever exceeds ~40,000 URLs, split into a
 * sitemap index (app/sitemap.ts can return an index instead). At 243
 * URLs a single sitemap is correct.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  return PUBLIC_PAGES.map((page) => ({
    url: `${SITE_URL}${page.path === "/" ? "" : page.path}`,
    lastModified: new Date(page.lastModified),
    changeFrequency: page.changeFrequency,
    priority: page.priority,
  }));
}
