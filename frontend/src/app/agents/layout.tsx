import type { Metadata } from "next";
import type { ReactNode } from "react";
import { DEFAULT_OG_IMAGE } from "@/lib/marketing/og-image";

/**
 * /agents is a Client Component hub page (page.tsx is "use client"), so
 * metadata cannot live in the page itself. This layout supplies the
 * head metadata: title/description match the live served page.
 */
export const metadata: Metadata = {
  title: "AI Business Agents for Sales, Support & Operations | Noxtill",
  description: "Autonomous AI agents for sales, support, bookings, marketing, SEO and operations — connected to your tills, calendars and customer histories.",
  alternates: { canonical: "https://noxtill.com/agents" },
  robots: {
    index: true,
    follow: true,
    "max-image-preview": "large",
    "max-snippet": -1,
    "max-video-preview": -1,
  },
  openGraph: {
    type: "website",
    siteName: "Noxtill",
    locale: "en_US",
    url: "https://noxtill.com/agents",
    title: "AI Business Agents for Sales, Support & Operations | Noxtill",
    description: "Autonomous AI agents for sales, support, bookings, marketing, SEO and operations — connected to your tills, calendars and customer histories.",
    images: [DEFAULT_OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: "AI Business Agents for Sales, Support & Operations | Noxtill",
    description: "Autonomous AI agents for sales, support, bookings, marketing, SEO and operations — connected to your tills, calendars and customer histories.",
    images: [DEFAULT_OG_IMAGE.url],
  },
};

export default function AgentsLayout({ children }: { children: ReactNode }) {
  return children;
}
