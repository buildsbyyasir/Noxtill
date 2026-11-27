import type { Metadata } from "next";
import {
  DEFAULT_OG_IMAGE,
  SITE_LOCALE,
  SITE_NAME,
  SITE_URL,
  canonicalUrl,
  isIndexablePath,
} from "./site";

/**
 * Central metadata builder for Noxtill.
 * Drop-in: lib/seo/metadata.ts
 *
 * Usage in any App Router page:
 *   export const metadata = buildMetadata({ path: "/pricing", title: ..., description: ... });
 *   // or: export const metadata = pageMetadata("/pricing");
 *
 * Rules:
 *  - Every public page gets a unique title + description + canonical.
 *  - Titles: ≤60 chars where possible, "| Noxtill" suffix, no keyword stuffing.
 *  - Descriptions: 120–155 chars, one clear value proposition, no invented
 *    prices / ratings / customer counts.
 *  - Canonical is always absolute https, no trailing slash, no query.
 *  - Non-indexable paths (auth/app) get robots noindex,nofollow even if
 *    a developer accidentally calls buildMetadata for them.
 *  - OG/Twitter default to the page title/description + the shared
 *    1200×630 OG image. Override ogImage only with a real, existing
 *    image at that path — do not point at an image that does not exist.
 *  - No hreflang: there is no localised /gb/ (or other) version yet.
 *    Add alternates.languages only when a real localised URL exists.
 */

export interface PageMetaInput {
  path: string;
  title: string;
  description: string;
  /** "website" (default) or "article" for blog posts. */
  ogType?: "website" | "article";
  ogImage?: string;
  /** ISO date, for blog posts only. */
  publishedTime?: string;
  modifiedTime?: string;
  /** Set true to force noindex even on a public-looking path. */
  noindex?: boolean;
}

