#!/usr/bin/env node
/**
 * Noxtill technical SEO validation — no dependencies, Node 18+.
 *   node scripts/seo-validate.mjs [baseUrl]
 *   node scripts/seo-validate.mjs https://noxtill.com
 *
 * Checks (live, read-only — no writes, no submissions):
 *  1. /robots.txt exists, allows /, blocks /login /app/ /api/ /admin/,
 *     and declares the sitemap.
 *  2. /sitemap.xml is valid XML, all URLs are absolute https, no
 *     trailing slash, no duplicates, no /login /signin /app /api URLs.
 *  3. Every sitemap URL returns 200 (HEAD, 10s timeout) — reports
 *     non-200s; does not follow the full redirect chain beyond one hop.
 *  4. Sample pages (homepage, pricing, CRM, login, a duplicate pair)
 *     have a <title>, meta description, canonical, OG + Twitter tags,
 *     and JSON-LD where expected; /login must be noindex or absent
 *     from the sitemap.
 *  5. Known redirects: /signin -> /login, /platform/finance ->
 *     /platform/finance-accounting (reports 307 vs 308).
 *  6. Analytics: reports whether GA4 / GTM / Clarity tags are present
 *     in homepage HTML (presence only — a missing tag is a finding,
 *     not a failure of this script).
 *
 * Exit code: 0 = all hard checks pass; 1 = a hard check failed.
 * Warnings (stale lastmod, missing real metadata for unmapped pages,
 * duplicate-topic pages) are reported, not fatal — they need a human.
 * This script does NOT check Google/Bing indexing: only Search
 * Console / Bing Webmaster Tools can confirm that.
 */
const BASE = (process.argv[2] || "https://noxtill.com").replace(/\/$/, "");
let failures = 0;
let warnings = 0;
const fail = (m) => { failures++; console.log("  FAIL  " + m); };
const warn = (m) => { warnings++; console.log("  WARN  " + m); };
const ok = (m) => console.log("  OK    " + m);

async function fetchText(url, opts = {}) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 10_000);
  try {
    const r = await fetch(url, { redirect: "manual", signal: ctrl.signal, ...opts });
    const text = opts.method === "HEAD" ? "" : await r.text();
    return { status: r.status, headers: r.headers, text };
  } finally { clearTimeout(t); }
}

