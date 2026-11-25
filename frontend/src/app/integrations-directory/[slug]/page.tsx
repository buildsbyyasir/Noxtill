import type { Metadata } from "next";
import { NpPage, npMetadata } from "@/components/site/dc/np-page";

export const dynamicParams = false;

// npSlugs() only matches two-segment keys ("prefix--slug"); integration keys are
// three-segment ("integrations-directory--shopify"), so the slugs are listed here.
const INTEGRATION_SLUGS = ["shopify", "stripe", "quickbooks", "woocommerce", "whatsapp-business", "mailchimp"];

export function generateStaticParams() {
  return INTEGRATION_SLUGS.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  return npMetadata("integrations-directory--" + (await params).slug);
}

/** Per-integration pages (snap-audit-f) — one page per verified integration. */
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  return <NpPage pageKey={"integrations-directory--" + (await params).slug} />;
}
