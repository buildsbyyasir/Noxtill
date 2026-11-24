/**
 * Noxtill — SEO site configuration (single source of truth).
 *
 * Source: live https://noxtill.com/sitemap.xml fetched 16 Nov 2026
 * (243 URLs — see audit-sitemap-2026-11-16.xml in this pack).
 * lastModified / changeFrequency / priority below are copied from that
 * live sitemap, NOT invented. Update lastModified when a page's content
 * actually changes; do not bump dates on every deploy.
 *
 * Drop-in location in the real repo: lib/seo/site.ts
 * (App Router, Next.js — confirmed live via X-Powered-By: Next.js).
 */
export const SITE_URL = "https://noxtill.com";
export const SITE_NAME = "Noxtill";
export const SITE_LOCALE = "en-US"; // primary market: United States
// Secondary markets (UK / Europe) are served in English today. There is
// NO hreflang yet because there is no /gb/ or other localised version.
// Do not add hreflang until a real localised URL exists for it to point to.
export const DEFAULT_OG_IMAGE = `${SITE_URL}/brand/og-image.png?v=2`;

export type ChangeFrequency =
  | "always" | "hourly" | "daily" | "weekly" | "monthly" | "yearly" | "never";

export interface PublicPage {
  path: string;
  lastModified: string; // YYYY-MM-DD, from live sitemap
  changeFrequency: ChangeFrequency;
  priority: number;
}

