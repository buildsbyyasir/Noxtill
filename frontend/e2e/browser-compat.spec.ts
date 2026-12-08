import { expect, test, type Page } from '@playwright/test';

// Cross-browser public-page compatibility (no auth, no backend dependency).
// Runs against E2E_BASE_URL (local dev server or a production `next start`
// build). Public pages only: every check below must hold in Chromium,
// Firefox and WebKit, at mobile, tablet and desktop widths.
//
// What it guards:
// - every key public page returns 200
// - no uncaught browser errors and no horizontal overflow
// - no console errors EXCEPT the intentional CSP Report-Only measurement
//   noise: the site serves a Content-Security-Policy-Report-Only header
//   (frontend/src/proxy.ts) whose whole purpose is to REPORT inline-script
//   violations without blocking anything, so Firefox/WebKit log a
//   "[Report Only] Refused to execute a script..." line per inline script.
//   That is by design until the nonce-propagation work in proxy.ts is proven
//   in staging. What IS asserted: no `upgrade-insecure-requests` /
//   `frame-ancestors` "ignored in report-only" warnings (both directives
//   were removed from the report-only policy because browsers ignore them
//   there — they belong in the future enforcing policy, see proxy.ts).
// - no failed requests EXCEPT benign Next.js `?_rsc=` prefetch
//   cancellations (net::ERR_ABORTED when a prefetch is superseded).
const PAGES = [
  '/',
  '/pricing',
  '/platform',
  '/features',
  '/platform/crm',
  '/about',
  '/blog',
  '/blog/small-business-crm-playbook',
  '/contact',
  '/developers/docs',
  '/free-tools',
  '/free-tools/email-signature-generator',
  '/login',
  '/compare/noxtill-vs-zoho-one',
];

const VIEWPORTS = [
  { width: 375, height: 800, label: 'mobile 375px' },
  { width: 768, height: 1024, label: 'tablet 768px' },
  { width: 1440, height: 900, label: 'desktop 1440px' },
];

// CSP Report-Only measurement noise (see header comment) — expected, not a bug.
const CSP_REPORT_ONLY = /content-security-policy|\[Report Only\]/i;
// Directives that must never appear as "ignored in report-only" warnings.
const IGNORED_DIRECTIVE = /upgrade-insecure-requests|directive 'frame-ancestors' is ignored/;
// Benign Next.js RSC prefetch cancellations.
const RSC_PREFETCH_ABORT = /_rsc=.*ERR_ABORTED|ERR_ABORTED.*_rsc=/;

async function collectErrors(page: Page) {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const failed: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') consoleErrors.push(m.text());
  });
  page.on('pageerror', (e) => pageErrors.push(String(e)));
  page.on('response', (r) => {
    if (r.status() >= 400) failed.push(`${r.status()} ${r.url()}`);
  });
  page.on('requestfailed', (r) => {
    failed.push(`FAILED ${r.url()} ${r.failure()?.errorText ?? ''}`);
  });
  return { consoleErrors, pageErrors, failed };
}

function assertClean(errors: { consoleErrors: string[]; pageErrors: string[]; failed: string[] }) {
  const { consoleErrors, pageErrors, failed } = errors;
  expect(pageErrors, 'uncaught browser errors').toEqual([]);
  expect(
    consoleErrors.filter((m) => IGNORED_DIRECTIVE.test(m)),
    'ignored CSP directives in report-only policy',
  ).toEqual([]);
  expect(
    consoleErrors.filter((m) => !CSP_REPORT_ONLY.test(m)),
    'non-CSP console errors',
  ).toEqual([]);
  expect(
    failed.filter((f) => !RSC_PREFETCH_ABORT.test(f)),
    'failed requests',
  ).toEqual([]);
}

for (const path of PAGES) {
  test.describe(`public page ${path}`, () => {
    for (const vp of VIEWPORTS) {
      test(`loads cleanly at ${vp.label}`, async ({ page }) => {
        const errors = await collectErrors(page);
        await page.setViewportSize({ width: vp.width, height: vp.height });
        const resp = await page.goto(path, { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(1000);
        expect(resp?.status()).toBe(200);
        assertClean(errors);
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth + 1,
        );
        expect(overflow, 'horizontal overflow').toBe(false);
      });
    }
  });
}

test.describe('mobile navigation', () => {
  test('mobile menu opens on the homepage at 375px', async ({ page }) => {
    const errors = await collectErrors(page);
    await page.setViewportSize({ width: 375, height: 800 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1000);
    const menuBtn = page
      .locator('button[aria-label*="menu" i], button[aria-expanded], header button')
      .first();
    if (await menuBtn.count()) {
      await menuBtn.click();
      await page.waitForTimeout(500);
      assertClean(errors);
    }
  });
});

test.describe('login page (unauthenticated)', () => {
  test('renders email + password and rejects an empty submit without navigating', async ({
    page,
  }) => {
    const errors = await collectErrors(page);
    await page.goto('/login', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1000);
    await expect(page.getByLabel(/email/i).first()).toBeVisible();
    await expect(page.getByLabel(/password/i).first()).toBeVisible();
    await page.getByRole('button', { name: /sign in|log in/i }).first().click();
    await page.waitForTimeout(800);
    expect(page.url()).toContain('/login');
    assertClean(errors);
  });

  test('unauthenticated /dashboard redirects to /login', async ({ page }) => {
    await page.goto('/dashboard', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);
    expect(page.url()).toContain('/login');
  });
});
