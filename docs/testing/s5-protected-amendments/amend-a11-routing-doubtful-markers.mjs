#!/usr/bin/env node
// Amendment to a PROTECTED harness file (S5-A11, e2e/support/seed-review-data.ts), qa-lead, 22 Dec 2026. The AC-8 seed made the LAST two of fx22's twelve values doubtful, but those are HDL_C and LDL_C, so the "confident marker" the
// spec and the Maestro flow follow (LDL_C) was itself waiting and had no point on its trend: a seed defect, not a product one. The doubtful pair becomes NEUT_PCT and LYMPH_PCT (indices 6 and 7), which the spec already names as having no trend row.
//
//   node docs/testing/s5-protected-amendments/amend-a11-routing-doubtful-markers.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a11-routing-doubtful-markers.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/support/seed-review-data.ts';
const edits = [
  ['export const CONFIDENT = 10;', "export const CONFIDENT = 10;\n/** Which of the twelve are doubtful (confidence 0): NEUT_PCT and LYMPH_PCT, by position in the fixture's own list. LDL_C stays confident, so its trend has the point. */\nconst DOUBTFUL = new Set([6, 7]);"],
  ['the first ten are confident (confidence 1), the last two doubtful (confidence 0).', 'ten are confident (confidence 1), two doubtful (confidence 0: positions 6 and 7, NEUT_PCT and LYMPH_PCT).'],
  ['confidence: i < CONFIDENT ? 1 : 0,', 'confidence: DOUBTFUL.has(i) ? 0 : 1,'],
];
let text = readFileSync(resolve(root, file), 'utf8');
for (const [old] of edits) {
  const n = text.split(old).length - 1;
  if (n !== 1) { process.stderr.write(`${file}: expected "${old.slice(0, 40)}" exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
}
if (check) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
for (const [old, neu] of edits) text = text.replace(old, () => neu);
writeFileSync(resolve(root, file), text);
process.stdout.write(`amended ${file}\n`);
