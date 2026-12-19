# Production Deploy Checklist

Produced by INT-015, the final ticket in `docs/PROJECT_PLAN.md`. This is the concrete
readiness gate for taking Noxtill to a live production deployment — every env var it needs,
the state of this dev environment's own `.env` against that list, the security audit this
ticket ran (spec §6), infra requirements, deploy steps, and a rollback note.

## 1. Environment variables

"Populated" means this dev environment's `backend/.env` has a real, working value. "Disclosed
placeholder" means the code path is real and reaches the actual external call, but needs a
real credential to complete — the standard this whole project held every external integration
to. A production deploy must replace every placeholder row before going live.

### Core / auth

| Var | Status here | Notes |
|---|---|---|
| `DATABASE_URL` | Populated (local MySQL) | Production: managed MySQL 8.0+ connection string. |
| `JWT_SECRET` | Populated (real 32-byte random) | Regenerated this ticket; was an 11-char dev placeholder. Boot-time `validateEnv()` in `main.ts` refuses to start in `NODE_ENV=production` if this is missing, short, or a known placeholder. |
| `JWT_REFRESH_SECRET` | Populated (real 32-byte random) | Same validation as above. |
| `JWT_ACCESS_TTL` / `JWT_REFRESH_TTL` | Populated (`15m` / `7d`) | No change needed for production. |
| `LOGIN_MAX_ATTEMPTS` / `LOGIN_LOCK_MINUTES` | Populated (`5` / `15`) | Brute-force lockout, already enforced. |
| `PORT` | Populated (`5000`) | Set by the hosting platform in most PaaS setups. |
| `CORS_ALLOWLIST` | Populated (dev-only value) | **Must** be updated to the real production frontend origin(s) before launch. |

### Redis / queues

| Var | Status here | Notes |
|---|---|---|
| `REDIS_HOST` / `REDIS_PORT` | Configured, but **no Redis reachable in this dev environment** | Every BullMQ-backed feature (message sends, nightly close, exports, campaigns, webhook processing) needs a real Redis reachable at boot. CI's `ci.yml` runs against a real Redis 7 service container. Production needs a real managed Redis instance. |

### S3 / file storage

| Var | Status here | Notes |
|---|---|---|
| `S3_BUCKET` / `S3_REGION` / `S3_FORCE_PATH_STYLE` | Populated (dev bucket name only) | |
| `S3_ENDPOINT` | Empty | Only needed for an S3-compatible non-AWS provider (MinIO, R2, etc). Leave empty for real AWS S3. |
| `S3_ACCESS_KEY_ID` / `S3_SECRET_ACCESS_KEY` | **Disclosed placeholder (empty)** | All PDF/export/QR-poster generation reaches a real `PutObject` call and fails cleanly without these. |

### Messaging

| Var | Status here | Notes |
|---|---|---|
| `META_WA_TOKEN` / `META_WA_PHONE_ID` / `META_APP_SECRET` | **Disclosed placeholder (empty)** | WhatsApp send + webhook signature verification both real; webhook now fails closed (503) without `META_APP_SECRET`, matching this ticket's security fix. |
| `META_WA_VERIFY_TOKEN` | Populated (dev value) | Rotate for production. |
| `TWILIO_ACCOUNT_SID` / `TWILIO_AUTH_TOKEN` / `TWILIO_FROM_NUMBER` | **Disclosed placeholder (empty)** | SMS fallback channel + webhook; same fail-closed behavior as Meta. |
| `EMAIL_PROVIDER_KEY` | Set locally (2026-10-03) | **Resend** API key (the code calls `api.resend.com`, not Postmark). Transactional + campaign sends both real. |
| `EMAIL_FROM_ADDRESS` | Populated (dev value) | Rotate to a real verified sending domain. |
| `EMAIL_WEBHOOK_SECRET` | Populated (dev value) | Shared-secret check now uses constant-time comparison (`safeEqual`) and fails closed if unset — rotate for production. |

### AI

