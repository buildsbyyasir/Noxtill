"use client";

// Adapted from bodies/np/features--follow-ups-and-reminders.tsx for the new quotations page.
import { DcHost } from "../../dc-host";
import type { DcNode } from "../../dc-render";
import { Logic } from "@/lib/marketing/dc/logic/np/features--quotations";

export function Body_features_quotations({ tree, props }: { tree: DcNode[]; props?: Record<string, unknown> }) {
  return <DcHost tree={tree} logic={Logic} props={props} />;
}
