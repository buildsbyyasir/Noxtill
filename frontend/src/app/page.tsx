import type { Metadata } from "next";
import { DcPage, dcBody, dcMetadata } from "@/components/site/dc/dc-page";
import type { DcPageData } from "@/components/site/dc/dc-render";
import { HomeBody } from "@/components/site/dc/bodies/home-body";
import JsonLd from "@/components/seo/JsonLd";
import { homepageGraph } from "@/lib/seo/jsonld";
import home from "@/lib/marketing/dc/pages/home.json";

const PAGE = home as unknown as DcPageData;

export const metadata: Metadata = {
  ...dcMetadata(PAGE),
  openGraph: {
    ...dcMetadata(PAGE).openGraph,
    images: [
      {
        url: "https://noxtill.com/brand/og-image.png?v=2",
        width: 1200,
        height: 630,
        alt: "Noxtill — AI-Powered Business Operating System",
      },
    ],
  },
  twitter: {
    ...dcMetadata(PAGE).twitter,
    images: ["https://noxtill.com/brand/og-image.png?v=2"],
  },
};

/** Home — docs/Noxtill Header Build/Noxtill Home.dc.html, with the site-wide footer.
 *
 * CLS (snap-audit-c, 24 Nov 2026): the full-screen "Loading Noxtill" splash overlay
 * (`@/components/site/landing-loading-screen`) was rendered here at first paint on every
 * homepage load — a fixed inset-0 z-[99999] white overlay that hid the page until its own
 * hide logic ran (verified in the deployed SSR HTML: role="status", opacity-100, 400 ms
 * fade). It is a sibling of <DcPage>, not a gate: the page renders independently, so
 * removing this one usage removes the overlay without touching page content. The component
 * file itself is RETAINED (not deleted): its source could not be re-read at branch tip in
 * this session (GitHub HTTP 429), so the pushing agent must confirm no other usage exists
 * and delete the file then if it is unused. Removing the usage also drops the splash logo's
 * next/image preload (noxtill-logo1.png). */
export default function HomePage() {
  return (
    <>
      <JsonLd data={homepageGraph()} />
      <DcPage page={PAGE} body={<HomeBody tree={dcBody(PAGE)} />} />
    </>
  );
}

