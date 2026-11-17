import { NextResponse } from "next/server";
import { submitToIndexNow } from "@/lib/seo/indexnow";
import { SITE_URL } from "@/lib/seo/site";
import { timingSafeEqual } from "node:crypto";

export const runtime = "nodejs";

function tokenOk(header: string | null): boolean {
  const expected = process.env.INDEXNOW_SUBMIT_TOKEN;
  if (!expected || !header?.startsWith("Bearer ")) return false;
  const a = Buffer.from(header.slice(7));
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(req: Request) {
  if (!tokenOk(req.headers.get("authorization"))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = (await req.json().catch(() => null)) as { urls?: unknown } | null;
  const urls = Array.isArray(body?.urls) ? body.urls.filter((u): u is string => typeof u === "string") : [];
  // Only this site's URLs, max 100 per call.
  const valid = urls.filter((u) => u.startsWith(`${SITE_URL}/`) || u === SITE_URL).slice(0, 100);
  if (valid.length === 0) return NextResponse.json({ error: "No valid urls" }, { status: 400 });
  const result = await submitToIndexNow(valid);
  return NextResponse.json({ submitted: valid.length, status: result.status }, { status: result.ok ? 200 : 502 });
}
