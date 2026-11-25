#!/usr/bin/env node
// Print actionable npm audit details from a JSON report. Does not suppress or fix advisories.
import fs from 'node:fs';

const file = process.argv[2];
if (!file) {
  console.error('Usage: node print-npm-audit.mjs <npm-audit-json-file>');
  process.exit(2);
}

let report;
try {
  report = JSON.parse(fs.readFileSync(file, 'utf8'));
} catch (error) {
  console.error('Could not parse npm audit JSON:', error instanceof Error ? error.message : String(error));
  process.exit(2);
}

const counts = report?.metadata?.vulnerabilities ?? {};
console.log('npm audit vulnerability totals:', JSON.stringify(counts));

const entries = Object.entries(report?.vulnerabilities ?? {});
if (entries.length === 0) {
  console.log('npm audit: no package advisories reported by this lockfile snapshot.');
}

for (const [name, item] of entries) {
  const via = (item.via ?? []).map((entry) => {
    if (typeof entry === 'string') return entry;
    return [
      entry.name ?? 'advisory',
      entry.title ?? '',
      entry.url ?? '',
      entry.range ? `affected range: ${entry.range}` : '',
    ].filter(Boolean).join(' — ');
  });
  console.log(JSON.stringify({
    package: name,
    severity: item.severity,
    direct: item.isDirect,
    affectedRange: item.range,
    fixAvailable: item.fixAvailable,
    advisories: via,
  }));
}

if ((counts.critical ?? 0) > 0 || (counts.high ?? 0) > 0) {
  console.log('ACTION REQUIRED: high/critical dependency advisories need review and remediation before production release.');
}