| Var | Status here | Notes |
|---|---|---|
| `OPENAI_API_KEY` | Empty locally | AI Model Routing primary for the Easy and Medium tiers, fallback for Hard. Also live phone audio, speech-to-text and image generation. |
| `ANTHROPIC_API_KEY` | Empty locally | AI Model Routing primary for the Hard tier, fallback for Easy, Medium and Vision. |
| `GEMINI_API_KEY` | Empty locally | AI Model Routing primary for the Vision service (Photo Digitizer, chat image attachments). |
| `AI_TEXT_PROVIDER` | Unset | Testing only. `gemini` sends every text tier to Gemini first (normal primary becomes the fallback), so text AI runs on `GEMINI_API_KEY` alone. Free-tier Gemini has low rate limits and Google may use free-tier prompts to improve its products: test businesses only. For launch, add the OpenAI/Anthropic keys and remove this variable. |

Models per tier are set only in `backend/src/ai/routing/ai-routing.config.ts`. A provider with no key is skipped and its fallback is used; with no key on either side of a route, that AI feature returns its clean "not configured" error. Every call is logged to `ai_usage`.

### Marketing external lookups

| Var | Status here | Notes |
|---|---|---|
| `GOOGLE_PLACES_API_KEY` | **Disclosed placeholder (empty)** | Competitor rating snapshots. |
| `SERPAPI_KEY` | **Disclosed placeholder (empty)** | Keyword rank tracking. |

### Integrations Hub (Module 18)

| Var | Status here | Notes |
|---|---|---|
| `FRONTEND_URL` | Populated (dev value) | Used to build OAuth-callback redirect targets — must be the real production frontend origin. |
| `BACKEND_URL` | Populated (dev value) | Used to build the OAuth `redirect_uri` sent to each provider — must be the real production API origin, and must be registered with each provider's app console. |
| `INTEGRATIONS_TOKEN_KEY` | Populated (real random, self-issued) | AES-256-GCM key encrypting stored OAuth tokens at rest. Generate a fresh value for production — do not reuse this dev key. |
| `INTEGRATIONS_STATE_SECRET` | Populated (real random, self-issued) | Signs the OAuth `state` param. Generate a fresh production value. |
| `EMAIL_UNSUBSCRIBE_SECRET` | Populated (real random, self-issued) | Signs unsubscribe links. Generate a fresh production value. |
| `GOOGLE_OAUTH_CLIENT_ID` / `GOOGLE_OAUTH_CLIENT_SECRET` / `GOOGLE_ADS_DEVELOPER_TOKEN` | **Disclosed placeholder (empty)** | Requires a real registered Google Cloud OAuth app + Google Ads developer-token approval — an account-creation step, not a code gap. |
| `META_ADS_APP_ID` / `META_ADS_APP_SECRET` | **Disclosed placeholder (empty)** | Requires a real registered Meta developer app. |
| `TIKTOK_ADS_APP_ID` / `TIKTOK_ADS_APP_SECRET` | **Disclosed placeholder (empty)** | Requires a real registered TikTok for Business developer app. |

### Billing

| Var | Status here | Notes |
|---|---|---|
| `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET` | **Disclosed placeholder (empty)** | Checkout + webhook both real; webhook already fails closed (503) without the secret, same as every other provider. |
| `JAZZCASH_MERCHANT_ID` | **Disclosed placeholder (empty)** | Second `PaymentGatewayAdapter` — deliberate structural stub proving the abstraction holds for a second gateway; needs real merchant credentials to go live. |

## 2. Security checklist (spec §6) — audit run this ticket

