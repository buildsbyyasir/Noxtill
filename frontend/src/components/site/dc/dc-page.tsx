import type { Metadata } from "next";
import type { ReactNode } from "react";
import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";
import { jakarta } from "@/components/site/legal/fonts";
import { DcEffects } from "./dc-effects";
import { renderDc, type DcContext, type DcNode, type DcPageData } from "./dc-render";
import "./dc.css";
import "./dc-responsive.css";

const DEFAULT_OG_IMAGE = "https://noxtill.com/brand/og-image.png?v=3";

/**
 * One standard robots-meta tag for every indexable page (SEO-07) — the
 * same fuller variant buildMetadata() in lib/seo/metadata.ts emits:
 * index, follow, max-image-preview:large, max-snippet:-1,
 * max-video-preview:-1. Pages whose design data says noindex keep their
 * noindex value; everything else gets this standard tag.
 */
const STANDARD_ROBOTS = {
  index: true,
  follow: true,
  "max-image-preview": "large",
  "max-snippet": -1,
  "max-video-preview": -1,
} as const;

/**
 * SEO-06: the canonical (and og:url) must be the served URL — absolute
 * https, no trailing slash (except the root), no query, no hash. Design
 * data sometimes stores the twin slug or a trailing slash; the served
 * value is normalised here so a stale value in the JSON cannot ship.
 */
function normalizeServedUrl(rawUrl?: unknown): string | undefined {
  if (typeof rawUrl !== "string" || !rawUrl) return undefined;
  const clean = rawUrl.split("?")[0].split("#")[0];
  if (clean === "https://noxtill.com" || clean === "https://noxtill.com/") return "https://noxtill.com";
  return clean.endsWith("/") ? clean.slice(0, -1) : clean;
}

function resolveOgImageUrl(rawUrl?: string): string {
  if (!rawUrl) return DEFAULT_OG_IMAGE;
  if (rawUrl.startsWith("http://localhost:") || rawUrl.startsWith("https://localhost:")) {
    try {
      const u = new URL(rawUrl);
      return `https://noxtill.com${u.pathname}${u.search}`;
    } catch {
      return DEFAULT_OG_IMAGE;
    }
  }
  if (rawUrl.startsWith("/")) {
    return `https://noxtill.com${rawUrl}`;
  }
  if (rawUrl.startsWith("http://") || rawUrl.startsWith("https://")) {
    return rawUrl;
  }
  return DEFAULT_OG_IMAGE;
}

/** Next metadata from a design's <helmet> (title, description, canonical, robots, Open Graph, Twitter). */
export function dcMetadata(page: DcPageData): Metadata {
  const meta = new Map((page.head.meta ?? []).map(([, k, v]) => [k, v]));
  const robotsMeta = meta.get("robots");
  // Explicit noindex in the design data is honoured; any other value
  // (including a missing robots meta) becomes the one standard tag.
  const robots =
    typeof robotsMeta === "string" && /noindex/i.test(robotsMeta) ? robotsMeta : STANDARD_ROBOTS;
  const canonical = normalizeServedUrl(page.head.canonical);
  const ogUrl = normalizeServedUrl(meta.get("og:url")) ?? canonical;
  const description =
    meta.get("description") ||
    (page.head.title?.includes("Pricing")
      ? "Simple, transparent pricing for Noxtill's all-in-one business software. 14-day free trial, no credit card required."
      : undefined);
  const ogImgUrl = resolveOgImageUrl(meta.get("og:image"));

  return {
    title: { absolute: page.head.title ?? "Noxtill" },
    description,
    alternates: canonical ? { canonical } : undefined,
    robots,
    openGraph: {
      type: (meta.get("og:type") as "website" | "article" | undefined) ?? "website",
      siteName: meta.get("og:site_name") ?? "Noxtill",
      locale: meta.get("og:locale") ?? "en_US",
      url: ogUrl,
      title: meta.get("og:title") ?? page.head.title,
      description: meta.get("og:description") ?? description,
      images: [
        {
          url: ogImgUrl,
          width: 1200,
          height: 630,
          alt: meta.get("og:image:alt") ?? meta.get("og:title") ?? page.head.title ?? "Noxtill",
        },
      ],
      ...(meta.get("article:published_time") ? { publishedTime: meta.get("article:published_time"), modifiedTime: meta.get("article:modified_time") } : {}),
    },
    twitter: {
      card: (meta.get("twitter:card") as "summary_large_image" | undefined) ?? "summary_large_image",
      title: meta.get("twitter:title") ?? meta.get("og:title") ?? page.head.title,
      description: meta.get("twitter:description") ?? meta.get("og:description") ?? description,
      images: [ogImgUrl],
    },
  };
}

