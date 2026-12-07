import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TOOLS_REGISTRY } from "@/lib/tools-registry";
import { ToolPageLayout } from "@/components/site/tools/tool-page-layout";
import { DEFAULT_OG_IMAGE } from "@/lib/marketing/og-image";

export const dynamicParams = false;

export function generateStaticParams() {
  return Object.keys(TOOLS_REGISTRY).map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const tool = TOOLS_REGISTRY[slug];
  if (!tool) return {};

  const url = `https://noxtill.com/free-tools/${slug}`;
  return {
    title: tool.metaTitle,
    description: tool.metaDescription,
  robots: {
    index: true,
    follow: true,
    "max-image-preview": "large",
    "max-snippet": -1,
    "max-video-preview": -1,
  },
    alternates: { canonical: url },
    openGraph: {
      title: tool.metaTitle,
      description: tool.metaDescription,
      url,
      type: "website",
      siteName: "Noxtill",
      locale: "en_US",
      images: [DEFAULT_OG_IMAGE],
    },
    twitter: { card: "summary_large_image", title: tool.metaTitle, description: tool.metaDescription, images: [DEFAULT_OG_IMAGE.url] },
  };
}

export default async function FreeToolPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const tool = TOOLS_REGISTRY[slug];
  if (!tool) notFound();

  const Component = tool.Component;

  // FAQPage schema built only from the FAQs printed on the page
  // (ToolPageLayout renders tool.faqs verbatim below).
  const faqJsonLd =
    tool.faqs.length > 0
      ? {
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: tool.faqs.map((faq) => ({
            "@type": "Question",
            name: faq.question,
            acceptedAnswer: { "@type": "Answer", text: faq.answer },
          })),
        }
      : null;

  return (
    <>
      {faqJsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
        />
      )}
      <ToolPageLayout
        title={tool.title}
        badge={tool.badge}
        description={tool.subtitle}
        currentSlug={slug}
        formulaInfo={tool.formulaInfo}
        faqs={tool.faqs}
        platformLink={tool.platformLink}
      >
        <Component />
      </ToolPageLayout>
    </>
  );
}
