// submit-indexnow.mjs — submit changed URLs to Bing via IndexNow.
//
// The repo already has a server-side submission path
// (frontend/src/lib/seo/indexnow.ts + POST /api/indexnow, bearer-gated
// by INDEXNOW_SUBMIT_TOKEN). This script is the operator/CI equivalent:
// same payload shape, no running Next.js server needed. Use it after a
// deploy to notify Bing about changed pages, e.g. after the sitemap is
// regenerated.
//
//   node scripts/submit-indexnow.mjs https://noxtill.com/pricing
//   node scripts/submit-indexnow.mjs --file changed-urls.txt
//   cat changed-urls.txt | node scripts/submit-indexnow.mjs
//   node scripts/submit-indexnow.mjs --dry-run https://noxtill.com/pricing
//
// Key resolution (first match wins):
//   1. --key <key>
//   2. INDEXNOW_KEY environment variable
//   3. --key-file <path> (a file containing exactly the key)
// The key is PUBLIC by design: it must also exist as a text file at
// https://noxtill.com/<key>.txt (that is how IndexNow verifies key
// ownership). The live key file for noxtill.com is
// frontend/public/d8a52b0bf09e47d1a0fc6d06a5305550.txt — do NOT invent
// a new key while that file is live and INDEXNOW_API_KEY holds the
// same value; rotate with scripts/generate-indexnow-key.mjs instead.
//
// DO NOT submit until the key file is live on production. A 200/202
// means Bing accepted the notification — it does NOT mean the page
// was indexed. Indexing is confirmed only in Bing Webmaster Tools.
// IndexNow does NOT submit to Google (Google does not support it).
//
// Limits (IndexNow spec): max 10,000 URLs per request, one host per
// request. This script validates that every URL belongs to --host
// (default noxtill.com) and exits non-zero on any rejection —
// 400/403/429 are rejections, do not retry in a loop.
//
// Endpoint: https://api.indexnow.org/indexnow.json by default
// (override with --endpoint). The repo's server helper posts to
// https://www.bing.com/indexnow instead; both are valid IndexNow
// endpoints and accept the same payload.
//
// Run from the repo root. Plain Node, no dependencies (Node 18+).
import { readFileSync } from "node:fs";

const DEFAULT_HOST = "noxtill.com";
const DEFAULT_ENDPOINT = "https://api.indexnow.org/indexnow.json";
const MAX_URLS = 10_000;

function usage(code) {
  const msg = `Usage:
  node scripts/submit-indexnow.mjs [--key <key> | --key-file <path>] [--host <host>] [--key-location <url>] [--endpoint <url>] [--file <path>] [--dry-run] <url>...

Options:
  --key <key>           IndexNow API key (or INDEXNOW_KEY env var)
  --key-file <path>     File containing exactly the key
  --host <host>         Host the URLs belong to (default: ${DEFAULT_HOST})
  --key-location <url>  Key file URL (default: https://<host>/<key>.txt)
  --endpoint <url>      IndexNow endpoint (default: ${DEFAULT_ENDPOINT})
  --file <path>         File with one URL per line (in addition to args)
  --dry-run             Print the payload and exit without submitting
  --help                Show this help
URLs may also be piped on stdin (one per line).`;
  console.log(msg);
  process.exit(code);
}

function fail(message) {
  console.error(`submit-indexnow: ${message}`);
  process.exit(2);
}

const args = process.argv.slice(2);
const opts = { host: DEFAULT_HOST, endpoint: DEFAULT_ENDPOINT, dryRun: false };
const urls = [];
let key = process.env.INDEXNOW_KEY || "";
let keyFile = "";
let urlFile = "";

for (let i = 0; i < args.length; i++) {
  const a = args[i];
  const next = () => {
    if (i + 1 >= args.length) fail(`missing value for ${a}`);
    return args[++i];
  };
  if (a === "--help" || a === "-h") usage(0);
  else if (a === "--key") key = next();
  else if (a === "--key-file") keyFile = next();
  else if (a === "--host") opts.host = next();
  else if (a === "--key-location") opts.keyLocation = next();
  else if (a === "--endpoint") opts.endpoint = next();
  else if (a === "--file") urlFile = next();
  else if (a === "--dry-run") opts.dryRun = true;
  else if (a.startsWith("-")) fail(`unknown option ${a}`);
  else urls.push(a);
}

if (keyFile) {
  try {
    key = readFileSync(keyFile, "utf8").trim();
  } catch (e) {
    fail(`cannot read key file ${keyFile}: ${e.message}`);
  }
}
if (!key && !opts.dryRun) {
  fail(
    "no IndexNow key: pass --key <key>, set INDEXNOW_KEY, or use --key-file. " +
      "The live key file is frontend/public/d8a52b0bf09e47d1a0fc6d06a5305550.txt.",
  );
}
if (!key && opts.dryRun) key = "<key>";

if (urlFile) {
  try {
    for (const line of readFileSync(urlFile, "utf8").split(/\r?\n/)) {
      const u = line.trim();
      if (u) urls.push(u);
    }
  } catch (e) {
    fail(`cannot read URL file ${urlFile}: ${e.message}`);
  }
}

if (!process.stdin.isTTY) {
  const stdin = readFileSync(0, "utf8");
  for (const line of stdin.split(/\r?\n/)) {
    const u = line.trim();
    if (u) urls.push(u);
  }
}

const seen = new Set();
const unique = [];
for (const u of urls) {
  if (!seen.has(u)) {
    seen.add(u);
    unique.push(u);
  }
}
if (unique.length === 0) fail("no URLs given (args, --file, or stdin).");
if (unique.length > MAX_URLS) {
  fail(`${unique.length} URLs exceed the IndexNow limit of ${MAX_URLS} per request.`);
}
const prefix = `https://${opts.host}/`;
const invalid = unique.filter((u) => u !== `https://${opts.host}` && !u.startsWith(prefix));
if (invalid.length > 0) {
  fail(`these URLs do not belong to host ${opts.host}:\n  ${invalid.slice(0, 10).join("\n  ")}`);
}

const payload = {
  host: opts.host,
  key,
  keyLocation: opts.keyLocation ?? `https://${opts.host}/${key}.txt`,
  urlList: unique,
};

if (opts.dryRun) {
  console.log(JSON.stringify(payload, null, 2));
  console.log(`--dry-run: ${unique.length} URL(s), nothing submitted.`);
  process.exit(0);
}

let res;
try {
  res = await fetch(opts.endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify(payload),
  });
} catch (e) {
  fail(`request to ${opts.endpoint} failed: ${e.message}`);
}
const body = (await res.text()).slice(0, 500);
if (res.status === 200 || res.status === 202) {
  console.log(`IndexNow accepted ${unique.length} URL(s) (HTTP ${res.status}).`);
  console.log("This notifies Bing; it does not guarantee indexing.");
  process.exit(0);
}
console.error(`IndexNow rejected the submission (HTTP ${res.status}). ${body}`);
console.error(`Check the key file at https://${opts.host}/${key}.txt and the key value.`);
process.exit(1);
