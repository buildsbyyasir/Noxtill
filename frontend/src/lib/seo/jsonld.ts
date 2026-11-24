import { SITE_URL } from "./site";

/**
 * Structured data builders for Noxtill.
 * Drop-in: lib/seo/jsonld.ts — pure functions, no React needed.
 * Render with components/seo/JsonLd.tsx (<script type="application/ld+json">).
 *
 * Rules (do not break these):
 *  - Only describe things that are true and visible on the page.
 *  - NO AggregateRating / Review: the only verified third-party scores
 *    are SourceForge 5.0/5 and SaaSworthy 76% (Nov 2026), and neither
 *    is a schema.org AggregateRating collected on noxtill.com. Adding
 *    a rating from page demo data (e.g. the 4.8 / 1,274 reviews shown
 *    on /platform/reviews-reputation) would be fake structured data.
 *  - Prices: only the verified live plan prices. Re-verify on
 *    https://noxtill.com/pricing before every deploy that touches this
 *    file — Starter $29/mo yearly, Growth $59, Professional $119,
 *    Business $239 (verified 6–10 Nov 2026). If pricing changes,
 *    update here AND on the pricing page together.
 *  - Use stable @id values (…/#organization, …/#website) so every
 *    page's graph links to the same entities.
 */

export function organizationJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": `${SITE_URL}/#organization`,
    name: "Noxtill",
    legalName: "Noxtill LLC",
    url: SITE_URL,
    description:
      "Noxtill is AI-powered business management software that connects sales, customers, bookings, payments, inventory, staff, marketing and daily operations in one system.",
    // Add sameAs ONLY for profiles that exist and are owned by Noxtill.
    // Do not guess social URLs. Fill these in when confirmed:
    // sameAs: ["https://www.facebook.com/noxtill", ...],
  };
}

export function websiteJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${SITE_URL}/#website`,
    url: SITE_URL,
    name: "Noxtill",
    inLanguage: "en",
    publisher: { "@id": `${SITE_URL}/#organization` },
    // No SearchAction: noxtill.com has no public site-search endpoint
    // that returns a results page. Do not add one until it exists.
  };
}

export function softwareApplicationJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    "@id": `${SITE_URL}/pricing#software`,
    name: "Noxtill",
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    url: SITE_URL,
    description:
      "AI-powered business management software: CRM, POS, bookings, inventory, finance, inbox, reviews and AI workflows in one system.",
    offers: {
      "@type": "AggregateOffer",
      priceCurrency: "USD",
      lowPrice: "29",
      highPrice: "239",
      offerCount: "4",
      offers: [
        {
          "@type": "Offer",
          name: "Starter",
          price: "29",
          priceCurrency: "USD",
          description: "Starter plan, billed yearly, per month.",
        },
        {
          "@type": "Offer",
          name: "Growth",
          price: "59",
          priceCurrency: "USD",
          description: "Growth plan, billed yearly, per month.",
        },
        {
          "@type": "Offer",
          name: "Professional",
          price: "119",
          priceCurrency: "USD",
          description: "Professional plan, billed yearly, per month.",
        },
        {
          "@type": "Offer",
          name: "Business",
          price: "239",
          priceCurrency: "USD",
          description: "Business plan, billed yearly, per month.",
        },
      ],
    },
  };
}

export interface BreadcrumbItem {
  name: string;
  path: string;
}

/** BreadcrumbList for any page below the homepage. Homepage gets none. */
export function breadcrumbJsonLd(items: BreadcrumbItem[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: item.name,
      item: `${SITE_URL}${item.path === "/" ? "" : item.path}`,
    })),
  };
}

/** Convenience: crumbs from a path, e.g. /platform/crm. */
export function crumbsForPath(path: string, labels: Record<string, string>): BreadcrumbItem[] {
  const crumbs: BreadcrumbItem[] = [{ name: "Home", path: "/" }];
  const parts = path.split("/").filter(Boolean);
  let acc = "";
  for (const part of parts) {
    acc += `/${part}`;
    crumbs.push({
      name:
        labels[acc] ??
        part.split("-").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" "),
      path: acc,
    });
  }
  return crumbs;
}

/** Full homepage graph: Organization + WebSite + WebPage (+ SoftwareApplication on /pricing only). */
export function homepageGraph() {
  return {
    "@context": "https://schema.org",
    "@graph": [
      organizationJsonLd(),
      websiteJsonLd(),
      {
        "@type": "WebPage",
        "@id": `${SITE_URL}/#webpage`,
        url: SITE_URL,
        name: "AI Business Management Software for Small Business | Noxtill",
        description:
          "Run sales, customers, bookings, inventory, payments, marketing, staff and AI workflows in one connected business management platform with Noxtill.",
        inLanguage: "en",
        isPartOf: { "@id": `${SITE_URL}/#website` },
        about: { "@id": `${SITE_URL}/#organization` },
      },
    ],
  };
}
