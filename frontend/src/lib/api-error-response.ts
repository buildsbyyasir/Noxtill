import { NextResponse } from "next/server";

/**
 * Standard JSON error envelope for the Next.js route handlers, matching the
 * backend (`/api/v1`) shape enforced by
 * `backend/src/common/filters/http-exception.filter.ts`:
 *
 *   { "error": { "code": "...", "message": "...", "requestId": "..." } }
 *
 * `requestId` echoes an incoming `X-Request-Id` header when it is a safe
 * token (same `SAFE_ID` shape as `backend/src/common/request-id.middleware.ts`),
 * otherwise a fresh UUID is generated so every error can be matched to a
 * server log line. `details` is the same optional field the backend filter
 * carries (e.g. a usage limit's context) — used sparingly, never for secrets.
 */

const SAFE_ID = /^[A-Za-z0-9._:-]{8,100}$/;

export function requestIdFrom(request?: Request): string {
  const incoming = request?.headers.get("x-request-id");
  if (incoming && SAFE_ID.test(incoming)) return incoming;
  return crypto.randomUUID();
}

export function errorResponse(
  code: string,
  message: string,
  status: number,
  request?: Request,
  details?: Record<string, unknown>,
): NextResponse {
  return NextResponse.json(
    {
      error: {
        code,
        message,
        requestId: requestIdFrom(request),
        ...(details ? { details } : {}),
      },
    },
    { status },
  );
}

/** 405 for methods a route does not implement (e.g. GET on a POST-only route). */
export function methodNotAllowedResponse(
  request: Request,
  allowedMethods: string[],
): NextResponse {
  return NextResponse.json(
    {
      error: {
        code: "METHOD_NOT_ALLOWED",
        message: "Method not allowed.",
        requestId: requestIdFrom(request),
      },
    },
    { status: 405, headers: { Allow: allowedMethods.join(", ") } },
  );
}
