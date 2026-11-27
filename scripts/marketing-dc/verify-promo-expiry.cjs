#!/usr/bin/env node
/* eslint-disable */
/**
 * verify-promo-expiry.cjs — verify the Founding Member Offer auto-expiry
 * gating (UX-10 / task 42a) in the generated pricing logic file.
 *
 * Intended home in the repo: scripts/marketing-dc/verify-promo-expiry.cjs
 * (next to the generator scripts/marketing-dc/convert.js).
 *
 * Checks (all must pass, exit 0; any failure exits 1):
 *  1. node --check passes on pricing.js.
 *  2. All 10 gating markers present (endsAt, offerActive decl + export,
 *     per-plan flag, plan-note, hasChip, offerOn, offerPill, offerFine,
 *     FAQ yearlyOnly filter).
 *  3. Boundary predicate: offerActive is true at 2026-12-31T23:59:59Z and
 *     false from 2027-01-01T00:00:00Z (evaluated from the file's own
 *     endsAt value, so a future date change is still tested correctly).
 *  4. No pricing values changed: Starter $29/$39, Growth $59/$79,
 *     Professional $119/$159, Business $239/$319 (yearly/monthly),
 *     Enterprise from $799, 14-day trial.
 *  5. Promo copy unchanged: "Ends 31 December 2026" and
 *     "before January 1, 2027" still present.
 *
 * USAGE
 * -----
 *   node scripts/marketing-dc/verify-promo-expiry.cjs [path/to/pricing.js]
 * Default path is resolved from this script's location in the repo:
 *   frontend/src/lib/marketing/dc/logic/pp/pricing.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const DEFAULT_TARGET = path.join(
  __dirname, '..', '..', '..',
  'frontend', 'src', 'lib', 'marketing', 'dc', 'logic', 'pp', 'pricing.js'
);
const target = process.argv[2] ? path.resolve(process.argv[2]) : DEFAULT_TARGET;

let failures = 0;
const check = (label, ok, detail) => {
  console.log((ok ? 'PASS' : 'FAIL') + '  ' + label + (detail ? ' — ' + detail : ''));
  if (!ok) failures++;
};

if (!fs.existsSync(target)) {
  console.error('FAIL  pricing.js not found at ' + target);
  process.exit(1);
}
const src = fs.readFileSync(target, 'utf8');

// 1. node --check
try {
  execFileSync(process.execPath, ['--check', target], { stdio: 'pipe' });
  check('1. node --check', true);
} catch (e) {
  check('1. node --check', false, (e.stderr || e.message || '').toString().trim().slice(0, 300));
}

// 2. Gating markers
const MARKERS = [
  ["endsAt '2027-01-01T00:00:00Z'", "endsAt: '2027-01-01T00:00:00Z'"],
  ['offerActive declaration', 'const offerActive = Date.now() < Date.parse(offer.endsAt);'],
  ['offerActive exported', 'return { saveOf, offer, offerActive, trial,'],
  ['per-plan offer flag gated', 'const offer = yearly && D.offerActive && D.offer.plans.includes(p.id);'],
  ['plan-note gated', 'D.offerActive && D.offer.plans.includes(p.id) ? '],
  ['hasChip gated', 'hasChip: D.offerActive && D.offer.plans.includes(p.id),'],
  ['offerOn gated', 'offerOn: yearly && D.offerActive,'],
  ['offerPill gated', 'offerPill: D.offerActive ? `'],
  ['offerFine gated', 'offerFine: D.offerActive ? `'],
  ['FAQ yearlyOnly gated', "f[3] !== 'yearlyOnly' || (yearly && D.offerActive)"],
];
for (const [label, marker] of MARKERS) check('2. ' + label, src.includes(marker));

// 3. Boundary predicate, evaluated from the file's own endsAt value
const m = src.match(/endsAt:\s*'([^']+)'/);
if (!m) {
  check('3. boundary (endsAt readable)', false, 'no endsAt literal found');
} else {
  const endsAt = m[1];
  const active = t => new Date(t).getTime() < Date.parse(endsAt);
  const cases = [
    ['2026-11-24T00:00:00Z', true],
    ['2026-12-31T23:59:59Z', true],
    ['2027-01-01T00:00:00Z', false],
    ['2027-06-01T00:00:00Z', false],
  ];
  for (const [t, exp] of cases) {
    check('3. boundary ' + t + ' -> ' + exp, active(t) === exp, 'endsAt=' + endsAt);
  }
}

// 4. Pricing values unchanged
const EXPECTED = [
  ['Starter yearly 29 / monthly 39', /id: 'starter'[^}]*monthly:\s*39,\s*yearly:\s*29/],
  ['Growth yearly 59 / monthly 79', /id: 'growth'[^}]*monthly:\s*79,\s*yearly:\s*59/],
  ['Professional yearly 119 / monthly 159', /id: 'professional'[^}]*monthly:\s*159,\s*yearly:\s*119/],
  ['Business yearly 239 / monthly 319', /id: 'business'[^}]*monthly:\s*319,\s*yearly:\s*239/],
  ['Enterprise from 799', /enterpriseFrom\s*=\s*799/],
  ['14-day trial', /trial\s*=\s*\{\s*days:\s*14/],
];
for (const [label, re] of EXPECTED) check('4. ' + label, re.test(src));

// 5. Promo copy unchanged
check('5. copy "Ends 31 December 2026"', src.includes('Ends 31 December 2026'));
check('5. copy "before January 1, 2027"', src.includes('before January 1, 2027'));

console.log(failures === 0
  ? '[promo-expiry] ALL CHECKS PASSED for ' + target
  : '[promo-expiry] ' + failures + ' CHECK(S) FAILED for ' + target);
process.exit(failures === 0 ? 0 : 1);
