// generate-indexnow-key.mjs — generate (or rotate) the IndexNow API key.
//
// Referenced by frontend/src/lib/seo/indexnow.ts ("Generate it with
// scripts/generate-indexnow-key.mjs") but missing from the repo until
// now. The key is a random hex string (default 32 bytes = 64 hex
// chars). It is PUBLIC by design: IndexNow verifies key ownership by
// fetching https://noxtill.com/<key>.txt, so the key file must be
// deployed to the site root. Never put the key in a server secret
// store as the ONLY copy — the public file is the verification.
//
//   node scripts/generate-indexnow-key.mjs            # write frontend/public/<key>.txt
//   node scripts/generate-indexnow-key.mjs --print-only
//   node scripts/generate-indexnow-key.mjs --force    # rotate despite an existing key file
//
// Safety: if a key file (frontend/public/<32+ hex>.txt) already exists,
// the script REFUSES to create a second one unless --force is given.
// Rotating the key also requires updating INDEXNOW_API_KEY in the
// hosting secret store / deploy/aws/.env.production AND deploying the
// new key file — submissions sent with the old key stop working once
// its file is gone. The current live key file is
// frontend/public/d8a52b0bf09e47d1a0fc6d06a5305550.txt (live at
// https://noxtill.com/d8a52b0bf09e47d1a0fc6d06a5305550.txt, verified
// 24 Nov 2026); do not rotate it without a reason.
//
// After generating: set INDEXNOW_API_KEY (and INDEXNOW_SUBMIT_TOKEN
// for POST /api/indexnow) in the hosting secret store, deploy, then
// verify https://noxtill.com/<key>.txt returns exactly the key before
// submitting anything (see scripts/submit-indexnow.mjs --dry-run).
//
// Run from the repo root. Plain Node, no dependencies (Node 18+).
import { randomBytes } from "node:crypto";
import { readdirSync, writeFileSync, existsSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(
  process.env.INDEXNOW_ROOT ||
    join(dirname(fileURLToPath(import.meta.url)), ".."),
);
const PUBLIC_DIR = join(ROOT, "frontend", "public");
const KEY_FILE_RE = /^[0-9a-f]{32,}\.txt$/;

function usage(code) {
  console.log(`Usage:
  node scripts/generate-indexnow-key.mjs [--bytes <n>] [--print-only] [--force]

Options:
  --bytes <n>    Random bytes in the key (default: 32 -> 64 hex chars, min 16)
  --print-only   Print the key without writing any file
  --force        Write a new key file even if one already exists
  --help         Show this help`);
  process.exit(code);
}

const args = process.argv.slice(2);
let bytes = 32;
let printOnly = false;
let force = false;
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === "--help" || a === "-h") usage(0);
  else if (a === "--bytes") {
    bytes = Number(args[++i]);
    if (!Number.isInteger(bytes) || bytes < 16) {
      console.error("generate-indexnow-key: --bytes must be an integer >= 16");
      process.exit(2);
    }
  } else if (a === "--print-only") printOnly = true;
  else if (a === "--force") force = true;
  else {
    console.error(`generate-indexnow-key: unknown option ${a}`);
    process.exit(2);
  }
}

const existing = existsSync(PUBLIC_DIR)
  ? readdirSync(PUBLIC_DIR).filter((f) => KEY_FILE_RE.test(f))
  : [];
if (!existsSync(PUBLIC_DIR) && !printOnly) {
  console.error(
    "generate-indexnow-key: frontend/public not found under " + ROOT +
      " — run from the repo root (or set INDEXNOW_ROOT).",
  );
  process.exit(1);
}
if (existing.length > 0 && !force && !printOnly) {
  console.error(
    "generate-indexnow-key: key file(s) already exist, refusing to create another:",
  );
  for (const f of existing) console.error(`  frontend/public/${f}`);
  console.error("Rotate deliberately with --force, and update INDEXNOW_API_KEY at the same time.");
  process.exit(1);
}

const key = randomBytes(bytes).toString("hex");
if (printOnly) {
  console.log(key);
  process.exit(0);
}

const outPath = join(PUBLIC_DIR, `${key}.txt`);
writeFileSync(outPath, key); // exactly the key, no trailing newline
console.log(`Wrote frontend/public/${key}.txt (${key.length} hex chars, ${outPath})`);
console.log("Next steps:");
console.log(`  1. Set INDEXNOW_API_KEY=${key} in the hosting secret store / deploy/aws/.env.production.`);
console.log("  2. Deploy, then verify https://noxtill.com/" + `${key}.txt` + " returns exactly the key.");
console.log("  3. Only then submit URLs: node scripts/submit-indexnow.mjs --dry-run https://noxtill.com/pricing");
