#!/usr/bin/env node
/**
 * Validate generated design-component page trees before the Next.js build.
 * A DcNode must be either a string or [tag, attributes, children].
 * Never execute or import the page JSON while checking it.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const pagesDir = path.resolve(here, '../src/lib/marketing/dc/pages');
const pageFiles = fs.readdirSync(pagesDir).filter((name) => name.endsWith('.json')).sort();
const failures = [];

function validateChildren(children, file, location) {
  if (!Array.isArray(children)) {
    failures.push(`${file}:${location} children must be an array`);
    return;
  }

  children.forEach((node, index) => {
    const current = `${location}[${index}]`;
    if (typeof node === 'string') return;

    if (
      !Array.isArray(node) ||
      node.length !== 3 ||
      typeof node[0] !== 'string' ||
      node[1] === null ||
      typeof node[1] !== 'object' ||
      Array.isArray(node[1]) ||
      !Array.isArray(node[2])
    ) {
      failures.push(`${file}:${current} is not a valid [tag, attrs, children] DcNode`);
      return;
    }

    validateChildren(node[2], file, `${current}/${node[0]}`);
  });
}

for (const file of pageFiles) {
  try {
    const page = JSON.parse(fs.readFileSync(path.join(pagesDir, file), 'utf8'));
    if (!page || typeof page !== 'object' || !Array.isArray(page.tree)) {
      failures.push(`${file}: missing tree array`);
      continue;
    }
    validateChildren(page.tree, file, 'tree');
  } catch (error) {
    failures.push(`${file}: invalid JSON (${error instanceof Error ? error.message : String(error)})`);
  }
}

if (failures.length) {
  console.error('Marketing page data validation failed:');
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exitCode = 1;
} else {
  console.log(`Marketing page data validation passed (${pageFiles.length} JSON pages).`);
}
