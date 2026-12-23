#!/usr/bin/env node
// Amendment to three PROTECTED tests (S5-A11), written by the developer, UNAPPLIED, needs the qa-lead: a CHANGED ASSERTION.
// Design (docs/design/contracts/S5-A12.md on docs/design-a11-b9 @53ffaec4, "Values to check, done state"): "Your checked values are on your charts." is untrue for a checked value
// with no date, or with no known test, number or unit, which Trends leaves out. The product now says `review.done.lineSome`, the sentence that is true in every case, until core can tell
// which case it is (the check beside buildSeries that S5-A12 adds). The three done-state tests expect the new sentence; nothing else changes.
//
//   node docs/testing/s5-protected-amendments/amend-a11-done-line.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a11-done-line.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const files = ['apps/web/test/STORY-014.value-review.test.tsx', 'apps/mobile/test/STORY-014.value-review.test.tsx', 'e2e/web/STORY-014-value-review.spec.ts'];
const line = "('Your checked values are on your charts.')";
const neu = "('Checked values show in Trends if they have a date and the app can put them on a chart.')";
const texts = files.map((file) => {
  const text = readFileSync(resolve(root, file), 'utf8');
  const n = text.split(line).length - 1;
  if (n !== 1) { process.stderr.write(`${file}: expected the old sentence exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
  return text.replace(line, () => neu);
});
if (check) { process.stdout.write('ok: the old sentence is found exactly once in each of the three files\n'); process.exit(0); }
files.forEach((file, i) => { writeFileSync(resolve(root, file), texts[i]); process.stdout.write(`amended ${file}\n`); });
