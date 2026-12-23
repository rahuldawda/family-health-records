#!/usr/bin/env node
// Amendment to ONE PROTECTED helper and ONE PROTECTED Playwright spec (qa-lead, 22 Dec 2026), clinical M3 (docs/clinical/S5-B7-converted-range.md), an expected-value change:
// a converted point's sentence is "..., High, report range under 2.6 mmol/L as printed, about 100 mg/dL". `SENTENCE` (e2e/web/support/trends.ts) accepted only "report range under 100".
//  - SENTENCE now also accepts, and only after a range that is followed by its unit, the words "as printed" and then (optionally) ", about <n> or <n> to <n> <unit>". An unconverted point still needs a bare range
//    ("report range under 100"); a unit on a range without "as printed" is still refused; the group numbers the specs read (4 status, 6 unverified, 7 source deleted) are unchanged.
//  - e2e/web/STORY-026-trend-chart.spec.ts: the converted point's name no longer must be free of "mmol" (the printed range is in its own unit by rule): it must not say "millimoles" (the VALUE stays in mg/dL), and it
//    must end its range in "under 2.6 mmol/L as printed, about 100 mg/dL"; the details' range line asserts the same words instead of "under <digits>".
// No other STORY-026, 027, 084 or 094 spec and no Maestro flow pins the old pattern (checked by search: only `sentenceOf` in the two specs, whose other users read unconverted points, and "Report range" in a Maestro table header).
//   node docs/testing/s5-protected-amendments/amend-b7-sentence-converted.mjs --check
//   node docs/testing/s5-protected-amendments/amend-b7-sentence-converted.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const UNIT = '[A-Za-z%µ/]+';
const jobs = [
  { file: 'e2e/web/support/trends.ts', edits: [
    ['(, report range (?:under|over)? ?[0-9.]+(?: to [0-9.]+)?)?(, unverified)?',
     `(, report range (?:under|over)? ?[0-9.]+(?: to [0-9.]+)?(?: ${UNIT} as printed(?:, about [0-9.]+(?: to [0-9.]+)? ${UNIT})?)?)?(, unverified)?`],
  ] },
  { file: 'e2e/web/STORY-026-trend-chart.spec.ts', edits: [
    ["  expect(mmName).toMatch(/, 143 milligrams per decilitre, High/); expect(mmName).not.toMatch(/mmol|millimoles/);\n",
     "  expect(mmName).toMatch(/, 143 milligrams per decilitre, High/); expect(mmName).not.toMatch(/millimoles/);\n  expect(mmName, 'clinical M3: the printed range as printed, then our figure').toMatch(/, report range under 2\\.6 mmol\\/L as printed, about 100 mg\\/dL$/);\n"],
    ["  await expect(T(page, `trend-detail-range-${conv.id}`)).toContainText(/Report range under \\d+/);\n",
     "  await expect(T(page, `trend-detail-range-${conv.id}`)).toContainText(/Report range under 2\\.6 mmol\\/L as printed, about 100 mg\\/dL/);\n  await expect(T(page, `trend-detail-range-${conv.id}`)).not.toContainText('under 101');\n"],
  ] },
];
const problems = [];
const texts = jobs.map((j) => {
  const t = readFileSync(resolve(root, j.file), 'utf8');
  for (const [old] of j.edits) { const n = t.split(old).length - 1; if (n !== 1) problems.push(`${j.file}: expected the old text once, found ${n}: ${old.slice(0, 70)}`); }
  return t;
});
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
jobs.forEach((j, i) => { let t = texts[i]; for (const [o, n] of j.edits) t = t.replace(o, () => n); writeFileSync(resolve(root, j.file), t); process.stdout.write(`amended ${j.file}\n`); });