export const DC_IMPORTS: Record<string, ReactNode> = {
  NoxtillHeader: <SiteHeader />,
  NoxtillFooter: <SiteFooter />,
};

function isImport(n: DcNode) {
  return typeof n !== "string" && n[0] === "dc-import";
}

/** A design's own top-level <header> (features, agents, etc.) — replaced by the site-wide SiteHeader. */
function isDesignHeader(n: DcNode) {
  return typeof n !== "string" && n[0] === "header";
}

/** A design's own top-level <footer> (Home has one) — replaced by the site-wide SiteFooter. */
function isDesignFooter(n: DcNode) {
  return typeof n !== "string" && n[0] === "footer";
}

/** The design's top-level nodes other than the shared header/footer imports and its own header/footer. */
export function dcBody(page: DcPageData): DcNode[] {
  return page.tree.filter((n) => !isImport(n) && !isDesignHeader(n) && !isDesignFooter(n) && !(typeof n === "string" && !n.trim()));
}

/** True when any <main> exists anywhere in the tree (UX-17). */
function hasMain(nodes: DcNode[]): boolean {
  return nodes.some((n) => {
    if (typeof n === "string") return false;
    return n[0] === "main" || hasMain(n[2]);
  });
}

/** Add id="main" to the first <main> in the tree, if it lacks one (UX-17). */
function ensureMainId(nodes: DcNode[]): DcNode[] {
  let done = false;
  const walk = (ns: DcNode[]): DcNode[] =>
    ns.map((n) => {
      if (typeof n === "string") return n;
      if (!done && n[0] === "main") {
        done = true;
        return n[1].id ? n : ["main", { ...n[1], id: "main" }, n[2]];
      }
      return [n[0], n[1], walk(n[2])];
    });
  return walk(nodes);
}

/**
 * A marketing page rendered from its design. The header import renders as SiteHeader and the page
 * always ends with SiteFooter; everything else renders inside `.dcx` with the design's own (scoped) CSS. Pages with
 * component logic pass `body` (a client DcHost); static pages render on the server.
 */
export function DcPage({
  page,
  body,
  effects = [],
  ctx,
  withHeader,
  fontClass,
  fitDesign,
}: {
  page: DcPageData;
  body?: ReactNode;
  effects?: string[];
  /** Render context for the server-rendered body (node swaps). */
  ctx?: DcContext;
  /** Force the site header (imported pages had their own nav stripped). Default: the design's import. */
  withHeader?: boolean;
  /** Extra font-variable classes for the body wrapper (fonts the design loads). */
  fontClass?: string;
  /** Scale the 1500px-wide design down to the window on screens narrower than it (dc-responsive.css). */
  fitDesign?: boolean;
}) {
  const imports = page.tree.filter(isImport) as [string, Record<string, string>, DcNode[]][];
  const header = withHeader ?? (imports.some((n) => n[1].name === "NoxtillHeader") || true);
  const hasFit1040 = effects.includes("fit1040") || effects.includes("fit1040Md");
  // UX-17: exactly one <main> landmark, targeted by the skip link (#main). Designs that
  // already carry a <main> keep it (id added when missing); designs without one get their
  // body wrapped. Pages with a client `body` carry their own <main id="main"> in the design.
  const bodyNodes = dcBody(page);
  const bodyHasMain = hasMain(bodyNodes);
  return (
    <div data-theme="light">
      {(page.head.jsonLd ?? []).map((ld, i) => (
        <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: ld }} />
      ))}
      {header ? DC_IMPORTS.NoxtillHeader : null}
      <div className={`dcx ${jakarta.variable}${fontClass ? " " + fontClass : ""}${fitDesign ? " dcx-fit" : ""}${hasFit1040 ? " dcx-fit1040" : ""}`}>
        <style dangerouslySetInnerHTML={{ __html: page.css }} />
        {body ??
          (bodyHasMain ? (
            renderDc(ensureMainId(bodyNodes), {}, ctx)
          ) : (
            <main id="main">{renderDc(bodyNodes, {}, ctx)}</main>
          ))}
      </div>
      {/* Every marketing page keeps the existing site footer, whatever footer the design shows. */}
      {DC_IMPORTS.NoxtillFooter}
      <DcEffects effects={[...page.effects, ...effects]} />
    </div>
  );
}
