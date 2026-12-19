"use client";

import { DcHost } from "../dc-host";
import type { DcContext, DcNode } from "../dc-render";
import { HeroSection } from "@/components/site/hero-section";
import { HomeLogic } from "@/lib/marketing/dc/logic/home-logic";

/** Page body bound to the design's component logic (client-side state, timers, observers). */
export function HomeBody({ tree }: { tree: DcNode[] }) {
  const context: DcContext = {
    replace(node, key) {
      if (node[0] === "section" && node[1]["aria-labelledby"] === "hero-h") {
        return <HeroSection key={key} />;
      }
      return undefined;
    },
  };

  return <DcHost tree={tree} logic={HomeLogic} ctx={context} />;
}
