import type { Metadata } from "next";
import { NpPage, npMetadata, npSlugs } from "@/components/site/dc/np-page";

export const dynamicParams = false;

export function generateStaticParams() {
  return npSlugs("compare").map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  return npMetadata("compare--" + (await params).slug);
}

/** Comparison pages (snap-audit-f) — Noxtill vs Zoho One, Odoo alternatives, GoHighLevel alternatives. */
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  return <NpPage pageKey={"compare--" + (await params).slug} />;
}
