import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";
import { Reveal } from "@/components/site/reveal";
import { FaqAccordion } from "@/components/site/faq-accordion";
import { SolutionsNavigator } from "@/components/site/solutions-navigator";
import {
  SOLUTIONS_HERO,
  FLOW_STEPS,
  FLOW_FINAL_STEP,
  FLOW_PANEL,
  CROSS_LINKS,
  SOLUTIONS_FAQS,
  SOLUTIONS_FINAL_CTA,
} from "@/lib/marketing/solutions-content";
import { DEFAULT_OG_IMAGE } from "@/lib/marketing/og-image";

export const metadata: Metadata = {
  title: "Business Software Solutions for Growing Businesses | Noxtill",
  description:
    "How Noxtill helps salons, restaurants, clinics, retail and service businesses run sales, customers, bookings, inventory and payments in one system. Start here.",
  alternates: { canonical: "https://noxtill.com/solutions" },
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
    url: "https://noxtill.com/solutions",
    title: "Business Software Solutions for Growing Businesses | Noxtill",
    description: "How Noxtill helps salons, restaurants, clinics, retail and service businesses run sales, customers, bookings, inventory and payments in one system. Start here.",
    images: [DEFAULT_OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: "Business Software Solutions for Growing Businesses | Noxtill",
    description: "How Noxtill helps salons, restaurants, clinics, retail and service businesses run sales, customers, bookings, inventory and payments in one system. Start here.",
    images: [DEFAULT_OG_IMAGE.url],
  },
};

const JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "Organization", "@id": "https://noxtill.com/#organization", name: "Noxtill", url: "https://noxtill.com/" },
    {
      "@type": "WebPage",
      "@id": "https://noxtill.com/solutions",
      url: "https://noxtill.com/solutions",
      name: "Business Software Solutions for Growing Businesses | Noxtill",
      description:
        "How Noxtill helps salons, restaurants, clinics, retail and service businesses run sales, customers, bookings, inventory and payments in one system. Start here.",
      isPartOf: { "@id": "https://noxtill.com/#website" },
    },
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: "https://noxtill.com/" },
        { "@type": "ListItem", position: 2, name: "Solutions", item: "https://noxtill.com/solutions" },
      ],
    },
  ],
};

