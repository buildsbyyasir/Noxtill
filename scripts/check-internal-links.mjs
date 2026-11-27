// check-internal-links.mjs — CI guard against internal links to missing pages.
//
// Scans every marketing design JSON (frontend/src/lib/marketing/dc/pages/*.json)
// for internal hrefs and fails when one points at a URL that is neither a known
// route nor a configured redirect. Links that point at a redirect source are
// reported as warnings (they work, but should point at the final URL).
//
// Known routes come from the repo itself — no network, no running server:
//   - PUBLIC_PAGES in frontend/src/lib/seo/site.ts (the sitemap list)
//   - NP_PAGES keys in frontend/src/lib/marketing/dc/np-index.ts
//     ("features--slug" -> /features/slug, "platform--crm" -> /platform/crm)
//   - BLOG_PAGES keys in frontend/src/lib/marketing/dc/pages-index.ts
//     ("my-post" -> /blog/my-post)
//   - App Router page.tsx files under frontend/src/app (route groups ignored,
//     dynamic [slug] segments are covered by the NP / BLOG key lists above)
// Redirect sources come from frontend/next.config.ts `redirects()` entries.
//
// Run from the repo root: `node scripts/check-internal-links.mjs`
// (CI runs it from frontend/ as `node ../scripts/check-internal-links.mjs`.)
// Override the repo root for local testing: CHECK_LINKS_ROOT=/path/to/repo
import { readdirSync, readFileSync, existsSync, statSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(
  process.env.CHECK_LINKS_ROOT ||
    join(dirname(fileURLToPath(import.meta.url)), ".."),
);
const FRONTEND = join(ROOT, "frontend");

const failures = [];
const warnings = [];
let checked = 0;

function read(p) {
  return readFileSync(join(ROOT, p), "utf8");
}

function normalize(href) {
  let u = href.split("#")[0].split("?")[0];
  if (u.length > 1 && u.endsWith("/")) u = u.slice(0, -1);
  return u;
}

function isInternal(href) {
  return (
    typeof href === "string" &&
    href.startsWith("/") &&
    !href.startsWith("//") &&
    !href.startsWith("/api/") &&
    !href.startsWith("/_next/")
  );
}

// ---- known routes -------------------------------------------------------
const known = new Set(["/"]);

for (const m of read("frontend/src/lib/seo/site.ts").matchAll(
  /path:\s*"([^"]+)"/g,
)) {
  known.add(normalize(m[1]));
}

for (const m of read(
  "frontend/src/lib/marketing/dc/np-index.ts",
).matchAll(/"([a-z0-9]+--[a-z0-9-]+)"/g)) {
  const parts = m[1].split("--");
  if (parts.length === 2) known.add(`/${parts[0]}/${parts[1]}`);
}

const pagesIndex = read("frontend/src/lib/marketing/dc/pages-index.ts");
const blogBlock = pagesIndex.match(/BLOG_PAGES[^=]*=\s*\{([\s\S]*?)\n\};/);
if (blogBlock) {
  for (const m of blogBlock[1].matchAll(/"([^"]+)":/g)) {
    known.add(`/blog/${m[1]}`);
  }
}

function walkApp(dir, prefix) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (entry.startsWith("(") && entry.endsWith(")")) {
      walkApp(full, prefix); // route group: no URL segment
    } else if (entry.startsWith("[") && entry.endsWith("]")) {
      // dynamic segment: covered by the NP / BLOG key lists; do not add
    } else if (statSync(full).isDirectory()) {
      walkApp(full, `${prefix}/${entry}`);
    } else if (entry === "page.tsx" || entry === "page.ts") {
      known.add(prefix === "" ? "/" : prefix);
    }
  }
}
walkApp(join(FRONTEND, "src/app"), "");

// ---- redirect sources + destinations ------------------------------------
const nextConfig = read("frontend/next.config.ts");
const redirectSources = new Set();
for (const m of nextConfig.matchAll(/source:\s*"([^"]+)"/g)) {
  const src = m[1];
  if (!src.includes(":") && !src.includes("*")) {
    redirectSources.add(normalize(src));
  }
}
// The 11 temporary aliases are declared as [source, destination] pairs and
// mapped to redirect objects, so they never appear as `source:` keys above.
for (const m of nextConfig.matchAll(/\["([^"]+)",\s*"([^"]+)"\]/g)) {
  redirectSources.add(normalize(m[1]));
}

// ---- scan design JSONs ---------------------------------------------------
const pagesDir = join(FRONTEND, "src/lib/marketing/dc/pages");
const files = readdirSync(pagesDir).filter((f) => f.endsWith(".json"));
for (const file of files) {
  const text = readFileSync(join(pagesDir, file), "utf8");
  let data;
  try {
    data = JSON.parse(text);
  } catch (e) {
    failures.push(`${file}: invalid JSON (${e.message})`);
    continue;
  }
  const hrefs = new Set();
  function collect(node) {
    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i++) {
        if (
          node[i] === "a" &&
          node[i + 1] &&
          typeof node[i + 1] === "object" &&
          typeof node[i + 1].href === "string"
        ) {
          hrefs.add(node[i + 1].href);
        }
        collect(node[i]);
      }
    } else if (node && typeof node === "object") {
      for (const v of Object.values(node)) collect(v);
    }
  }
  // Mirror dcBody (components/site/dc/dc-page.tsx): the renderer drops
  // dc-import nodes and top-level <header>/<footer> nodes, so links inside
  // them never render. The design header/footer (tree[0]/tree[2] of NP
  // pages, and the whole of header.json) carry /signin, /industries and
  // /trial links that are intentional artifacts of the design source, not
  // live links — so collect only the renderable top-level nodes. (This
  // replaced the previous whole-tree walk; see implementation log 2026-11-24.)
  if (Array.isArray(data.tree)) {
    for (const node of data.tree) {
      if (
        Array.isArray(node) &&
        typeof node[0] === "string" &&
        ["dc-import", "header", "footer"].includes(node[0])
      ) {
        continue;
      }
      collect(node);
    }
  } else {
    collect(data);
  }
  for (const href of hrefs) {
    if (!isInternal(href)) continue;
    checked++;
    const u = normalize(href);
    if (known.has(u)) continue;
    if (redirectSources.has(u)) {
      warnings.push(`${file}: links to redirect ${href} (fix to final URL)`);
    } else {
      failures.push(`${file}: links to missing page ${href}`);
    }
  }
}

// ---- sitemap entries must resolve ----------------------------------------
for (const m of read("frontend/src/lib/seo/site.ts").matchAll(
  /path:\s*"([^"]+)"/g,
)) {
  const u = normalize(m[1]);
  if (!known.has(u)) {
    // known already contains every sitemap path by construction; this guards
    // against a future refactor splitting the two lists apart.
    failures.push(`sitemap: ${m[1]} is not a known route`);
  }
}

// ---- report ---------------------------------------------------------------
console.log(`checked ${checked} internal links in ${files.length} design JSONs`);
console.log(`known routes: ${known.size}, redirect sources: ${redirectSources.size}`);
if (warnings.length) {
  console.log(`\nWARNINGS (${warnings.length}):`);
  for (const w of warnings) console.log(`  - ${w}`);
}
if (failures.length) {
  console.log(`\nBROKEN (${failures.length}):`);
  for (const f of failures) console.log(`  - ${f}`);
  process.exit(1);
}
console.log("OK: no internal links to missing pages");
