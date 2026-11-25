import type { Metadata } from "next";
import { NpPage, npMetadata } from "@/components/site/dc/np-page";

export async function generateMetadata(): Promise<Metadata> {
  return npMetadata("compare");
}

/** /compare hub (snap-audit-f) — the three Noxtill comparisons in one place. */
export default async function Page() {
  return <NpPage pageKey="compare" />;
}