/** All 260 canonical public pages: the 246 on the branch plus the 13 blog posts and /ai added 24 Nov 2026 (SEO-02). */
export const PUBLIC_PAGES: PublicPage[] = [
  { path: "/", lastModified: "2026-10-10", changeFrequency: "daily", priority: 1.0 },
  { path: "/about", lastModified: "2026-10-06", changeFrequency: "monthly", priority: 0.8 },
  { path: "/ai", lastModified: "2026-09-03", changeFrequency: "weekly", priority: 0.8 },
  { path: "/ai/agents-workflows", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.7 },
  { path: "/ai/assistant", lastModified: "2026-10-11", changeFrequency: "weekly", priority: 0.7 },
  { path: "/ai/autonomous-commerce", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.8 },
  { path: "/ai/business-intelligence", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.8 },
  { path: "/ai/insights-recommendations", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.7 },
  { path: "/ai/phone-receptionist", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.7 },
  { path: "/ai/photo-digitizer", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.7 },
  { path: "/ai/reply-drafting", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.7 },
  { path: "/ai/seo-autopilot", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.8 },
  { path: "/blog", lastModified: "2026-10-10", changeFrequency: "daily", priority: 0.8 },
  { path: "/blog/ai-agents-small-business-human-oversight", lastModified: "2026-11-06", changeFrequency: "monthly", priority: 0.7 },
  { path: "/blog/ai-photo-digitizer-for-small-business-paper-records", lastModified: "2026-11-06", changeFrequency: "monthly", priority: 0.7 },
  { path: "/blog/ai-receptionist-for-small-business", lastModified: "2026-10-10", changeFrequency: "monthly", priority: 0.7 },
  { path: "/blog/all-in-one-business-software-small-business", lastModified: "2026-10-10", changeFrequency: "monthly", priority: 0.7 },
  { path: "/blog/appointment-scheduling-for-small-business", lastModified: "2026-11-06", changeFrequency: "monthly", priority: 0.7 },
  { path: "/blog/autonomous-commerce-small-business", lastModified: "2026-11-06", changeFrequency: "monthly", priority: 0.7 },
  { path: "/blog/business-intelligence-small-business", lastModified: "2026-11-06", changeFrequency: "monthly", priority: 0.7 },
  { path: "/blog/field-service-management-small-business", lastModified: "2026-11-06", changeFrequency: "monthly", priority: 0.7 },
  { path: "/blog/review-management-for-small-business", lastModified: "2026-11-06", changeFrequency: "monthly", priority: 0.7 },
  { path: "/blog/small-business-automation-ideas", lastModified: "2026-10-10", changeFrequency: "monthly", priority: 0.7 },
  { path: "/blog/small-business-crm-playbook", lastModified: "2026-11-06", changeFrequency: "monthly", priority: 0.7 },
  { path: "/blog/small-business-operations-playbook", lastModified: "2026-11-06", changeFrequency: "monthly", priority: 0.7 },
  { path: "/blog/small-business-pos-system-guide", lastModified: "2026-11-06", changeFrequency: "monthly", priority: 0.7 },
  { path: "/blog/small-business-seo-practical-system", lastModified: "2026-11-06", changeFrequency: "monthly", priority: 0.7 },
  { path: "/blog/small-business-workflow-automation", lastModified: "2026-11-06", changeFrequency: "monthly", priority: 0.7 },
  { path: "/blog/unified-inbox-small-business", lastModified: "2026-11-06", changeFrequency: "monthly", priority: 0.7 },
  { path: "/book-a-demo", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.7 },
  { path: "/contact", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.7 },
  { path: "/developers/api", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.7 },
  { path: "/developers/docs", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.7 },
  { path: "/email", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.7 },
  { path: "/features", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.7 },
  { path: "/features/ai-agents-workflows", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/ai-call-answering", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/ai-powered-insights", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/ai-powered-operations", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/ai-reply-drafting", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/ai-review-replies", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/appointment-calendar", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/approval-workflows", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/audio-conference-calls", lastModified: "2026-11-06", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/auto-dialer-power-dialer", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/automated-fulfillment", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/automated-reminders", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/barcode-scanning", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/booking-management", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/business-brain", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/business-simulator", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/call-analytics", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/call-transfer-routing", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/commerce-within-your-rules", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/content-optimization", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/customer-360", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/customer-feedback", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/data-extraction", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/digital-twin", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/discounts-promotions", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/dispatch-board", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/document-scanning", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/dynamic-pricing", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/email-inbox", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/follow-ups-reminders", lastModified: "2026-11-24", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/inspections-checklists", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/instagram-messenger", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/intelligence-alerts", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/inventory-from-photos", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/ivr-call-menus", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/job-tracking", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/keyword-tracking", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/lead-management", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/local-seo", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/loyalty-memberships", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/missed-call-recovery", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/online-booking", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/opportunity-radar", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/order-optimization", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/payment-methods", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/product-digitization", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/quick-checkout", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/receipt-invoice-scan", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/receipts-invoices", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/reputation-monitoring", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/rescheduling", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/review-analytics", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/review-approve-data", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/review-management", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/review-requests", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/sales-history", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/sales-pipeline", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/scheduled-workflows", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/screen-sharing", lastModified: "2026-11-06", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/segmentation", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/seo-audits", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/seo-performance", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/service-calendar", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/smart-inventory", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/sms-inbox", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/staff-availability", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/team-assignment", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/technical-seo", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/technician-scheduling", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/triggers-actions", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/video-meetings", lastModified: "2026-11-06", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/webhook-automation", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/whatsapp-inbox", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/work-orders", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/features/workflow-builder", lastModified: "2026-10-15", changeFrequency: "monthly", priority: 0.7 },
  { path: "/files", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.7 },
  { path: "/free-tools", lastModified: "2026-10-11", changeFrequency: "weekly", priority: 0.8 },
  { path: "/free-tools/break-even-calculator", lastModified: "2026-10-14", changeFrequency: "monthly", priority: 0.7 },
  { path: "/free-tools/discount-calculator", lastModified: "2026-10-14", changeFrequency: "monthly", priority: 0.7 },
  { path: "/free-tools/email-signature-generator", lastModified: "2026-10-14", changeFrequency: "monthly", priority: 0.7 },
  { path: "/free-tools/google-review-link-generator", lastModified: "2026-10-14", changeFrequency: "monthly", priority: 0.7 },
  { path: "/free-tools/invoice-generator", lastModified: "2026-10-14", changeFrequency: "monthly", priority: 0.7 },
  { path: "/free-tools/missed-call-revenue-calculator", lastModified: "2026-10-14", changeFrequency: "monthly", priority: 0.7 },
  { path: "/free-tools/profit-margin-calculator", lastModified: "2026-10-14", changeFrequency: "monthly", priority: 0.7 },
  { path: "/free-tools/qr-code-generator", lastModified: "2026-10-14", changeFrequency: "monthly", priority: 0.7 },
  { path: "/free-tools/utm-campaign-link-builder", lastModified: "2026-10-14", changeFrequency: "monthly", priority: 0.7 },
  { path: "/free-tools/whatsapp-link-generator", lastModified: "2026-10-14", changeFrequency: "monthly", priority: 0.7 },
  { path: "/getting-started", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.7 },
  { path: "/help", lastModified: "2026-10-11", changeFrequency: "weekly", priority: 0.7 },
  { path: "/industries/auto-detailing", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.8 },
  { path: "/industries/automotive", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.8 },
  { path: "/industries/beauty-personal-care", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.8 },
  { path: "/industries/car-washes", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.8 },
  { path: "/industries/coworking-spaces", lastModified: "2026-10-11", changeFrequency: "weekly", priority: 0.8 },
  { path: "/industries/ecommerce-dropshipping", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.8 },
  { path: "/industries/education-training", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.8 },
  { path: "/industries/electrical-contractors", lastModified: "2026-10-11", changeFrequency: "weekly", priority: 0.8 },
  { path: "/industries/equipment-rental", lastModified: "2026-10-11", changeFrequency: "weekly", priority: 0.8 },
  { path: "/industries/events-creative", lastModified: "2026-10-11", changeFrequency: "weekly", priority: 0.8 },
  { path: "/industries/fitness-wellness", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.8 },
  { path: "/industries/healthcare-clinics", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.8 },
  { path: "/industries/home-field-services", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.8 },
  { path: "/industries/hvac", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.8 },
  { path: "/industries/landscaping-lawn-care", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.8 },
  { path: "/industries/pest-control", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.8 },
  { path: "/industries/pet-services", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.8 },
  { path: "/industries/plumbing", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.8 },
  { path: "/industries/property-management", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.8 },
  { path: "/industries/real-estate-property", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.8 },
  { path: "/industries/restaurants-food", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.8 },
  { path: "/industries/retail-local-commerce", lastModified: "2026-10-11", changeFrequency: "weekly", priority: 0.8 },
  { path: "/integrations-directory", lastModified: "2026-09-01", changeFrequency: "weekly", priority: 0.8 },
  { path: "/legal/acceptable-use", lastModified: "2026-10-25", changeFrequency: "monthly", priority: 0.6 },
  { path: "/legal/accessibility", lastModified: "2026-10-25", changeFrequency: "monthly", priority: 0.6 },
  { path: "/legal/ai-calling", lastModified: "2026-10-10", changeFrequency: "monthly", priority: 0.6 },
  { path: "/legal/ai-transparency", lastModified: "2026-10-25", changeFrequency: "monthly", priority: 0.6 },
  { path: "/legal/api-terms", lastModified: "2026-10-25", changeFrequency: "monthly", priority: 0.6 },
  { path: "/legal/baa", lastModified: "2026-10-25", changeFrequency: "monthly", priority: 0.6 },
  { path: "/legal/billing-terms", lastModified: "2026-10-10", changeFrequency: "monthly", priority: 0.6 },
  { path: "/legal/changes", lastModified: "2026-10-10", changeFrequency: "monthly", priority: 0.6 },
  { path: "/legal/children-privacy", lastModified: "2026-10-10", changeFrequency: "monthly", priority: 0.6 },
  { path: "/legal/company", lastModified: "2026-10-06", changeFrequency: "monthly", priority: 0.6 },
  { path: "/legal/cookies", lastModified: "2026-10-25", changeFrequency: "monthly", priority: 0.6 },
  { path: "/legal/data-retention", lastModified: "2026-10-25", changeFrequency: "monthly", priority: 0.6 },
  { path: "/legal/dpa", lastModified: "2026-10-25", changeFrequency: "monthly", priority: 0.6 },
  { path: "/legal/electronic-signatures", lastModified: "2026-10-10", changeFrequency: "monthly", priority: 0.6 },
  { path: "/legal/intellectual-property", lastModified: "2026-10-25", changeFrequency: "monthly", priority: 0.6 },
  { path: "/legal/law-enforcement", lastModified: "2026-10-25", changeFrequency: "monthly", priority: 0.6 },
  { path: "/legal/marketing-advertising", lastModified: "2026-10-10", changeFrequency: "monthly", priority: 0.6 },
  { path: "/legal/merchant-payments", lastModified: "2026-10-10", changeFrequency: "monthly", priority: 0.6 },
  { path: "/legal/messaging-consent", lastModified: "2026-10-25", changeFrequency: "monthly", priority: 0.6 },
  { path: "/legal/payroll", lastModified: "2026-10-10", changeFrequency: "monthly", priority: 0.6 },
  { path: "/legal/privacy", lastModified: "2026-10-25", changeFrequency: "monthly", priority: 0.6 },
  { path: "/legal/product-terms", lastModified: "2026-10-10", changeFrequency: "monthly", priority: 0.6 },
  { path: "/legal/refunds", lastModified: "2026-10-25", changeFrequency: "monthly", priority: 0.6 },
  { path: "/legal/regional-privacy", lastModified: "2026-10-10", changeFrequency: "monthly", priority: 0.6 },
  { path: "/legal/sla", lastModified: "2026-10-25", changeFrequency: "monthly", priority: 0.6 },
  { path: "/legal/support-policy", lastModified: "2026-10-25", changeFrequency: "monthly", priority: 0.6 },
  { path: "/legal/terms", lastModified: "2026-10-10", changeFrequency: "monthly", priority: 0.6 },
  { path: "/legal/website-commerce", lastModified: "2026-10-10", changeFrequency: "monthly", priority: 0.6 },
  { path: "/nightly-close", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.7 },
  { path: "/platform", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.7 },
  { path: "/platform/advertising", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.7 },
  { path: "/platform/assets-maintenance", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.8 },
  { path: "/platform/automations-workflows", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.7 },
  { path: "/platform/bookings", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.7 },
  { path: "/platform/business-listings", lastModified: "2026-10-11", changeFrequency: "weekly", priority: 0.7 },
  { path: "/platform/competitive-insights", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.7 },
  { path: "/platform/credit", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.7 },
  { path: "/platform/crm", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.7 },
  { path: "/platform/customer-portal", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.8 },
  { path: "/platform/dashboard", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.7 },
  { path: "/platform/delivery-riders", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.7 },
  { path: "/platform/documents-esign", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.8 },
  { path: "/platform/fast-sale", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.7 },
  { path: "/platform/field-service", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.8 },
  { path: "/platform/finance-accounting", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.8 },
  { path: "/platform/helpdesk", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.8 },
  { path: "/platform/integrations", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.7 },
  { path: "/platform/inventory", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.7 },
  { path: "/platform/marketing-campaigns", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.7 },
  { path: "/platform/orders", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.7 },
  { path: "/platform/payments-billing", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.8 },
  { path: "/platform/people-payroll", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.8 },
  { path: "/platform/procurement", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.8 },
  { path: "/platform/products-services", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.7 },
  { path: "/platform/profit-analytics", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.7 },
  { path: "/platform/projects-tasks", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.7 },
  { path: "/platform/reports", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.7 },
  { path: "/platform/reviews-reputation", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.7 },
  { path: "/platform/settings", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.7 },
  { path: "/platform/social-media", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.7 },
  { path: "/platform/staff", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.7 },
  { path: "/platform/unified-inbox", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.7 },
  { path: "/platform/website-commerce", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.8 },
  { path: "/pricing", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.9 },
  { path: "/privacy/choices", lastModified: "2026-10-25", changeFrequency: "monthly", priority: 0.6 },
  { path: "/privacy/cookie-settings", lastModified: "2026-10-25", changeFrequency: "monthly", priority: 0.6 },
  { path: "/privacy/do-not-sell-or-share", lastModified: "2026-10-25", changeFrequency: "monthly", priority: 0.6 },
  { path: "/product", lastModified: "2026-09-06", changeFrequency: "weekly", priority: 0.9 },
  { path: "/product-updates", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.7 },
  { path: "/product/ai-insights", lastModified: "2026-09-07", changeFrequency: "weekly", priority: 0.8 },
  { path: "/product/ai-promise", lastModified: "2026-09-07", changeFrequency: "weekly", priority: 0.8 },
  { path: "/product/ai-receptionist", lastModified: "2026-09-06", changeFrequency: "weekly", priority: 0.8 },
  { path: "/product/analytics", lastModified: "2026-09-06", changeFrequency: "weekly", priority: 0.8 },
  { path: "/product/assistant", lastModified: "2026-09-06", changeFrequency: "weekly", priority: 0.8 },
  { path: "/product/bookings", lastModified: "2026-09-06", changeFrequency: "weekly", priority: 0.8 },
  { path: "/product/catalogue", lastModified: "2026-09-06", changeFrequency: "weekly", priority: 0.8 },
  { path: "/product/credit", lastModified: "2026-09-06", changeFrequency: "weekly", priority: 0.8 },
  { path: "/product/fast-sale", lastModified: "2026-09-06", changeFrequency: "weekly", priority: 0.8 },
  { path: "/product/health-score", lastModified: "2026-09-11", changeFrequency: "weekly", priority: 0.8 },
  { path: "/product/inbox", lastModified: "2026-09-06", changeFrequency: "weekly", priority: 0.8 },
  { path: "/product/inventory", lastModified: "2026-09-06", changeFrequency: "weekly", priority: 0.8 },
  { path: "/product/listings", lastModified: "2026-09-06", changeFrequency: "weekly", priority: 0.8 },
  { path: "/product/marketing", lastModified: "2026-09-06", changeFrequency: "weekly", priority: 0.8 },
  { path: "/product/multi-location", lastModified: "2026-09-06", changeFrequency: "weekly", priority: 0.8 },
  { path: "/product/nightly-close", lastModified: "2026-09-06", changeFrequency: "weekly", priority: 0.8 },
  { path: "/product/orders", lastModified: "2026-09-06", changeFrequency: "weekly", priority: 0.8 },
  { path: "/product/photo-digitizer", lastModified: "2026-09-07", changeFrequency: "weekly", priority: 0.8 },
  { path: "/product/pnl", lastModified: "2026-09-06", changeFrequency: "weekly", priority: 0.8 },
  { path: "/product/reports", lastModified: "2026-09-06", changeFrequency: "weekly", priority: 0.8 },
  { path: "/product/reviews", lastModified: "2026-09-06", changeFrequency: "weekly", priority: 0.8 },
  { path: "/product/social", lastModified: "2026-09-11", changeFrequency: "weekly", priority: 0.8 },
  { path: "/product/staff", lastModified: "2026-09-11", changeFrequency: "weekly", priority: 0.8 },
  { path: "/product/voice-sales", lastModified: "2026-09-06", changeFrequency: "weekly", priority: 0.8 },
  { path: "/resources", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.7 },
  { path: "/roadmap", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.7 },
  { path: "/solutions", lastModified: "2026-09-01", changeFrequency: "weekly", priority: 0.8 },
  { path: "/solutions/bring-paper-records-in", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.8 },
  { path: "/solutions/collect-more-reviews", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.8 },
  { path: "/solutions/know-your-real-profit", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.8 },
  { path: "/solutions/reduce-no-shows", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.8 },
  { path: "/solutions/run-several-locations", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.8 },
  { path: "/solutions/track-customer-credit", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.8 },
  { path: "/status", lastModified: "2026-10-06", changeFrequency: "daily", priority: 0.5 },
  { path: "/support", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.7 },
  { path: "/tools/business-health-check", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.7 },
  { path: "/tools/business-health-score", lastModified: "2026-10-11", changeFrequency: "weekly", priority: 0.7 },
  { path: "/tools/no-show-cost-calculator", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.7 },
  { path: "/tools/review-response-generator", lastModified: "2026-10-10", changeFrequency: "weekly", priority: 0.7 },
  { path: "/trust", lastModified: "2026-10-25", changeFrequency: "monthly", priority: 0.7 },
  { path: "/trust/overview", lastModified: "2026-10-25", changeFrequency: "monthly", priority: 0.6 },
  { path: "/trust/responsible-disclosure", lastModified: "2026-10-25", changeFrequency: "monthly", priority: 0.6 },
  { path: "/trust/security", lastModified: "2026-10-25", changeFrequency: "monthly", priority: 0.6 },
  { path: "/trust/subprocessors", lastModified: "2026-10-10", changeFrequency: "monthly", priority: 0.6 },
];