| Item | Verdict | Fix applied / reasoned exception |
|---|---|---|
| Webhook signature verification, all providers | **Fixed** | Meta and Twilio previously failed *open* (skipped verification silently if the secret env var was unset); now both fail closed with a `503 SERVICE_UNAVAILABLE` if unconfigured, matching Stripe's already-correct pattern. Email webhook's plain `!==` compare replaced with the existing constant-time `safeEqual` helper, same fail-closed treatment. |
| Customer PII erasure — role-gated | **Fixed** | `DELETE /customers/:id` had no `@Roles` metadata at all (any authenticated role, including staff, could erase PII). Added `@Roles(Role.owner, Role.manager)`, matching the plan's own RBAC rule. Verified live: staff → 403, owner → 200. |
| No card data stored | **Verified clean** | Grepped the full schema/codebase for card-shaped fields; Stripe Checkout is a hosted page, nothing card-shaped ever touches this backend. |
| Bearer tokens / secrets ≥22 chars | **Fixed, with one documented exception** | JWT secrets rotated from dev placeholders (11/19 chars) to real random 32-byte values; a boot-time `validateEnv()` refuses to start in production with a missing/short/placeholder secret. All randomly-generated tokens (review-request, reschedule, integration HMAC secrets) are already ≥32 chars. **Exception**: the staff temp password (bumped 12→16 hex chars this ticket) stays intentionally under 22 — it's a single-use, human-relayed credential a new hire has read out to them, not a bearer token; a 22+-char value would be impractical to relay verbally/via chat for negligible real security benefit against a single-use secret. |
| Helmet / CORS / HTTPS | **Verified clean, pre-existing** | `main.ts` already applies helmet and a CORS allowlist (`CORS_ALLOWLIST` env var); HTTPS termination is an infra/hosting-platform concern, not application code — see §3 below. |
| No-PII logging | **Fixed** | Four log lines (`whatsapp.service.ts`, `sms.service.ts`, `email.service.ts`, `email-campaigns.service.ts`) printed raw customer phone numbers/emails at debug/warn level. All four now log only `providerRef`/status, matching the already-correct pattern in `message-worker.processor.ts`. |
| Rate limiting / brute-force lockout | **Verified clean, pre-existing** | `BusinessThrottlerGuard` globally applied (keyed by businessId); `User.failedLoginAttempts`/`lockedUntil` actively enforced in `auth.service.ts`. |
| Backup + restore drill in CI | **Built** | `backend/scripts/backup-restore-drill.sh` (real `mysqldump` / `mysql` restore, verified via a deterministic canary-row count, not just exit codes) wired as a CI job step in `.github/workflows/ci.yml` against the CI MySQL service container. Not locally dry-run in this dev environment — no `mysqldump`/`mysql` client tools are on this machine's `PATH`. |
| CI pipeline | **Built** | `.github/workflows/ci.yml` — MySQL 8.0 + Redis 7 service containers, lint + `tsc --noEmit` + unit tests + the new real e2e suite (backend), lint + `tsc --noEmit` + build (frontend). Not yet pushed/triggered on the real remote — see §5. |
| Real e2e regression suite | **Built and green** | `backend/test/journey.e2e-spec.ts` drives the real signup→product→sale→nightly-close→review-request journey against the real (local) MySQL via a full `AppModule` boot + `supertest`. Passes locally (`2 suites / 6 tests`, ~7s). |

## 3. Infrastructure requirements

- **MySQL** 8.0+ (schema uses standard Prisma-generated DDL; native `FULLTEXT` indexes power search/customer lookup — see `docs/DATABASE.md`; confirm `innodb_ft_min_token_size` is lowered from the 4-char default on the target instance so short product codes/names stay searchable).
- **Redis** 5+ (BullMQ requires ≥5.0.0 — confirmed live this ticket: the old bundled Windows Redis port on this dev machine reports as v3.0.504 and is incompatible; a real modern Redis is required, not just "any Redis binary").
- **S3-compatible object storage** bucket, with a real access key pair.
- **CI runner** with MySQL + Redis 7 service-container support (GitHub Actions, as configured in `.github/workflows/ci.yml`).
- **TLS/HTTPS termination** at the load balancer / reverse proxy / hosting platform — the application itself does not terminate TLS.
- **A registered OAuth app per provider** actually being launched with (Google, Meta, TikTok) — each is a real account-creation step with that provider, not a deploy-time config value alone.

## 4. Deploy steps

