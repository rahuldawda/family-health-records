#!/usr/bin/env node
// Amendment to ONE PROTECTED e2e helper (team lead, fast path: type change only, 22 Dec 2026).
// PR #120 (auto-accept floors) made `hold` a required input of routeValue, so a caller cannot skip the dictionary gate.
// The S5-A11 AC-8 seed routes fx22 values as the upload would; it passes `hold: null` now (no lookalike hold on these markers). Nothing else changes.
//
//   node docs/testing/s5-protected-amendments/amend-a11-seed-hold.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a11-seed-hold.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/support/seed-review-data.ts';
const old = "marker_code: v.marker_code, unit_recognised: true, plausible: true }, shippedThresholds)";
const neu = "marker_code: v.marker_code, unit_recognised: true, plausible: true, hold: null }, shippedThresholds)";

const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(old).length - 1;
if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(old, () => neu));
process.stdout.write(`amended ${file}\n`);
