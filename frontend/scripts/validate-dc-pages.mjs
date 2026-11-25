#!/usr/bin/env node
/**
 * Validate the structured marketing page data before Next.js prerenders it.
 * This is intentionally a data-only validator: it never imports or executes page content.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const pagesDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../src/lib/marketing/dc/pages");

function validateNode(node, file, location, errors) {
  if (typeof node === "string") return;

  if (
    !Array.isArray(node) ||
    node.length !== 3 ||
    typeof node[0] !== "string" ||
    node[0].length === 0 ||
    !node[1] ||
    typeof node[1] !== "object" ||
    Array.isArray(node[1]) ||
    !Array.isArray(node[2])
  ) {
    errors.push(`${file}: ${location} is not a valid [tag, attrs, children] node or text string`);
    return;
  }

  node[2].forEach((child, index) =>
    validateNode(child, file, `${location}.children[${index}]`, errors),
  );
}

function main() {
  if (!fs.existsSync(pagesDir)) {
    console.error(`Marketing page directory not found: ${pagesDir}`);
    process.exitCode = 1;
    return;
  }

  const files = fs
    .readdirSync(pagesDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".json"))
    .map((entry) => entry.name)
    .sort();

  const errors = [];
  for (const name of files) {
    const fullPath = path.join(pagesDir, name);
    let page;
    try {
      page = JSON.parse(fs.readFileSync(fullPath, "utf8"));
    } catch (error) {
      errors.push(`${name}: invalid JSON (${error instanceof Error ? error.message : String(error)})`);
      continue;
    }

    if (!page || typeof page !== "object" || !Array.isArray(page.tree)) {
      errors.push(`${name}: missing top-level tree array`);
      continue;
    }

    page.tree.forEach((node, index) => validateNode(node, name, `tree[${index}]`, errors));
  }

  if (errors.length) {
    console.error(`Marketing page validation failed: ${errors.length} issue(s) across ${files.length} page file(s).`);
    for (const error of errors) console.error(` - ${error}`);
    process.exitCode = 1;
    return;
  }

  console.log(`Marketing page validation passed: ${files.length} page JSON files checked.`);
}

main();
