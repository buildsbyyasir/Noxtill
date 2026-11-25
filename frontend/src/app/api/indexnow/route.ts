import { NextRequest, NextResponse } from "next/server";
import { submitToIndexNow } from "@/lib/seo/indexnow";
import { SITE_URL } from "@/lib/seo/site";
import {
  errorResponse,
  methodNotAllowedResponse,
} from "@/lib/api-error-response";

/**
 * POST /api/indexnow — submit changed URLs to Bing IndexNow.
 * Drop-in: app/api/indexnow/route.ts
 *
 * Security:
 *  - This route is NOT public. It requires the same bearer token as
 *    the deploy hook: Authorization: Bearer <INDEXNOW_SUBMIT_TOKEN>,
 *    a server-only env var (no NEXT_PUBLIC_ prefix). Without it the
 *    route returns 401 and submits nothing. Anyone could otherwise
 *    spam Bing with Noxtill's key.
 *  - The IndexNow API key itself (INDEXNOW_API_KEY) never leaves the
 *    server and is never returned in a response.
 *  - Only URLs on https://noxtill.com are accepted, max 100 per call.
 *    Anything else is rejected with 400.
 *  - Intended callers: the CMS / deploy pipeline after a page is
 *    published or updated — e.g. curl after a pricing change:
 *      curl -X POST https://noxtill.com/api/indexnow \
 *        -H "Authorization: Bearer $INDEXNOW_SUBMIT_TOKEN" \
 *        -H "Content-Type: application/json" \
 *        -d '{"urls":["https://noxtill.com/pricing"]}'
 *
 * Response 200 does NOT mean Bing indexed the page. It means Bing
 * accepted the notification. Indexing is confirmed only in Bing
 * Webmaster Tools.
 *
 * P1-05: every error here now uses the standard envelope
 * {error:{code, message, requestId}} (see @/lib/api-error-response),
 * matching the backend (/api/v1) shape — previously the errors were bare
 * {error: "<string>"} and GET returned a 405 with an empty body.
 */
export async function POST(req: NextRequest) {
  const submitToken = process.env.INDEXNOW_SUBMIT_TOKEN;
  if (!submitToken) {
    return errorResponse(
      "INDEXNOW_NOT_CONFIGURED",
      "IndexNow submission is not configured (INDEXNOW_SUBMIT_TOKEN missing).",
      503,
      req,
    );
  }
  const auth = req.headers.get("authorization") ?? "";
  if (auth !== `Bearer ${submitToken}`) {
    return errorResponse("UNAUTHORIZED", "Unauthorized.", 401, req);
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return errorResponse("INVALID_JSON", "Invalid JSON body.", 400, req);
  }
  const urls = (body as { urls?: unknown })?.urls;
  if (!Array.isArray(urls) || urls.length === 0 || urls.length > 100) {
    return errorResponse(
      "INVALID_URLS",
      "Provide urls as an array of 1–100 URLs.",
      400,
      req,
    );
  }
  const invalid = urls.filter(
    (u) => typeof u !== "string" || !u.startsWith(`${SITE_URL}/`) && u !== SITE_URL,
  );
  if (invalid.length > 0) {
    return errorResponse(
      "INVALID_URLS",
      "Only https://noxtill.com URLs are accepted.",
      400,
      req,
      { invalid },
    );
  }

  const result = await submitToIndexNow(urls as string[]);
  return NextResponse.json(result, { status: result.ok ? 200 : 502 });
}

// No GET: do not let the key or submission be triggered by a browser visit.
export async function GET(req: NextRequest) {
  return methodNotAllowedResponse(req, ["POST"]);
}

export async function PUT(req: NextRequest) {
  return methodNotAllowedResponse(req, ["POST"]);
}

export async function PATCH(req: NextRequest) {
  return methodNotAllowedResponse(req, ["POST"]);
}

export async function DELETE(req: NextRequest) {
  return methodNotAllowedResponse(req, ["POST"]);
}
