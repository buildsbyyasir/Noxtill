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
 *    file. Verified 24 Nov 2026 from the repo's own pricing source of
 *    truth (frontend/src/lib/marketing/dc/logic/pp/pricing.js) and the
 *    pricing page's PRICING_JSON_LD, which agree exactly: Starter
 *    $29/mo yearly ($39 month-to-month), Growth $59 ($79), Professional
 *    $119 ($159), Business $239 ($319), Enterprise custom pricing
 *    typically from $799/month, billed yearly. 14-day free trial, no
 *    card required (pricing.js trial.days = 14). If pricing changes,
 *    update here AND pricing.js AND the pricing page together.
 *  - Free trial: there is NO $0 trial Offer. The 14-day free trial (no
 *    card required) is already encoded in FAQPage (homepageGraph below
 *    and the pricing page), not as a price-0 Offer — a $0 Offer
 *    would drag AggregateOffer lowPrice to 0 and imply a free tier
 *    that does not exist. Do not add one.
 *  - Use stable @id values (…/#organization, …/#website) so every
 *    page's graph links to the same entities.
 *  - One graph per page: homepageGraph() is the homepage's ONLY graph.
 *    home.json's own head.jsonLd block was removed (Push 3), so the
 *    homepage now emits exactly one Organization, via this graph.
 *    Re-verified 24 Nov 2026 at branch head d707ae3c (snap-audit-d):
 *    home.json head keys are title/meta/canonical only (no jsonLd),
 *    app/layout.tsx emits no JSON-LD, and every other route emits
 *    exactly one block (DcPage renders one <script> per head.jsonLd
 *    entry and all 208 censused design JSONs have 0 or 1 entries;
 *    bespoke pages render one inline script and no DcPage). The
 *    audit's "graph emitted twice" finding is already fixed on this
 *    branch; no emission point was removed by this snapshot.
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
    // NAP (7 Dec 2026, SEO indexing): mirrors the Organization node
    // already published on /about (lib/marketing/legal/nox.ts).
    // sameAs below is intentionally UNCHANGED (owner decision pending).
    foundingDate: "2026",
    telephone: "+1-808-998-5302",
    address: {
      "@type": "PostalAddress",
      streetAddress: "4539 N 22ND ST STE R",
      addressLocality: "Phoenix",
      addressRegion: "AZ",
      postalCode: "85016",
      addressCountry: "US",
    },
    contactPoint: [
      {
        "@type": "ContactPoint",
        contactType: "customer support",
        email: "support@noxtill.com",
        telephone: "+1-808-998-5302",
      },
      {
        "@type": "ContactPoint",
        contactType: "sales",
        email: "sales@noxtill.com",
      },
      {
        "@type": "ContactPoint",
        contactType: "privacy",
        email: "privacy@noxtill.com",
      },
    ],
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
    // sameAs: ONLY the five profiles the owner verified 24 Nov 2026
    // (correction to snap-audit-d, 24 Nov 2026). Do NOT add anything
    // else without owner verification — sameAs must contain exactly
    // these five URLs.
    // - Facebook: https://www.facebook.com/getnoxtill (Page ID
    //   1271925082681305, Noxtill business portfolio, created 20 Sep 2026).
    // - Instagram: https://www.instagram.com/getnoxtill (Noxtill
    //   business portfolio / Instagram profile "getnoxtill").
    // - X: https://x.com/Getnoxtill (handle @Getnoxtill; Buffer
    //   channel + Day 8 post published to X @Getnoxtill).
    // - Software Advice (AU profile):
    //   http://softwareadvice.com.au/software/697837/Noxtill
    //   NOTE: that AU listing WRONGLY says Noxtill "does not have a
    //   free version and does not offer a free trial" and "Starting
    //   Price: Not provided". Do NOT copy those claims anywhere on
    //   the site — real pricing is Starter $29 / Growth $59 /
    //   Professional $119 / Business $239 / Enterprise from $799,
    //   14-day trial, no card required. Directory-correction item
    //   for the owner; see MANIFEST.
    // - LinkedIn: https://www.linkedin.com/company/getnoxtill —
    //   VERIFIED live 24 Nov 2026 ~11:14 EST: the Day 8 Buffer check
    //   confirmed the published Day 8 post as the most recent post
    //   on that page. NOTE: this is /company/getnoxtill, NOT the
    //   /company/noxtill URL snap-audit-d added on the repo footer's
    //   assertion — that URL is removed; do not re-add it.
    // REMOVED (correction): YouTube https://www.youtube.com/@noxtill
    // — added by snap-audit-d on the repo footer + a live channel
    // page, but the owner verified no Noxtill channel was found in
    // search (it may not exist). Do NOT invent one.
    // Trustindex / SourceForge / Slashdot — kept by snap-audit-d from
    // the pre-existing file, but NOT on the owner's verified list and
    // no direct profile URL was verified for them (Capterra, GetApp,
    // SaaSworthy, Nicheloom likewise unverified). Removed; do not guess.
    // JSON-LD ONLY: the live homepage footer currently has NO social
    // links at all. This sameAs fix does not add social icons to the
    // footer.
    sameAs: [
      "https://www.facebook.com/getnoxtill",
      "https://www.instagram.com/getnoxtill",
      "https://x.com/Getnoxtill",
      "http://softwareadvice.com.au/software/697837/Noxtill",
      "https://www.linkedin.com/company/getnoxtill",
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
    // Offers: the 5 real plans, identical to the pricing page's
    // PRICING_JSON_LD (same @id, same prices) — annual (yearly)
    // per-month price as `price`, month-to-month price as a second
    // UnitPriceSpecification. Enterprise is custom pricing, typically
    // from $799/month billed yearly, so it carries no monthly variant.
    offers: {
      "@type": "AggregateOffer",
      priceCurrency: "USD",
      lowPrice: "29",
      highPrice: "799",
      offerCount: "5",
      offers: [
        {
          "@type": "Offer",
          name: "Starter",
          price: "29.00",
          priceCurrency: "USD",
          description: "For single-location businesses getting organized. $29/mo billed annually ($39 month-to-month).",
          priceSpecification: [
            {
              "@type": "UnitPriceSpecification",
              price: "29.00",
              priceCurrency: "USD",
              unitText: "month",
              name: "Annual billing ($29/mo)",
            },
            {
              "@type": "UnitPriceSpecification",
              price: "39.00",
              priceCurrency: "USD",
              unitText: "month",
              name: "Monthly billing ($39/mo)",
            },
          ],
        },
        {
          "@type": "Offer",
          name: "Growth",
          price: "59.00",
          priceCurrency: "USD",
          description: "For growing businesses that market and message customers. $59/mo billed annually ($79 month-to-month).",
          priceSpecification: [
            {
              "@type": "UnitPriceSpecification",
              price: "59.00",
              priceCurrency: "USD",
              unitText: "month",
              name: "Annual billing ($59/mo)",
            },
            {
              "@type": "UnitPriceSpecification",
              price: "79.00",
              priceCurrency: "USD",
              unitText: "month",
              name: "Monthly billing ($79/mo)",
            },
          ],
        },
        {
          "@type": "Offer",
          name: "Professional",
          price: "119.00",
          priceCurrency: "USD",
          description: "For established businesses running finance, field teams and support. $119/mo billed annually ($159 month-to-month).",
          priceSpecification: [
            {
              "@type": "UnitPriceSpecification",
              price: "119.00",
              priceCurrency: "USD",
              unitText: "month",
              name: "Annual billing ($119/mo)",
            },
            {
              "@type": "UnitPriceSpecification",
              price: "159.00",
              priceCurrency: "USD",
              unitText: "month",
              name: "Monthly billing ($159/mo)",
            },
          ],
        },
        {
          "@type": "Offer",
          name: "Business",
          price: "239.00",
          priceCurrency: "USD",
          description: "The complete 40-module Business OS for multi-location teams. $239/mo billed annually ($319 month-to-month).",
          priceSpecification: [
            {
              "@type": "UnitPriceSpecification",
              price: "239.00",
              priceCurrency: "USD",
              unitText: "month",
              name: "Annual billing ($239/mo)",
            },
            {
              "@type": "UnitPriceSpecification",
              price: "319.00",
              priceCurrency: "USD",
              unitText: "month",
              name: "Monthly billing ($319/mo)",
            },
          ],
        },
        {
          "@type": "Offer",
          name: "Enterprise",
          price: "799.00",
          priceCurrency: "USD",
          description: "For franchises, multi-brand groups and large teams that need a dedicated team. Custom pricing from ~$799/month.",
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
 * the homepage. Update here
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
 * homepage's own ItemList. URLs are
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
        name: "AI Business Operating System for Growing Firms | Noxtill",
        description:
          "Run sales, customers, bookings, inventory, payments, marketing, staff and AI workflows in one connected business operating system from Noxtill. Try free.",
      }),
      softwareApplicationJsonLd(),
      faqPageJsonLd(),
      aiProductsItemListJsonLd(),
    ],
  };
}