1. Provision MySQL, Redis, and an S3 bucket; populate every env var in §1 with real production values (never reuse this dev environment's self-issued secrets — `INTEGRATIONS_TOKEN_KEY`, `INTEGRATIONS_STATE_SECRET`, `EMAIL_UNSUBSCRIBE_SECRET`, `JWT_SECRET`, `JWT_REFRESH_SECRET` all need fresh values).
2. Set `NODE_ENV=production` — this activates `validateEnv()`'s hard-fail behavior for weak JWT secrets at boot.
3. Run `npx prisma migrate deploy` against the production database.
4. Deploy the backend; confirm it boots (check logs for `validateEnv()` warnings/failures) and `GET /api/v1/` returns `200 "Hello World!"` as a basic liveness check.
5. Deploy the frontend (`next build` + start), pointed at the real backend origin via its API base URL config.
6. Update `CORS_ALLOWLIST` (backend) and `FRONTEND_URL`/`BACKEND_URL` (backend, for OAuth redirects) to the real production origins — do this *before* announcing the OAuth-based integrations as available, since a stale value silently breaks every provider's callback.
7. Smoke-test the same core journey this ticket verified locally: signup → create a product → complete a sale → confirm it appears in the nightly-close aggregate → confirm a review-request token resolves on `/r/:token`.
8. Confirm the CI pipeline is green on the deployed commit before considering the release final.

## 5. Rollback

- Database migrations are additive-only so far (no destructive migrations exist in this project's history) — a rollback of application code does not require a corresponding down-migration in the common case. If a future migration ever needs to be destructive, write and test its down-migration before shipping it.
- Standard rollback path: redeploy the previous known-good backend/frontend build artifacts (container image tag or equivalent); no manual DB intervention needed unless the rolled-back release depended on a schema change the previous version doesn't understand, in which case restore from the most recent verified backup (§2's drill) rather than attempting a manual down-migration under time pressure.
- Because JWT secrets were rotated this ticket, note for any future secret rotation: rotating `JWT_SECRET`/`JWT_REFRESH_SECRET` invalidates every existing session immediately (expected, not a bug) — plan rotations for low-traffic windows and communicate them, since every logged-in user will be forced to log in again.

## 6. Known gaps at time of writing (disclosed, not silently carried forward)

- No Redis is reachable in this local dev environment, so BullMQ-dependent live checks (message sends completing, campaign fan-out, exports) were verified up to the point of enqueueing — real code, real DB writes, blocked only by the missing local Redis. The real e2e suite mocks the queue call specifically to prove the rest of the journey end-to-end despite this.
- The CI pipeline and backup/restore drill are built and believed correct (standard, well-established `mysqldump`/`mysql`/GitHub Actions service-container patterns) but have not yet been observed running green, since that requires pushing `.github/workflows/ci.yml` to the real `origin` remote to trigger a real Actions run — a shared-visibility action requiring separate user confirmation, not bundled into this ticket's own completion.
- 5 of the 6 Module 18 integration connectors (everything except Email) have real, correctly-shaped OAuth flow code but cannot complete a live connection in any environment without a real registered developer app with Google/Meta/TikTok — an account-creation step outside this project's code, not a code gap.


Noxtill — Pre-Launch Checklist
Everything below is real, working code that just needs a real credential, account, or infra resource to go live. Nothing on this list is a code gap — it's account creation, credential rotation, and infra provisioning.

1. External API keys / accounts needed
#	What	Used for	Get it from
1	Anthropic API key	AI Assistant (streaming chat), reviews AI-draft, what-if analysis, branch advisor, business-type AI-mapping	console.anthropic.com
2	Stripe secret key + webhook secret	Checkout, plan/subscription billing	dashboard.stripe.com (start in test mode)
3	JazzCash merchant ID	Second payment gateway (regional) — structurally ready, needs real merchant account	JazzCash business onboarding
4	AWS S3 (or S3-compatible) access key + secret	Every generated file: invoices, statements, reports, exports, QR posters	AWS IAM, or R2/MinIO if avoiding AWS
5	Meta WhatsApp Cloud API token + phone number ID + app secret	Primary messaging channel	developers.facebook.com (WhatsApp Business Platform)
6	Twilio account SID + auth token + from-number	SMS fallback channel	twilio.com
7	Resend API key (code uses Resend, not Postmark)	Transactional email + email marketing campaigns	resend.com
8	Google Places API key	Competitor rating snapshots	Google Cloud Console
9	SerpApi key	Keyword rank tracking	serpapi.com
2. OAuth app registrations needed (Module 18 — Integrations Hub)
These 5 connectors have real, correctly-written OAuth code, but each needs an actual registered developer app before a business can connect one:

 Google Cloud OAuth app (client ID + secret) — powers My Business, Google Ads, and Merchant Center connectors
 Google Ads developer token — separate approval process on top of the OAuth app, required for every Ads API call
 Meta developer app (app ID + secret, distinct from the WhatsApp app above) — powers Meta Ads connector
 TikTok for Business developer app (app ID + secret) — powers TikTok Ads connector
Only Email is fully deep and live-ready today — it just needs the Resend key from the table above, no OAuth app required.

3. Infrastructure to provision
 Managed Redis, version ≥5.0 — confirmed this week the wrong version silently breaks BullMQ; don't reuse an old/legacy Redis instance
 Managed MySQL 8.0+ with `innodb_ft_min_token_size` lowered from its 4-char default (used by the native FULLTEXT search/customer lookup — see `docs/DATABASE.md`)
 S3-compatible object storage bucket
 TLS/HTTPS termination at the load balancer or hosting platform (the app itself doesn't terminate TLS)
 CI runner capable of MySQL + Redis service containers (GitHub Actions config is already written — see below)
4. Secrets to generate fresh for production (never reuse dev values)
 JWT_SECRET / JWT_REFRESH_SECRET — production boot will refuse to start if these are weak or placeholder, by design
 INTEGRATIONS_TOKEN_KEY — encrypts stored OAuth tokens at rest
 INTEGRATIONS_STATE_SECRET — signs the OAuth callback state param
 EMAIL_UNSUBSCRIBE_SECRET — signs unsubscribe links
5. Config values that must point at real production URLs
 CORS_ALLOWLIST → real production frontend origin(s)
 FRONTEND_URL / BACKEND_URL → real production origins (used to build OAuth redirect URIs — must also be registered with each provider's app console, or every OAuth callback silently breaks)
 EMAIL_FROM_ADDRESS → a real verified sending domain
6. Actions still to take
 Push .github/workflows/ci.yml to trigger a real CI run — built and believed correct, but has never actually executed (you held off on this last time, still pending)
 Run the backup/restore drill for real — the script is written but has never dry-run anywhere (no mysqldump/mysql client on this dev machine); it'll run for real the moment CI executes
 Smoke-test the core journey on the live deploy: signup → product → sale → nightly close → review request (same journey verified locally this week)
 Decide whether/when to build the deferred deep features for the 5 non-Email connectors (GMB posts, Google Ads campaign creation, Merchant feed sync, Meta creative rendering, TikTok slideshow generation) — their screens exist but stay mocked until each OAuth app is real
Not blocking launch, but worth knowing
Help-doc article URLs (HelpArticle.url, used by the AI assistant's citations) point at /help/[slug] pages that don't exist yet — citations render as plain text, not broken links, so this is cosmetic only.
Email open/click/bounce tracking: built 2026-10-03. In Resend, add a webhook to `https://<api-origin>/api/v1/webhooks/email?token=<EMAIL_WEBHOOK_SECRET>` for delivered, opened, clicked and bounced events, and turn on open/click tracking for the sending domain. Until then the funnel reads 0.

---

## 7. Update — 2026-10-03 audit (after SEO Autopilot, Autonomous Commerce and Automations)

Compared every env var the backend reads (`process.env.*` / `ConfigService.get`) with this file.
Status here is this dev machine's `backend/.env` (names checked, values never printed).

### 7.1 Status changes since §1 / §6

| Item | Now |
|---|---|
| `ANTHROPIC_API_KEY` | Set locally (2026-10-03). Workflow AI drafts, the AI agent step and SEO AI actions use it. |
| `SERPAPI_KEY` | Set locally; SEO rank tracking provider reports configured. |
| `EMAIL_PROVIDER_KEY` | Set locally. |
| Redis | Reachable locally (Redis 8.10.2 built from source, running as a foreground process — not a service). Production still needs managed Redis ≥5. Full backend suite incl. `queue.integration.spec` passes against it. |
| AI model | Superseded 2026-11-12: models are routed per tier in `backend/src/ai/routing/ai-routing.config.ts`. **Confirm each provider account can access the configured model IDs and verify the prices there before launch.** |

### 7.2 Env vars used by code but not listed above (all unset locally)

| Var(s) | Powers | Needed for launch? |
|---|---|---|
| `REDIS_URL`, `REDIS_USERNAME`, `REDIS_PASSWORD`, `REDIS_TLS` | Managed-Redis connection (`common/queue/redis-connection.util.ts`) | **Yes** — use these for a managed/TLS Redis instead of host/port. |
| `PLATFORM_ADMIN_KEY` | Platform admin routes guard | **Yes** — set a fresh random value. |
| `LOCAL_STORAGE_ROOT` | Local file storage fallback when S3 isn't set | Only if not using S3. |
| `OPENAI_API_KEY` | AI Model Routing (Easy/Medium primary, Hard fallback), image generation, voice transcription | **Yes** — see §1 AI. |
| `GEMINI_API_KEY` | AI Model Routing Vision service (Photo Digitizer) | Recommended; Anthropic is the vision fallback without it. |
| `SHOPIFY_CLIENT_ID` / `_SECRET` | Shopify connector (Commerce channel listings publish/sync) | If Shopify launches. WooCommerce uses per-store keys, no env var. |
| `FACEBOOK_APP_SECRET` | Social inbox webhook + Instagram connector | If social inbox launches. |
| `TELNYX_PUBLIC_KEY`, `VOICE_TRANSFER_NUMBER`, `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` / `AWS_REGION` (Polly) | AI Phone / voice | If AI Phone launches. |
| `MAPS_PROVIDER_API_KEY` | Delivery geocoding and routing | If Deliveries launches. |
| `META_AD_LIBRARY_ACCESS_TOKEN` | Competitive ads lookup | Optional. |
| `ADS_LEADS_WEBHOOK_SECRET` | Ad lead-form webhook | If ad lead capture launches. |
| `META_WA_API_VERSION` | WhatsApp Graph API version override | Optional (has a default). |
| `NIGHTLY_CLOSE_ONLY_BUSINESS_IDS` | Limits the scheduled Nightly Close to these business ids (comma-separated) | Trial runs only. Seed the test business with `backend/scripts/nightly-close-trial-business.js`. Leave unset in production so every business gets its close. |
| `AMAZON_ADS_*`, `MICROSOFT_ADS_*` (+ developer token), `LINKEDIN_ADS_*`, `PINTEREST_ADS_*`, `REDDIT_ADS_*`, `SNAPCHAT_ADS_*` | Ad-platform connectors | Each needs a registered developer app (account step, not code). |
| `QUICKBOOKS_*`, `XERO_*` | Accounting connectors | Same — registered app per provider. |
| `BING_PLACES_*`, `YELP_*`, `APPLE_BUSINESS_CONNECT_API_KEY` | Business listings connectors | Same. |

### 7.3 New go-live checks from the recent modules

- `npx prisma migrate deploy` must apply all migrations in order on a fresh DB (local `migrate status`: up to date; the SEO link-building order issue was fixed by renaming its migration).
- Public inbound-webhook route `POST /api/v1/public/workflow-hooks/:token` must be reachable from the internet through the proxy / load balancer (the URL shown in Automations → Webhooks is built from the site origin + `/api/v1`).
- Workflow schedules, waits and retries run on the BullMQ schedule queue — they need Redis and a running backend worker.
- External data still not connected (screens say so): storefront traffic/conversion, supplier sourcing provider, payment fraud/chargeback feed, marketplace publishing beyond Shopify/WooCommerce.
- Local QA data lives in the "QA Test Business" in the dev DB only; nothing to clean up in production.
- Verified 2026-10-03: backend + frontend `tsc --noEmit` clean, `prisma migrate status` up to date, backend Jest 335 suites / 2114 tests passing.

## 8. Update — 2026-10-07 handover review (after Business Intelligence, Customer Portal, Procurement, Website & Commerce)

Verified for this update: `tsc --noEmit` clean for backend and frontend on a clean checkout of HEAD,
`next build` succeeds, full backend Jest green, every GET route in the new/changed modules answers
200 for an owner on an empty business, and the write flows were exercised over real HTTP. **Not**
verified: live AI answers (Anthropic key had no credit), and click-through browser QA of
the Business Intelligence, Customer Portal, Website and Procurement screens with real data.

> **2026-11-03, after merging `module21-contact-center` into `main`:** a from-scratch
> `prisma migrate deploy` (222 migrations) on an empty MySQL database and an upgrade of a copy of the
> dev database both complete and end in the same schema. See migration
> `20261103100000_merge_module21_enum_reconcile` for the ENUM fixes that merge needed.

### 8.1 Must be set up for the new modules
| Item | Why |
|---|---|
| `INTERNAL_BACKEND_URL` on the **frontend server** (e.g. `http://backend:5000/api/v1`) | The hosted site `/site/<slug>` is rendered on the Next server, which fetches the live deployment from the backend. Without it the page falls back to `http://127.0.0.1:5000` and every hosted site shows "not found". |
| `FRONTEND_URL` on the backend | Shown as the hosted-site address in Domains & Publishing; also used in portal/Website links. |
| Redis + a running backend worker | New BullMQ queues: `website-scheduled-publish` (every 5 min), `procurement-contract-alerts` (daily 08:00 UTC), plus the earlier workflow retention queue. Without Redis, scheduled pages never publish and contract renewal alerts never send. |
| Email provider (Resend) | Customer Portal invites and password-reset emails. |
| Express `trust proxy` behind the load balancer | Throttling keys on the client IP. Without it every visitor shares the balancer's IP, so the public-form limit (10/min) and portal-login limit (5/min) would lock out real users together. |
| Real `prisma migrate deploy` on an empty database in CI/staging | Run it in CI as well; it was verified locally on 2026-11-03 (see above). |

### 8.2 Behaviour to know before go-live
- **Custom domains are verified (real DNS TXT lookup + TLS certificate check) but traffic is not routed
  to them.** Visitors use `/site/<slug>` until the hosting proxy is configured to map a domain to a
  site. The UI says this plainly.
- **Customer Portal payments use Payments & Billing requests.** Orders are still created unpaid; staff
  send a payment request (Payments › Requests) and the portal's Quotes & payments screen shows it with
  a Pay now link to Payments' own `/pay/<token>` checkout. The portal never marks anything paid.
  The online store can do the same at checkout when the owner turns on "Ask customers to pay online"
  (Website › Store options) and Payments has a payment-link method (by default, Bank transfer): each
  order gets a Payments request for its total and the confirmation screen shows Pay now.
- **Customer Portal support requests are Helpdesk tickets** (channel "Portal"); replies, files and
  ratings happen on Helpdesk's own `/support/t/<token>` page.
- **No analytics source:** website sessions and conversion are shown as "Not tracked".
- **Procurement reads Finance bills:** 3-Way Match lists the bills recorded against each purchase
  order with the match result Finance stored on the bill (quantity ±2%, price ±1%); Analytics and
  Spend Control show the exception rate (with a month-by-month trend) and billed / paid totals from
  the same bills. Supplier Contracts show billed / paid per contract (bills for the supplier dated in
  the contract period). A purchase request's budget code is a Finance account code; its budget check
  reads Finance › Budgets (approved version, fiscal year to date) and warns but does not block.
- **Supplier contracts are not linked to Contracts eSign yet:** supplier contracts and website media link
  to files hosted elsewhere.
- Public form submissions: 10 per minute per IP; spam trap + idempotency keys; marketing consent only
  when the visitor ticks the box.
- New capability `website.manage` (owner + manager). Procurement sourcing, 3-way match, contracts and
  analytics require `purchases.manage`.