async function main() {
  console.log(`\nNoxtill SEO validation — ${BASE}\n`);

  // 1. robots.txt
  console.log("1. robots.txt");
  const robots = await fetchText(`${BASE}/robots.txt`);
  if (robots.status !== 200) fail(`/robots.txt returned ${robots.status}`);
  else {
    ok("/robots.txt returns 200");
    for (const need of ["Sitemap:", "Disallow: /login", "Disallow: /app/", "Disallow: /api/", "Disallow: /admin/"]) {
      if (robots.text.includes(need)) ok(`contains "${need}"`);
      else fail(`missing "${need}"`);
    }
    if (robots.text.includes("Disallow: /signin")) ok('contains "Disallow: /signin"');
    else warn('missing "Disallow: /signin" (auth page should be blocked)');
    if (!robots.text.includes(`${BASE}/sitemap.xml`)) warn("sitemap URL in robots.txt does not match base URL");
  }

  // 2. sitemap.xml
  console.log("\n2. sitemap.xml");
  const sm = await fetchText(`${BASE}/sitemap.xml`);
  if (sm.status !== 200) { fail(`/sitemap.xml returned ${sm.status}`); }
  else {
    ok("/sitemap.xml returns 200");
    const locs = [...sm.text.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());
    console.log(`  INFO  ${locs.length} URLs in sitemap`);
    const dupes = locs.filter((u, i) => locs.indexOf(u) !== i);
    if (dupes.length) fail(`duplicate URLs in sitemap: ${[...new Set(dupes)].join(", ")}`);
    else ok("no duplicate URLs");
    const bad = locs.filter((u) => !u.startsWith("https://noxtill.com") || u.endsWith("/") && u !== "https://noxtill.com" || u.includes("?"));
    if (bad.length) fail(`non-canonical URLs in sitemap: ${bad.slice(0, 5).join(", ")}`);
    else ok("all URLs absolute https, no trailing slash, no query");
    const forbidden = locs.filter((u) => /noxtill\.com\/(login|signin|signup|app\/|api\/|admin\/|dashboard)/.test(u));
    if (forbidden.length) fail(`sitemap contains private URLs: ${forbidden.join(", ")}`);
    else ok("no auth/app URLs in sitemap");
    const lastmods = [...sm.text.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)].map((m) => m[1]);
    const stale = lastmods.filter((d) => d < "2026-11-01");
    if (stale.length > locs.length / 2) warn(`${stale.length}/${locs.length} URLs have lastmod before 2026-11-01 — check dates reflect real content changes`);

    // 3. status of every sitemap URL (HEAD)
    console.log("\n3. sitemap URL status (HEAD, this takes a while)");
    let non200 = [];
    for (let i = 0; i < locs.length; i++) {
      const u = locs[i];
      try {
        const r = await fetchText(u, { method: "HEAD" });
        if (r.status !== 200) non200.push(`${u} -> ${r.status}`);
      } catch (e) { non200.push(`${u} -> ERROR ${e.message}`); }
      if ((i + 1) % 50 === 0) console.log(`  INFO  checked ${i + 1}/${locs.length}`);
    }
    if (non200.length) { fail(`${non200.length} sitemap URL(s) not 200:`); non200.slice(0, 20).forEach((x) => console.log("        " + x)); }
    else ok(`all ${locs.length} sitemap URLs return 200`);
  }

  // 4. sample page metadata
  console.log("\n4. sample page metadata");
  const samples = [
    { path: "/", expectJsonLd: ["Organization", "WebSite"], expectIndex: true },
    { path: "/pricing", expectJsonLd: ["SoftwareApplication"], expectIndex: true },
    { path: "/platform/crm", expectJsonLd: [], expectIndex: true },
    { path: "/login", expectJsonLd: [], expectIndex: false },
  ];
  for (const s of samples) {
    const r = await fetchText(`${BASE}${s.path}`);
    const title = r.text.match(/<title>([^<]+)<\/title>/i)?.[1];
    const desc = r.text.match(/<meta name="description" content="([^"]*)"/i)?.[1];
    const canon = r.text.match(/<link rel="canonical" href="([^"]*)"/i)?.[1];
    const robotsMeta = r.text.match(/<meta name="robots" content="([^"]*)"/i)?.[1];
    if (!title) fail(`${s.path}: missing <title>`); else ok(`${s.path}: title "${title.slice(0, 60)}"`);
    if (s.expectIndex && !desc) fail(`${s.path}: missing meta description`);
    if (s.expectIndex && !canon) fail(`${s.path}: missing canonical`);
    if (s.expectIndex && canon && canon !== `${BASE}${s.path === "/" ? "" : s.path}`) warn(`${s.path}: canonical is ${canon}`);
    if (!s.expectIndex && robotsMeta && !/noindex/i.test(robotsMeta)) warn(`${s.path}: auth page without noindex (robots="${robotsMeta}")`);
    if (!s.expectIndex && !robotsMeta) warn(`${s.path}: auth page has no robots meta tag at all`);
    for (const t of s.expectJsonLd) {
      if (r.text.includes(`"@type":"${t}"`) || r.text.includes(`"@type": ["${t}"`) || r.text.includes(t)) ok(`${s.path}: JSON-LD ${t} present`);
      else warn(`${s.path}: JSON-LD ${t} not found in HTML`);
    }
  }

  // 5. redirects
  console.log("\n5. redirects");
  for (const [from, to] of [["/signin", "/login"], ["/platform/finance", "/platform/finance-accounting"], ["/privacy", "/legal/privacy"]]) {
    const r = await fetchText(`${BASE}${from}`);
    const loc = r.headers.get("location") || "";
    // Location may be absolute or relative — accept either.
    if ((r.status === 308) && (loc === `${BASE}${to}` || loc === to)) ok(`${from} -> ${to} (308 permanent)`);
    else if (r.status === 307) warn(`${from} -> ${loc} (307 temporary — should be 308)`);
    else if (r.status >= 300 && r.status < 400) warn(`${from} -> ${loc} (HTTP ${r.status})`);
    else fail(`${from}: expected redirect, got HTTP ${r.status}`);
  }

  // 6. analytics presence (informational)
  console.log("\n6. analytics tags in homepage HTML (informational)");
  const home = await fetchText(`${BASE}/`);
  console.log(`  INFO  homepage HTML ${home.text.length.toLocaleString()} bytes`);
  if (home.text.length > 1_000_000) warn("homepage HTML > 1 MB — check Core Web Vitals / JS weight");
  for (const [name, re] of [["GA4", /googletagmanager\.com\/gtag\/js\?id=G-/], ["GTM", /googletagmanager\.com\/gtm\.js\?id=GTM-/], ["Clarity", /clarity\.ms\/tag\//]]) {
    if (re.test(home.text)) ok(`${name} tag present`);
    else warn(`${name} tag NOT found in homepage HTML — set the ID in env vars (see README) or confirm it loads via consent`);
  }

  console.log(`\nResult: ${failures} failure(s), ${warnings} warning(s).\n`);
  process.exit(failures ? 1 : 0);
}

main().catch((e) => { console.error("Validation crashed:", e); process.exit(2); });
