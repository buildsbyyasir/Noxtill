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
 *  - One graph per page: homepageGraph() is the homepage's ONLY graph.
 *    home.json still carries its own head.jsonLd block with a second
 *    Organization — that block must be removed by the home.json owner
 *    (or this JsonLd render dropped) so the homepage emits exactly one
 *    Organization; until then the page emits both.
 */

// Canonical logo URL: the logo rendered by the site-wide header
// (SiteHeader -> header.json: /marketing/hb/assets/noxtill-logo.png).
export const LOGO_URL = `${SITE_URL}/marketing/hb/assets/noxtill-logo.png`;

export function organizationJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": `${SITE_URL}/#organization`,
    name: "Noxtill",
    legalName: "Noxtill LLC",
    url: SITE_URL,
    logo: LOGO_URL,
    slogan: "AI-Powered Business Operating System",
    description:
      "Noxtill is AI-powered business management software that connects sales, customers, bookings, payments, inventory, staff, marketing and daily operations in one system.",
    // knowsAbout: the homepage's own list, with the banned phrase
    // replaced by "CRM software" (SEO-15).
    knowsAbout: [
      "Business management software",
      "CRM software",
      "Appointment scheduling",
      "Point of sale",
      "Inventory management",
      "AI phone receptionist",
      "Workflow automation",
      "Review management",
      "Local SEO",
      "Multi-location management",
    ],
    // sameAs: profiles the homepage itself already asserts. Add a
    // social profile here only when it exists and is owned by Noxtill.
    sameAs: [
      "https://www.trustindex.io/reviews/noxtill.com",
      "https://sourceforge.net/software/product/Noxtill/",
      "https://slashdot.org/software/p/Noxtill/",
    ],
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

/**
 * WebPage template (SEO-15): every indexable page type gets a WebPage
 * node — name/description are the page's real title/description, the
 * URL is the served (no-slash) URL. `path` is the page path without a
 * trailing slash ("/" for the homepage).
 */
export function webPageJsonLd(input: { path: string; name: string; description: string }) {
  const url = input.path === "/" ? SITE_URL : `${SITE_URL}${input.path}`;
  return {
    "@type": "WebPage",
    "@id": `${url}/#webpage`,
    url,
    name: input.name,
    description: input.description,
    inLanguage: "en",
    isPartOf: { "@id": `${SITE_URL}/#website` },
    about: { "@id": `${SITE_URL}/#organization` },
  };
}

/**
 * Per-page-type graph template (SEO-15): WebPage + BreadcrumbList, with
 * an optional SoftwareApplication (module pages: /ai/*, /platform/*,
 * /product/* kept pages — featureList limited to that module's real
 * features, never the homepage's full list) and an optional FAQPage
 * (only the Q&As already printed on the page). No AggregateRating,
 * no Review, no invented prices or counts.
 */
export function pageGraph(input: {
  path: string;
  name: string;
  description: string;
  crumbs: BreadcrumbItem[];
  softwareApplication?: Record<string, unknown>;
  faqPage?: Record<string, unknown>;
}) {
  const graph: Record<string, unknown>[] = [
    webPageJsonLd({ path: input.path, name: input.name, description: input.description }),
    breadcrumbJsonLd(input.crumbs),
  ];
  if (input.softwareApplication) graph.push(input.softwareApplication);
  if (input.faqPage) graph.push(input.faqPage);
  return {
    "@context": "https://schema.org",
    "@graph": graph,
  };
}

/**
 * The homepage's 8 real Q&As, verbatim from the FAQ section printed on
 * the homepage (home.json head.jsonLd FAQPage, branch tip). Update here
 * ONLY when the printed questions or answers change.
 */
