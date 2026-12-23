#!/usr/bin/env node
// Amendment to ONE PROTECTED web spec (STORY-108 AC-4, feat/s5-a12-save-values, docproc, 23 Dec 2026): a step, no assertion changes. The answer "Yes" is saved when the screen is left. The report in
// this test has one waiting value, so "Yes" leads to the "All done." screen, which has no `review-check-back`: the click waited until the test timed out. The step now leaves by whichever of the two
// screens is shown ("All done" -> Done, or the next value -> Back).
//
//   node docs/testing/s5-protected-amendments/amend-a12-web-leave-after-yes.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a12-web-leave-after-yes.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/web/STORY-108-save-values.spec.ts';
const old = `  await T(page, 'review-yes').click();
  await T(page, 'review-check-back').click();
`;
const next = `  await T(page, 'review-yes').click();
  await T(page, 'review-done-close').or(T(page, 'review-check-back')).click();
`;

const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(old).length - 1;
if (n !== 1) { process.stderr.write(`${file}: the old text occurs ${n} times, not once. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the old text is found exactly once (1 edit, 1 file)\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(old, () => next));
process.stdout.write(`amended ${file}\n`);
