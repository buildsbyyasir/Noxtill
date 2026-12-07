# Noxtill SEO Indexing Workflow

How public pages stay discoverable: registry, metadata, sitemap, IndexNow.
Source of truth for public URLs: `PUBLIC_PAGES` in
`frontend/src/lib/seo/site.ts`. The sitemap (`frontend/src/app/sitemap.ts`)
is generated from that registry only — never hand-edit a sitemap file.

## Adding a new public page

1. Add the route with full metadata (title ≤ 60 chars, description ≤ 155,
   canonical, standard robots object, complete Open Graph + Twitter with the
   brand image `https://noxtill.com/brand/og-image.png?v=2`). Client
   Components cannot export metadata — put it in the segment `layout.tsx`.
2. Add the entry to `PUBLIC_PAGES` (alphabetical position) with an honest
   `lastModified` (the date the page's content actually changed, from git
   history), `changeFrequency` and `priority`.
3. Link to it from at least one indexed public page (no orphans).
4. Validate: HTTP 200, self-canonical, robots `index`, title/description/
   OG/Twitter present in initial server HTML, no duplicate of another page.
5. Run `node scripts/check-internal-links.mjs` from the repo root.
6. After deployment, submit the URL via IndexNow
   (`node scripts/submit-indexnow.mjs <url>`); verify it appears in
   `/sitemap.xml` and returns 200.

## Updating a public page

- Update `lastModified` ONLY after a meaningful content change (not for
  typo fixes, deploys or metadata-only edits).
- Notify via IndexNow where the change is material.
- Do not re-submit the whole sitemap for a single-page change.

## Deleting / redirecting a public page

- Remove it from `PUBLIC_PAGES` and from every internal link.
- Return a genuine 404 (gone content) or 410, or a 301 to a valid
  equivalent page — never redirect to the homepage or an unrelated page.
- Notify search engines via IndexNow (deleted/redirected URL included).
- Do not leave the URL in the sitemap.

## IndexNow

- Key file: `frontend/public/d8a52b0bf09e47d1a0fc6d06a5305550.txt`
  (live at the site root). Never regenerate it blindly; never put the key
  value in chat, memory, files or logs.
- Server key env: `INDEXNOW_API_KEY` (hosting secret store) must equal the
  key file. Submit via `scripts/submit-indexnow.mjs` or POST
  `/api/indexnow` (bearer-gated by `INDEXNOW_SUBMIT_TOKEN`).
- 200/202 = accepted (receipt only, not indexing). 400/403/422 = diagnose
  before retrying. 429 = back off, retry later. Never spam submissions;
  batch changed URLs, at most once per deploy per URL.

## Checks before merging any SEO change

- `node scripts/check-internal-links.mjs` (repo root)
- Frontend: `npx tsc --noEmit`, `npm run lint`, `npm run build`
- Validate the generated sitemap/robots output and the changed pages'
  metadata + JSON-LD (see `docs/PRODUCTION_DEPLOY_CHECKLIST.md`).
- Confirm no visual change: metadata/head/XML/text files only.

## Deployment gate (do not bypass)

Production deployment is disabled pending the security incident review,
credential rotation and explicit release approval
(`.github/workflows/deploy-aws.yml`). Merging an SEO PR does NOT deploy.
Deploy only through the approved release process once cleared.