export function buildMetadata(input: PageMetaInput): Metadata {
  const indexable = isIndexablePath(input.path) && !input.noindex;
  const canonical = canonicalUrl(input.path);
  const title = input.title.includes(SITE_NAME)
    ? input.title
    : `${input.title} | ${SITE_NAME}`;

  return {
    title,
    description: input.description,
    metadataBase: new URL(SITE_URL),
    alternates: { canonical },
    robots: indexable
      ? {
          index: true,
          follow: true,
          "max-image-preview": "large",
          "max-snippet": -1,
          "max-video-preview": -1,
        }
      : { index: false, follow: false },
    openGraph: {
      title,
      description: input.description,
      url: canonical,
      siteName: SITE_NAME,
      locale: SITE_LOCALE,
      type: input.ogType ?? "website",
      images: [
        {
          url: input.ogImage ?? DEFAULT_OG_IMAGE,
          width: 1200,
          height: 630,
          alt: "Noxtill — AI-Powered Business Operating System",
        },
      ],
      ...(input.publishedTime
        ? { publishedTime: input.publishedTime }
        : {}),
      ...(input.modifiedTime ? { modifiedTime: input.modifiedTime } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title,
      description: input.description,
      images: [input.ogImage ?? DEFAULT_OG_IMAGE],
    },
  };
}

/**
 * Page registry — unique title + description for the pages that matter
 * most. Titles/descriptions for the homepage, pricing and CRM are the
 * live ones verified 16 Nov 2026 (kept verbatim). The rest are written
 * from the verified live page titles / H1s (9–13 Nov 2026) and the
 * page's own lead copy — no invented prices, ratings, or customer
 * numbers. Prices shown are only the verified live plan prices
 * (Starter $29/mo yearly, Growth $59, Professional $119, Business $239).
 *
 * Pages NOT in this map fall back to a slug-derived title in
 * pageMetadata() — that is a safety net, not a substitute for writing
 * real metadata. Every /features/*, /product/*, /industries/* and
 * /legal/* page still needs a human-written title/description before
 * it is relied on; see VALIDATION_REPORT.md §3.
 */
export const PAGE_META: Record<string, { title: string; description: string }> = {
  "/": {
    title: "AI Business Management Software for Small Business | Noxtill",
    description:
      "Run sales, customers, bookings, inventory, payments, marketing, staff and AI workflows in one connected business management platform with Noxtill.",
  },
  "/pricing": {
    title: "Noxtill Pricing — Business Management Software Plans",
    description:
      "Simple, transparent pricing for Noxtill. Starter $29/mo, Growth $59/mo, Professional $119/mo, Business $239/mo. 14-day free trial, no card required.",
  },
  "/about": {
    title: "About Noxtill — AI Business Management Software",
    description:
      "Noxtill connects sales, customers, bookings, payments, inventory, staff and marketing in one AI-powered system for small businesses.",
  },
  "/contact": {
    title: "Contact Noxtill — Talk to Our Team",
    description:
      "Questions about Noxtill pricing, features or getting started? Contact the Noxtill team and we will help you choose the right plan.",
  },
  "/features": {
    title: "Noxtill Features — One System for Your Whole Business",
    description:
      "Explore Noxtill features: CRM, POS, bookings, inventory, finance, inbox, reviews, AI agents and more — all connected in one platform.",
  },
  "/platform": {
    title: "The Noxtill Platform — Sales, CRM, Bookings & AI in One Place",
    description:
      "See the Noxtill platform: fast sale, CRM, bookings, inventory, finance, unified inbox and AI — one customer record the whole business can read.",
  },
  "/platform/crm": {
    title: "CRM Software & Customer Management — Noxtill",
    description:
      "AI-powered CRM from Noxtill: one customer record with purchases, bookings, messages, credit balance, notes and segments, shared by every module.",
  },
  "/platform/fast-sale": {
    title: "Fast Sale — Point of Sale Built for Speed | Noxtill",
    description:
      "Sell faster with Noxtill Fast Sale: a modern point of sale built for speed, accuracy and happy customers, connected to inventory and CRM.",
  },
  "/platform/unified-inbox": {
    title: "Unified Inbox — All Conversations. One Inbox. | Noxtill",
    description:
      "All conversations, one inbox: WhatsApp, Instagram, Facebook, email, SMS and more in Noxtill Unified Inbox, with AI-drafted replies.",
  },
  "/platform/bookings": {
    title: "Online Bookings & Appointment Scheduling | Noxtill",
    description:
      "Simple booking, powerful results: online bookings, schedule management and automatic reminders with Noxtill Bookings.",
  },
  "/platform/inventory": {
    title: "Inventory — Real-Time Stock Tracking | Noxtill",
    description:
      "Right stock, right time, more profit: real-time stock tracking, low-stock alerts and reorder points with Noxtill Inventory.",
  },
  "/platform/finance-accounting": {
    title: "Finance & Accounting Software for Growing Businesses | Noxtill",
    description:
      "Your business numbers, finally in one place: income, expenses, profit, invoicing and reporting with Noxtill Finance.",
  },
  "/platform/reviews-reputation": {
    title: "Reviews & Reputation — Build Trust, Grow | Noxtill",
    description:
      "Build trust, grow your business, one review at a time: review requests, monitoring and AI-drafted replies with Noxtill.",
  },
  "/platform/field-service": {
    title: "Field Service Software — Jobs, Dispatch & Tracking | Noxtill",
    description:
      "Run field service in Noxtill: work orders, dispatch, technician scheduling and job tracking in one connected system.",
  },
  "/ai/phone-receptionist": {
    title: "Noxtill AI Phone Receptionist — Your Always-On Team Member",
    description:
      "Your always-on team member: Noxtill AI Phone Receptionist answers, books and helps 24/7, so you never miss a call.",
  },
  "/ai/assistant": {
    title: "Noxtill Business Assistant — Ask Your Business a Question",
    description:
      "Ask your business a question: Noxtill Business Assistant answers from sales, customers, bookings, inventory and profit.",
  },
  "/ai/photo-digitizer": {
    title: "Noxtill Photo Digitizer — Paper Records to Business Data",
    description:
      "Your business data may already be sitting on paper: digitise receipts, ledgers and price lists with Noxtill Photo Digitizer.",
  },
  "/ai/business-intelligence": {
    title: "Business Intelligence & Analytics Software | Noxtill",
    description:
      "Turn your business data into clear decisions with Noxtill Business Intelligence: live dashboards, custom reports and drill-downs.",
  },
  "/ai/seo-autopilot": {
    title: "SEO Autopilot: Automated SEO for Your Website | Noxtill",
    description:
      "Get found online automatically: Noxtill SEO Autopilot monitors your website, fixes technical issues and suggests improvements.",
  },
  "/ai/autonomous-commerce": {
    title: "Autonomous Commerce: AI for Online Stores | Noxtill",
    description:
      "Your online business, on autopilot: products, pricing, inventory and marketing within rules you set, with Noxtill Autonomous Commerce.",
  },
  "/ai/reply-drafting": {
    title: "AI Reply Drafting — Drafted for You, Sent by You | Noxtill",
    description:
      "Replies drafted for you, sent by you: Noxtill AI Reply Drafting works with your inbox. Nothing goes out without a person.",
  },
  "/ai/agents-workflows": {
    title: "AI Agents & Workflows — Done With Your Approval | Noxtill",
    description:
      "Multi-step work, done with your approval: Noxtill AI Agents & Workflows handle triggers, AI steps and approvals where it matters.",
  },
  "/ai/insights-recommendations": {
    title: "Noxtill AI Insights — Business Data into Clear Decisions",
    description:
      "Turn your business data into clear decisions: sales, customers, bookings, inventory and profit with Noxtill AI Insights.",
  },
  "/features/loyalty-memberships": {
    title: "Loyalty & Memberships — Keep Customers Coming Back | Noxtill",
    description:
      "Reward repeat customers with Noxtill Loyalty & Memberships, connected to your CRM, sales and bookings in one system.",
  },
  "/features/business-brain": {
    title: "Business Brain — Your Business, Understood | Noxtill",
    description:
      "Noxtill Business Brain brings your sales, customers and operations together so you can see what is really happening.",
  },
  "/features/business-simulator": {
    title: "Business Simulator — Test Decisions Before You Make Them | Noxtill",
    description:
      "Model what-if decisions for your business with Noxtill Business Simulator before you commit time or money.",
  },
  "/features/digital-twin": {
    title: "Digital Twin — A Live Model of Your Business | Noxtill",
    description:
      "Noxtill Digital Twin mirrors your business — sales, stock, bookings and customers — so you can plan with real data.",
  },
  "/features/opportunity-radar": {
    title: "Opportunity Radar — Spot Your Next Opportunity | Noxtill",
    description:
      "Noxtill Opportunity Radar surfaces opportunities hidden in your sales, customers and bookings data.",
  },
  "/blog": {
    title: "Noxtill Blog — Small Business Software, AI & Growth",
    description:
      "Practical guides on small business software, automation and AI from the Noxtill team.",
  },
  "/book-a-demo": {
    title: "Book a Noxtill Demo — See It Running on Your Business",
    description:
      "Book a live Noxtill demo and see sales, CRM, bookings and AI working together on a business like yours.",
  },
  "/getting-started": {
    title: "Getting Started with Noxtill — Set Up in Minutes",
    description:
      "Get started with Noxtill: set up your business, import your data and run your first sale, booking or invoice.",
  },
  "/free-tools": {
    title: "Free Business Tools — Calculators & Generators | Noxtill",
    description:
      "Free tools from Noxtill: profit, discount, break-even and missed-call calculators, invoice and QR generators, and more.",
  },
  "/help": {
    title: "Noxtill Help — Guides & Support",
    description:
      "Find Noxtill help guides, answers and support for getting set up and getting the most from the platform.",
  },
  "/trust": {
    title: "Trust & Security — How Noxtill Protects Your Business",
    description:
      "How Noxtill keeps your business data safe: security, subprocessors and responsible disclosure.",
  },
  "/legal/privacy": {
    title: "Privacy Policy | Noxtill",
    description: "Read the Noxtill Privacy Policy: what data we collect, why, and your choices.",
  },
  "/legal/terms": {
    title: "Terms of Service | Noxtill",
    description: "Read the Noxtill Terms of Service for using the Noxtill platform and website.",
  },
  // Auth pages: metadata exists only so they render correctly for
  // humans; they are NOINDEX via buildMetadata (isIndexablePath).
  "/login": {
    title: "Sign in to Noxtill",
    description: "Sign in to your Noxtill account.",
  },
  "/signup": {
    title: "Create your Noxtill account",
    description: "Start your 14-day free trial of Noxtill — no credit card required.",
  },
};

/** Fallback title from a slug — safety net only, not a substitute. */
function titleFromPath(path: string): string {
  const parts = path.split("/").filter(Boolean);
  const last = parts[parts.length - 1] ?? "Noxtill";
  return last
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

export function pageMetadata(path: string): Metadata {
  const known = PAGE_META[path];
  if (known) {
    return buildMetadata({ path, title: known.title, description: known.description });
  }
  // Unmapped public page: use a plain, non-invented description.
  // Flagged by scripts/seo-validate.mjs as "needs real metadata".
  return buildMetadata({
    path,
    title: titleFromPath(path),
    description:
      "Noxtill is AI-powered business management software for small businesses — sales, customers, bookings, inventory, payments and AI in one system.",
  });
}
