#!/usr/bin/env node
// Amendment to QA's S5-B8 Playwright spec (STORY-028), requested by the S5-B8 builder, 22 Dec 2026. One defect in the test itself:
// the "None out of range" test sets `ref_low = 30` on every value of the other person, whose second value is HGB 12.8 g/dL. 12.8 is below 30, so it is Low (the report's own range decides, O5-B)
// and Out of range holds that card, as the build rightly shows (the failure screenshot shows "Hemoglobin 12.8 g/dL, Low, Report range 30 to 9999"). A lower bound of 1 puts every seeded value of that person in range.
//   node docs/testing/s5-protected-amendments/amend-s5b8-none-out-of-range-seed.mjs --check
//   node docs/testing/s5-protected-amendments/amend-s5b8-none-out-of-range-seed.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const file = resolve(import.meta.dirname, '../../../e2e/web/STORY-028-health-summary.spec.ts');
const OLD = "set flag = null, ref_low = 30, ref_high = 9999 where profile_id = '${w.people.other}'";
const NEW = "set flag = null, ref_low = 1, ref_high = 9999 where profile_id = '${w.people.other}'";
const text = readFileSync(file, 'utf8');
const n = text.split(OLD).length - 1;
if (n !== 1) { process.stderr.write(`the old text occurs ${n} times, not once. Nothing was changed.\n`); process.exit(1); }
if (process.argv.includes('--check')) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(file, text.replace(OLD, () => NEW));
process.stdout.write('amended e2e/web/STORY-028-health-summary.spec.ts\n');
