#!/usr/bin/env node
// Amendment to TWO PROTECTED browser specs (STORY-026, STORY-084; CHANGED ASSERTIONS, for the qa-lead to approve): STORY-114 v1 (docs/design/contracts/CORRECTIONS.md
// section 2) puts "Correct" under "See on report" on each card of the point details and in the last column of "Show as list", for a person who may correct. These specs
// still expect the screens without it. What each one guards stays: one "See on report" per value with a report, and no other button. Updated 24 Dec for the S5-B10 base.
//   node docs/testing/s5-protected-amendments/amend-s114-correct-button-trends.mjs --check
//   node docs/testing/s5-protected-amendments/amend-s114-correct-button-trends.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const CHART = 'e2e/web/STORY-026-trend-chart.spec.ts';
const DELETED = 'e2e/web/STORY-084-source-deleted.spec.ts';
const EDITS = [
  [CHART, ".filter((id) => !id.startsWith('trend-row-see-')));", ".filter((id) => !id.startsWith('trend-row-see-') && !id.startsWith('trend-row-change-')));"],
  [CHART, "await expect(table.getByRole('button'), 'one button for each row with a report, and no other')", "await expect(table.locator('button:not([data-testid^=\"trend-row-change-\"])'), 'one button for each row with a report, and no other')"],
  [CHART, "toHaveText(['Close', 'See on report', 'See on report']);", "toHaveText(['Close', 'See on report', 'Correct', 'See on report', 'Correct']);"],
  [CHART, "toHaveAccessibleName(`See on report: HDL cholesterol, ${dmy(unv.date)}`);\n  await expect(T(page, 'trend-details').getByRole('button')).toHaveText(['Close', 'See on report']);", "toHaveAccessibleName(`See on report: HDL cholesterol, ${dmy(unv.date)}`);\n  await expect(T(page, 'trend-details').getByRole('button')).toHaveText(['Close', 'See on report', 'Correct']);"],
  [DELETED, "await expect(T(page, 'trend-details').getByRole('button')).toHaveText(['Close', 'See on report']);", "await expect(T(page, 'trend-details').getByRole('button')).toHaveText(['Close', 'See on report', 'Correct']);"],
  [DELETED, "await expect(T(page, 'trend-table-1').getByRole('button'), 'one button for each row whose report is still there, and no other')", "await expect(T(page, 'trend-table-1').locator('button:not([data-testid^=\"trend-row-change-\"])'), 'one button for each row whose report is still there, and no other')"],
];

const texts = new Map([CHART, DELETED].map((f) => [f, readFileSync(resolve(root, f), 'utf8')]));
for (const [f, from, to] of EDITS) {
  const text = texts.get(f);
  const n = text.split(from).length - 1;
  if (n !== 1) { process.stderr.write(`${f}: expected the old text exactly once, found ${n} (already amended?): ${from}\nNothing was changed.\n`); process.exit(1); }
  texts.set(f, text.replace(from, () => to));
}
if (process.argv.includes('--check')) { process.stdout.write(`ok: each of the ${EDITS.length} old texts is found exactly once\n`); process.exit(0); }
for (const [f, text] of texts) writeFileSync(resolve(root, f), text);
process.stdout.write(`amended ${[...texts.keys()].join(' and ')}\n`);
