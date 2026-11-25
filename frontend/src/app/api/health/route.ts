import { NextResponse } from "next/server";

/**
 * P1-06 — GET /api/health: the web tier's liveness alias, 200 + minimal
 * {"status":"ok"} and nothing else (no version, uptime, or dependency detail).
 *
 * Why a Next.js route handler instead of a backend change: the backend
 * already serves health — `GET /api/v1/health` returns
 * `{status:"ok", timestamp, uptime}` and `GET /api/v1/health/ready` is the
 * DB/Redis readiness probe (`backend/src/app.controller.ts`,
 * `backend/src/common/health/readiness.service.ts`). But `GET /api/health`
 * 404s: the frontend rewrites `/api/:path*` to the backend's `/api/:path*`
 * (`frontend/next.config.ts` `rewrites()`), and Nest has no `api/health`
 * route — only `health` and `api/v1/health`. A route handler takes
 * precedence over the rewrite, so this file is what answers `/api/health`.
 * (`next.config.ts` is not edited by this snapshot.)
 *
 * Limitation, stated plainly: this handler answers for the web tier only —
 * it returns ok even if the backend is down. It is a liveness alias, not a
 * backend probe. Uptime monitoring that must know the backend is up should
 * keep probing `GET /api/v1/health/ready` (200 only when the database
 * answers, 503 otherwise), which is also the compose healthcheck.
 *
 * Footer link (recorded for P1-06): the footer "Status" link points to
 * `/status` (`frontend/src/lib/marketing/footer-links.ts`, Resources
 * column), not to any `/api/health` URL — so this alias does not change
 * what the footer links to. `/status` itself is already wired to a real
 * health source: `GET /api/v1/public/legal/status`
 * (`backend/src/legal-public/legal-public.service.ts` `status()` — live
 * `SELECT 1` against the database), rendered by
 * `frontend/src/app/status/status-view.tsx`. See snap-o/README.md §P1-10.
 */
export async function GET() {
  return NextResponse.json({ status: "ok" });
}
