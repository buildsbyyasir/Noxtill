#!/usr/bin/env node
/**
 * Generate an IndexNow API key + key file for Noxtill.
 *   node scripts/generate-indexnow-key.mjs
 *
 * What it does:
 *  - Generates a random 32-char hex key (crypto.randomBytes — no
 *    external service, no network call).
 *  - Writes public/<key>.txt containing ONLY the key (this is the
 *    file IndexNow checks at https://noxtill.com/<key>.txt).
 *  - Prints the key ONCE so you can paste it into INDEXNOW_API_KEY
 *    in the hosting provider's secret store.
 *
 * What it does NOT do: it does not print the key to any other file,
 * it does not commit anything, and it does not submit anything to
 * Bing. Keep the printed key out of chat / tickets — paste it
 * straight into the secret store.
 *
 * After running: verify https://noxtill.com/<key>.txt returns the key,
 * then submit a test URL via POST /api/indexnow (see README.md).
 */
import { randomBytes } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const key = randomBytes(16).toString("hex"); // 32 hex chars
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "public");
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, `${key}.txt`), key, "utf8");

console.log("IndexNow key file written: public/" + key + ".txt");
console.log("Set INDEXNOW_API_KEY to this value in your secret store (do not commit it):");
console.log(key);
console.log("After deploy, verify: https://noxtill.com/" + key + ".txt");
