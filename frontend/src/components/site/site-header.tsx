"use client";

import { jakarta } from "@/components/site/legal/fonts";
import type { DcNode } from "@/components/site/dc/dc-render";
import { DcHost } from "@/components/site/dc/dc-host";
import type { DcPageData } from "@/components/site/dc/dc-render";
import { HeaderLogic } from "@/lib/marketing/dc/logic/header-logic";
import header from "@/lib/marketing/dc/pages/header.json";
import "@/components/site/dc/dc.css";

const PAGE = header as unknown as DcPageData;
const PROPS = { previewMenu: "none", forceMobile: false, collapseUtility: true };

type DcElement = [string, Record<string, string>, DcNode[]];

function isDcElement(node: DcNode): node is DcElement {
  return (
    Array.isArray(node) &&
    node.length === 3 &&
    typeof node[0] === "string" &&
    node[1] !== null &&
    typeof node[1] === "object" &&
    !Array.isArray(node[1]) &&
    Array.isArray(node[2])
  );
}

function authLink(href: string, label: string, primary = false, mobile = false): DcElement {
  const height = mobile ? 48 : 28;
  return [
    "a",
    {
      href,
      style: primary
        ? `display:flex; align-items:center; justify-content:center; height:${height}px; padding:0 18px; border:1px solid #0C4B3B; border-radius:999px; background:#0C4B3B; color:#FFFFFF; font-size:${mobile ? 15 : 12.5}px; font-weight:600; white-space:nowrap`
        : `display:flex; align-items:center; justify-content:center; height:${height}px; padding:0 15px; border:1px solid #D8E2DC; border-radius:999px; background:#FFFFFF; color:#0C4B3B; font-size:${mobile ? 15 : 12.5}px; font-weight:600; white-space:nowrap`,
    },
    [label],
  ];
}

/** Keep account actions in the primary desktop row and at the bottom of the mobile drawer. */
function withDesktopAuthLinks(nodes: DcNode[]): DcNode[] {
  const visit = (node: DcNode, inDesktopHeader = false): DcNode => {
    if (typeof node === "string") return node;
    if (!isDcElement(node)) {
      return (node as unknown as DcNode[]).map((child) => visit(child, inDesktopHeader)) as unknown as DcNode;
    }

    const [tag, attrs, children] = node;
    const isDesktopHeader =
      inDesktopHeader || attrs.className?.split(/\s+/).includes("nx-desktop-header");
    const renderedChildren = children.map((child) => visit(child, isDesktopHeader));
    const style = attrs.style ?? "";
    const isDesktopUtilityBar =
      isDesktopHeader &&
      tag === "div" &&
      style.startsWith("max-width:1320px; height:100%;") &&
      style.includes("justify-content:flex-end");

    if (isDesktopUtilityBar) {
      return [
        tag,
        attrs,
        renderedChildren.filter(
          (child) =>
            !(
              isDcElement(child) &&
              ["/login", "/signup"].includes(child[1].href ?? "")
            ),
        ),
      ];
    }

    const isMobileCtaPanel =
      !isDesktopHeader &&
      tag === "div" &&
      style.startsWith("margin-top:auto; padding:20px 16px 24px;");
    if (isMobileCtaPanel) {
      const panelChildren = renderedChildren.filter(
        (child) => !(isDcElement(child) && child[1].href === "/book-a-demo"),
      );
      return [
        tag,
        attrs,
        [
          authLink("/login", "Sign In", false, true),
          authLink("/signup", "Get Started Free", true, true),
          "\n        ",
          ...panelChildren,
        ],
      ];
    }

    const isDesktopActionRow =
      isDesktopHeader &&
      tag === "div" &&
      style.startsWith("display:flex; align-items:center; gap:10px; flex-shrink:0");
    if (isDesktopActionRow) {
      const actionRowChildren = renderedChildren.filter(
        (child) =>
          !(
            isDcElement(child) &&
            ["/book-a-demo", "/login", "/signup"].includes(child[1].href ?? "")
          ),
      );
      return [
        tag,
        attrs,
        [
          ...actionRowChildren,
          authLink("/login", "Sign In"),
          "\n        ",
          authLink("/signup", "Get Started Free", true),
        ],
      ];
    }

    return [tag, attrs, renderedChildren];
  };

  return nodes.map((node) => visit(node));
}

const SITE_TREE = withDesktopAuthLinks(PAGE.tree);

/**
 * Site-wide marketing header — `docs/Noxtill Header Build/NoxtillHeader.dc.html`: utility bar
 * (collapses on scroll), mega menus for Platform / AI & Intelligence / Solutions / Industries /
 * Resources, and the mobile drawer below 1180px.
 */
export function SiteHeader() {
  return (
    <div className={`dcxh ${jakarta.variable}`} style={{ position: "sticky", top: 0, zIndex: 60 }}>
      <style dangerouslySetInnerHTML={{ __html: PAGE.css }} />
      <DcHost tree={SITE_TREE} logic={HeaderLogic} props={PROPS} />
    </div>
  );
}
