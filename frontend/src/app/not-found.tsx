import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";

/**
 * P1-09: the 404 page. Rendered by Next.js inside the root layout (which
 * already provides the skip link), so this file only owns the header, the
 * <main> landmark and the footer. The title comes from generateMetadata-style
 * `metadata` only — no literal <title> in JSX — so the document has exactly
 * one <title> (the duplicate-<title> defect this page fixes).
 */
export const metadata: Metadata = {
  title: "Page not found | Noxtill",
  description:
    "The page you were looking for doesn't exist or was moved. Go to the Noxtill homepage or search the help centre.",
  robots: { index: false, follow: true },
};

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main
        id="main"
        style={{
          background: "#FAF7F0",
          color: "#182420",
          padding: "96px 24px 120px",
          textAlign: "center",
        }}
      >
        <p
          style={{
            margin: "0 0 12px",
            fontSize: 13,
            fontWeight: 700,
            letterSpacing: "0.14em",
            textTransform: "uppercase",
            color: "#4A5A53",
          }}
        >
          404
        </p>
        <h1
          style={{
            margin: "0 0 12px",
            fontSize: "clamp(30px, 9vw, 54px)",
            lineHeight: 1.15,
            fontWeight: 800,
            letterSpacing: "-0.02em",
          }}
        >
          Page not found
        </h1>
        <p
          style={{
            margin: "0 auto 28px",
            maxWidth: 520,
            fontSize: 16,
            lineHeight: 1.6,
            color: "#4A5A53",
          }}
        >
          The page you were looking for doesn&rsquo;t exist or was moved. You can go back to the
          homepage or search the help centre.
        </p>
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 12,
            justifyContent: "center",
            alignItems: "center",
            marginBottom: 28,
          }}
        >
          <Link
            href="/"
            style={{
              display: "inline-flex",
              alignItems: "center",
              minHeight: 44,
              padding: "0 22px",
              borderRadius: 999,
              background: "#0C4B3B",
              color: "#FFFFFF",
              fontSize: 15,
              fontWeight: 700,
              textDecoration: "none",
            }}
          >
            Go to homepage
          </Link>
        </div>
        {/*
          Search submits to /help with ?q=… as a plain GET, so it works without
          JavaScript. NOTE: /help's search UI is JS-driven; whether it pre-fills
          from the q parameter is unverified — check on staging.
        */}
        <form
          method="get"
          action="/help"
          role="search"
          style={{
            display: "flex",
            gap: 8,
            maxWidth: 480,
            margin: "0 auto",
            textAlign: "left",
          }}
        >
          <label
            htmlFor="nf-search"
            style={{
              position: "absolute",
              width: 1,
              height: 1,
              overflow: "hidden",
              clip: "rect(0 0 0 0)",
              whiteSpace: "nowrap",
            }}
          >
            Search the help centre
          </label>
          <input
            id="nf-search"
            name="q"
            type="search"
            placeholder="Search help…"
            style={{
              flex: 1,
              minWidth: 0,
              minHeight: 44,
              padding: "0 14px",
              border: "1px solid #D8E2DC",
              borderRadius: 12,
              background: "#FFFFFF",
              color: "#182420",
              font: "inherit",
              fontSize: 15,
            }}
          />
          <button
            type="submit"
            style={{
              minHeight: 44,
              padding: "0 18px",
              border: "1px solid #D8E2DC",
              borderRadius: 12,
              background: "#FFFFFF",
              color: "#0C4B3B",
              font: "inherit",
              fontSize: 15,
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Search
          </button>
        </form>
      </main>
      <SiteFooter />
    </>
  );
}
