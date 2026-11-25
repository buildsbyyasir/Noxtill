#!/usr/bin/env node
/**
 * Convert a Gitleaks JSON report into a metadata-only summary.
 * Secret, Match, Email, and other potentially sensitive content is deliberately omitted.
 */
import fs from "node:fs";

const [inputPath, outputPath] = process.argv.slice(2);
if (!inputPath || !outputPath) {
  console.error("Usage: node summarize-gitleaks-history.mjs <report.json> <summary.md>");
  process.exit(2);
}

let report;
try {
  report = JSON.parse(fs.readFileSync(inputPath, "utf8"));
} catch (error) {
  console.error("Unable to read Gitleaks JSON report:", error instanceof Error ? error.message : String(error));
  process.exit(2);
}

const findings = Array.isArray(report) ? report : Array.isArray(report?.findings) ? report.findings : [];
const clean = (value) => String(value ?? "").replace(/[|\r\n\t`]/g, " ").slice(0, 500);
const lines = [
  "# Gitleaks history scan — sanitized findings",
  "",
  `Detections: **${findings.length}**`,
  "",
  "Secret and matched-text values are intentionally excluded from this report.",
  "",
];

if (findings.length) {
  lines.push("| Rule | File | Line | Commit | Date | Fingerprint |", "|---|---|---:|---|---|---|");
  for (const finding of findings) {
    lines.push(
      `| ${clean(finding.RuleID)} | ${clean(finding.File)} | ${clean(finding.StartLine)} | ${clean(finding.Commit)} | ${clean(finding.Date)} | ${clean(finding.Fingerprint)} |`,
    );
  }
} else {
  lines.push("No Gitleaks detections were returned.");
}

fs.writeFileSync(outputPath, lines.join("\n") + "\n", { mode: 0o600 });
console.log(`Gitleaks report summarized: ${findings.length} metadata-only finding(s).`);