export default function SolutionsPage() {
  return (
    <div data-theme="light" className="flex min-h-dvh flex-col bg-bg">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }} />

      <SiteHeader />

      <main className="flex-1">
        <nav aria-label="Breadcrumb" className="mx-auto max-w-[1240px] px-5 pt-5 text-xs text-fg-faint sm:px-7">
          <Link href="/" className="text-fg-faint hover:text-primary">
            Home
          </Link>{" "}
          › <span className="text-fg-muted">Solutions</span>
        </nav>

        <section className="px-5 pb-11 pt-6 text-center sm:px-7">
          <div className="mx-auto max-w-[860px]">
            
            <Reveal delay={60}>
              <h1 className="mb-4.5 text-balance font-display text-[32px] font-bold leading-[1.1] tracking-tight text-fg sm:text-[42px]">
                {SOLUTIONS_HERO.headlineLead} <span className="text-accent">{SOLUTIONS_HERO.headlineAccent}</span>
              </h1>
            </Reveal>
            <Reveal delay={120}>
              <p className="mx-auto mb-6 max-w-[66ch] text-[16.5px] leading-relaxed text-fg-muted">{SOLUTIONS_HERO.body}</p>
            </Reveal>
            <Reveal delay={180}>
              <div className="mb-4 flex flex-wrap justify-center gap-3">
                <Link
                  href="/book-a-demo"
                  className="rounded-[var(--radius-md)] bg-primary px-6.5 py-3.5 text-[15px] font-medium text-primary-foreground transition-colors hover:bg-primary-hover"
                >
                  {SOLUTIONS_HERO.primaryCta}
                </Link>
                <Link
                  href="#navigator"
                  className="rounded-[var(--radius-md)] border border-border-strong px-6.5 py-3.5 text-[15px] font-medium text-fg transition-colors hover:border-accent hover:text-primary"
                >
                  {SOLUTIONS_HERO.secondaryCta}
                </Link>
              </div>
            </Reveal>
            <div className="flex flex-wrap justify-center gap-x-4.5 gap-y-2 text-xs text-fg-faint">
              {SOLUTIONS_HERO.trust.map((item, i) => (
                <span key={item} className="flex items-center gap-4.5">
                  {i > 0 ? <span aria-hidden>·</span> : null}
                  {item}
                </span>
              ))}
            </div>
          </div>
        </section>

        <SolutionsNavigator />

        <section className="px-5 pb-14 sm:px-7">
          <Reveal>
            <div className="mx-auto max-w-[1240px] rounded-[var(--radius-xl)] border border-border bg-white p-7">
              <h2 className="mb-2.5 font-display text-2xl font-semibold tracking-tight text-fg">{FLOW_PANEL.title}</h2>
              <p className="mb-5 max-w-[88ch] text-[14.5px] leading-relaxed text-fg-muted">{FLOW_PANEL.body}</p>
              <div className="flex flex-wrap items-center gap-2">
                {FLOW_STEPS.map((step) => (
                  <span key={step} className="contents">
                    <span className="rounded-full border border-border px-3.5 py-1.5 text-xs text-fg">{step}</span>
                    <span aria-hidden className="text-fg-faint">
                      →
                    </span>
                  </span>
                ))}
                <span className="rounded-full border border-accent/30 bg-accent/8 px-3.5 py-1.5 text-xs font-medium text-primary">
                  {FLOW_FINAL_STEP}
                </span>
              </div>
            </div>
          </Reveal>
        </section>

        <section className="px-5 pb-14 sm:px-7">
          <div className="mx-auto flex max-w-[1240px] flex-wrap gap-4">
            <Reveal className="min-w-[300px] flex-1 basis-[400px]" delay={0}>
              <div className="h-full rounded-[var(--radius-lg)] border border-border p-6">
                <h2 className="mb-2.5 font-display text-xl font-semibold tracking-tight text-fg">{CROSS_LINKS.ask.title}</h2>
                <p className="mb-3.5 text-[13.5px] leading-relaxed text-fg-muted">
                  {CROSS_LINKS.ask.body.split(CROSS_LINKS.ask.linkLabel)[0]}
                  <Link href={CROSS_LINKS.ask.linkHref} className="font-medium text-primary">
                    {CROSS_LINKS.ask.linkLabel}
                  </Link>
                  {CROSS_LINKS.ask.body.split(CROSS_LINKS.ask.linkLabel)[1]}
                </p>
                <div className="flex flex-col gap-2 text-[13px] text-[#253830]">
                  {CROSS_LINKS.ask.examples.map((example) => (
                    <span key={example} className="rounded-[var(--radius-noxtill)] border border-border px-3 py-2.5">
                      &ldquo;{example}&rdquo;
                    </span>
                  ))}
                </div>
              </div>
            </Reveal>
            <Reveal className="min-w-[300px] flex-1 basis-[400px]" delay={90}>
              <div className="h-full rounded-[var(--radius-lg)] border border-border p-6">
                <h2 className="mb-2.5 font-display text-xl font-semibold tracking-tight text-fg">{CROSS_LINKS.connect.title}</h2>
                <p className="mb-3.5 text-[13.5px] leading-relaxed text-fg-muted">
                  {CROSS_LINKS.connect.body}{" "}
                  <Link href={CROSS_LINKS.connect.linkHref} className="font-medium text-primary">
                    {CROSS_LINKS.connect.linkLabel}
                  </Link>
                  .
                </p>
                <div className="flex flex-wrap gap-2">
                  {CROSS_LINKS.connect.chips.map((chip) => (
                    <Link
                      key={chip.name}
                      href={chip.href}
                      className="rounded-full border border-border px-3 py-1.5 text-xs text-fg-muted hover:border-accent/40 hover:text-primary"
                    >
                      {chip.name}
                    </Link>
                  ))}
                </div>
              </div>
            </Reveal>
          </div>
        </section>

        <section className="mx-auto max-w-[760px] px-5 py-16 sm:px-7 sm:py-14">
          <div className="mx-auto mb-10 max-w-[620px] text-center">
            <h2 className="mb-3.5 text-balance font-display text-3xl font-semibold tracking-tight text-fg sm:text-4xl">
              Questions business owners ask
            </h2>
          </div>
          <FaqAccordion items={SOLUTIONS_FAQS} />
        </section>

        <section className="bg-surface-deep px-5 pb-0 pt-10 sm:px-7 sm:pt-16">
          <Reveal>
            <div className="mx-auto max-w-[900px] rounded-[var(--radius-xl)] border border-border bg-white p-10 text-center">
              <h2 className="mb-3 text-balance font-display text-[28px] font-semibold tracking-tight text-fg">
                {SOLUTIONS_FINAL_CTA.title}
              </h2>
              <p className="mx-auto mb-5.5 max-w-[62ch] text-[14.5px] leading-relaxed text-fg-muted">{SOLUTIONS_FINAL_CTA.body}</p>
              <div className="mb-4 flex flex-wrap justify-center gap-3">
                <Link
                  href="/book-a-demo"
                  className="inline-flex items-center gap-1.5 rounded-[var(--radius-md)] bg-primary px-6.5 py-3.5 text-[15px] font-medium text-primary-foreground transition-colors hover:bg-primary-hover"
                >
                  {SOLUTIONS_FINAL_CTA.primaryCta}
                  <ArrowRight className="h-4 w-4" aria-hidden />
                </Link>
                <Link
                  href="/product"
                  className="rounded-[var(--radius-md)] border border-border-strong px-6.5 py-3.5 text-[15px] font-medium text-fg transition-colors hover:border-accent hover:text-primary"
                >
                  {SOLUTIONS_FINAL_CTA.secondaryCta}
                </Link>
              </div>
              <div className="flex flex-wrap justify-center gap-x-4.5 gap-y-2 text-xs text-fg-faint">
                {SOLUTIONS_FINAL_CTA.trust.map((item, i) => (
                  <span key={item} className="flex items-center gap-4.5">
                    {i > 0 ? <span aria-hidden>·</span> : null}
                    {item}
                  </span>
                ))}
              </div>
            </div>
          </Reveal>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}