export const PUBLIC_PATHS = new Set(PUBLIC_PAGES.map((p) => p.path));

/**
 * Paths that must NEVER be indexed, even if a route exists.
 * These are app / auth / private surfaces. robots.txt blocks crawling
 * AND the pages themselves must send `noindex, nofollow` (robots.txt
 * alone does not remove an already-indexed URL — the meta tag does).
 * Keep this list in sync with app/robots.ts.
 */
export const NOINDEX_PATHS: string[] = [
  "/login",
  "/signin",
  "/signup",
  "/forgot-password",
  "/reset-password",
  "/verify",
  "/setup",
  "/app",
  "/dashboard",
  "/admin",
  "/portal",
  "/pay",
  "/sign",
  "/track",
  "/unsubscribe",
];

/** Prefixes that are private app surfaces (match start of pathname). */
export const NOINDEX_PREFIXES: string[] = [
  "/app/",
  "/api/",
  "/admin/",
  "/dashboard/",
  "/portal/",
  "/pay/",
  "/sign/",
  "/t/",
  "/r/",
  "/rq/",
  "/track/",
];

export function isIndexablePath(pathname: string): boolean {
  const path = pathname.split("?")[0].replace(/\/$/, "") || "/";
  if (NOINDEX_PATHS.includes(path)) return false;
  if (NOINDEX_PREFIXES.some((p) => pathname.startsWith(p))) return false;
  return PUBLIC_PATHS.has(path);
}

export function canonicalUrl(pathname: string): string {
  const clean = pathname.split("?")[0].split("#")[0];
  const path = clean === "/" ? "" : clean.replace(/\/$/, "");
  return `${SITE_URL}${path}`;
}

/**
 * REVIEW BEFORE DEPLOY — pages in the live sitemap that need a human
 * decision. They return 200 today and look like public feature pages,
 * but their names collide with app surfaces. Keep them ONLY if each one
 * is a real public marketing page with unique copy (not an app shell
 * that redirects when logged in). If any is an app shell, remove it
 * from PUBLIC_PAGES, add its path to NOINDEX_PATHS, and remove it
 * from the sitemap — do not just delete it from the sitemap.
 */
export const SITEMAP_REVIEW_PATHS: string[] = [
  "/platform/dashboard",
  "/platform/settings",
  "/platform/staff",
  "/platform/reports",
  "/platform/integrations",
  "/email",
  "/files",
  "/nightly-close",
  "/status",
];
