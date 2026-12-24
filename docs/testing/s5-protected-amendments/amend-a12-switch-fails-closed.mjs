#!/usr/bin/env node
// Change to ONE PROTECTED test (S5-A12, security S1: a threshold file that does not say `autoAcceptOn: true` has auto-accept off). NEEDS THE QA-LEAD.
// SETUP ONLY, no assertion changes: the test's made-up threshold file now says the switch is on, as the shipped file must when it is turned on.
//
//   node docs/testing/s5-protected-amendments/amend-a12-switch-fails-closed.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a12-switch-fails-closed.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'packages/core/test/STORY-013.routing.test.ts';
const old = "const cfg = parseThresholds({ version: 'x', autoAccept: { digital: 0.8, 'embedded-ocr': null, ocr: null } });\n    expect(routeValue({ ...base, confidence: 0.8 }, cfg)";
const neu = "const cfg = parseThresholds({ version: 'x', autoAcceptOn: true, autoAccept: { digital: 0.8, 'embedded-ocr': null, ocr: null } });\n    expect(routeValue({ ...base, confidence: 0.8 }, cfg)";

const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(old).length - 1;
if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: 1 old text found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(old, () => neu));
process.stdout.write(`amended ${file} (1 edit)\n`);