export const HOMEPAGE_FAQ = [
    {
      "@type": "Question",
      name: "What is Noxtill?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Noxtill is an AI-powered business operating system. It connects sales, customers, bookings, payments, inventory, staff, marketing and communication in one place, so every part of your business works from the same record.",
      },
    },
    {
      "@type": "Question",
      name: "What type of businesses is Noxtill for?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Any type of business. Noxtill works for service, retail and field businesses of every kind, from salons and clinics to restaurants, shops, contractors and multi-location teams.",
      },
    },
    {
      "@type": "Question",
      name: "Can I use only the features I need?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Yes. Start with the modules you need today and turn on more as your business grows. Everything stays connected as you add them.",
      },
    },
    {
      "@type": "Question",
      name: "Can Noxtill replace my current business tools?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Many businesses use Noxtill to bring separate tools for sales, bookings, customers and payments into one system. Where you want to keep a tool, Noxtill can connect to it through integrations.",
      },
    },
    {
      "@type": "Question",
      name: "How does Noxtill AI work?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Noxtill AI works on your connected business data to answer questions, draft replies, surface insights and assist with workflows. Consequential actions can require human approval, and activity is recorded in an audit trail.",
      },
    },
    {
      "@type": "Question",
      name: "Can Noxtill work with WhatsApp?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Yes. WhatsApp conversations can appear in the Unified Inbox, and Nightly Close can be delivered to WhatsApp when configured.",
      },
    },
    {
      "@type": "Question",
      name: "Does Noxtill support multiple locations?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Yes. Branches, location-level permissions and location reporting let you run several sites from one account.",
      },
    },
    {
      "@type": "Question",
      name: "Is there a free trial?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Yes. Noxtill offers a 14-day free trial with no card required.",
      },
    },
];

export function faqPageJsonLd() {
  return {
    "@type": "FAQPage",
    "@id": `${SITE_URL}/#faq`,
    isPartOf: { "@id": `${SITE_URL}/#webpage` },
    mainEntity: HOMEPAGE_FAQ,
  };
}

/**
 * The 13 AI products listed on the homepage, verbatim from the
 * homepage's own ItemList (home.json head.jsonLd, branch tip). URLs are
 * the served (no-slash) URLs.
 */
export const HOMEPAGE_AI_PRODUCTS = [
    { "@type": "ListItem", position: 1, name: "AI Assistant", url: "https://noxtill.com/ai/assistant" },
    { "@type": "ListItem", position: 2, name: "AI Phone Receptionist", url: "https://noxtill.com/ai/phone-receptionist" },
    { "@type": "ListItem", position: 3, name: "AI Photo Digitizer", url: "https://noxtill.com/ai/photo-digitizer" },
    { "@type": "ListItem", position: 4, name: "Business Intelligence", url: "https://noxtill.com/ai/business-intelligence" },
    { "@type": "ListItem", position: 5, name: "SEO Autopilot", url: "https://noxtill.com/ai/seo-autopilot" },
    { "@type": "ListItem", position: 6, name: "Autonomous Commerce", url: "https://noxtill.com/ai/autonomous-commerce" },
    { "@type": "ListItem", position: 7, name: "AI Reply Drafting", url: "https://noxtill.com/ai/reply-drafting" },
    { "@type": "ListItem", position: 8, name: "AI Agents & Workflows", url: "https://noxtill.com/ai/agents-workflows" },
    { "@type": "ListItem", position: 9, name: "AI-Powered Insights", url: "https://noxtill.com/ai/insights-recommendations" },
    { "@type": "ListItem", position: 10, name: "Opportunity Radar", url: "https://noxtill.com/features/opportunity-radar" },
    { "@type": "ListItem", position: 11, name: "Business Simulator", url: "https://noxtill.com/features/business-simulator" },
    { "@type": "ListItem", position: 12, name: "Digital Twin", url: "https://noxtill.com/features/digital-twin" },
    { "@type": "ListItem", position: 13, name: "Intelligence Alerts", url: "https://noxtill.com/features/intelligence-alerts" },
];

export function aiProductsItemListJsonLd() {
  return {
    "@type": "ItemList",
    "@id": `${SITE_URL}/#ai-products`,
    name: "Noxtill AI products and capabilities",
    itemListOrder: "https://schema.org/ItemListOrderAscending",
    numberOfItems: HOMEPAGE_AI_PRODUCTS.length,
    itemListElement: HOMEPAGE_AI_PRODUCTS,
  };
}

/**
 * Full homepage graph — the single @graph for https://noxtill.com:
 * one Organization, one WebSite, one WebPage, one SoftwareApplication,
 * one FAQPage (the 8 Q&As printed on the page), one ItemList of the
 * 13 AI products. Rendered by app/page.tsx via <JsonLd>.
 */
export function homepageGraph() {
  return {
    "@context": "https://schema.org",
    "@graph": [
      organizationJsonLd(),
      websiteJsonLd(),
      webPageJsonLd({
        path: "/",
        name: "AI Business Management Software | Noxtill",
        description:
          "Run sales, customers, bookings, inventory, payments, marketing, staff and AI workflows in one connected business management platform with Noxtill.",
      }),
      softwareApplicationJsonLd(),
      faqPageJsonLd(),
      aiProductsItemListJsonLd(),
    ],
  };
}
