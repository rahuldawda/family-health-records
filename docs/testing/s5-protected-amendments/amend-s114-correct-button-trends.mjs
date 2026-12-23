#!/usr/bin/env node
// Amendment to TWO PROTECTED browser specs (STORY-026, STORY-084; CHANGED ASSERTIONS, for the qa-lead to approve): STORY-114 v1 (docs/design/contracts/CORRECTIONS.md
// section 2) puts "Correct" on each card of the point details and on each row of "Show as list" for a person who may correct. These specs still expect the screens
// without it. What each one guards stays: no button that leads nowhere, no "See on report", no empty "Source" column.
//   node docs/testing/s5-protected-amendments/amend-s114-correct-button-trends.mjs --check
//   node docs/testing/s5-protected-amendments/amend-s114-correct-button-trends.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const CHART = 'e2e/web/STORY-026-trend-chart.spec.ts';
const DELETED = 'e2e/web/STORY-084-source-deleted.spec.ts';
const EDITS = [
  [CHART, "toEqual(['Date', 'Value', 'Unit', 'Status', 'Report range']);", "toEqual(['Date', 'Value', 'Unit', 'Status', 'Report range', 'Correct']);"],
  [CHART, ".filter((id) => !id.startsWith('trend-row-see-')));", ".filter((id) => !id.startsWith('trend-row-see-') && !id.startsWith('trend-row-change-')));"],
  [CHART, "await expect(table.getByRole('button'), 'no button in the list leads nowhere').toHaveCount(0);", "await expect(table.locator('button:not([data-testid^=\"trend-row-change-\"])'), 'no button in the list leads nowhere').toHaveCount(0);"],
  [CHART, "'\"Close\" is the only button of the details').toHaveText(['Close']);", "'\"Close\" and one \"Correct\" per card are the only buttons of the details').toHaveText(['Close', 'Correct', 'Correct']);"],
  [CHART, "await expect(T(page, `trend-see-${unv.id}`)).toHaveCount(0);\n  await expect(T(page, 'trend-details').getByRole('button')).toHaveText(['Close']);", "await expect(T(page, `trend-see-${unv.id}`)).toHaveCount(0);\n  await expect(T(page, 'trend-details').getByRole('button')).toHaveText(['Close', 'Correct']);"],
  [DELETED, "'v1: the report page is not built, so no button').toHaveCount(0);\n  await expect(T(page, 'trend-details').getByRole('button')).toHaveText(['Close']);", "'v1: the report page is not built, so no button').toHaveCount(0);\n  await expect(T(page, 'trend-details').getByRole('button')).toHaveText(['Close', 'Correct']);"],
  [DELETED, "await expect(T(page, 'trend-table-1').getByRole('button'), 'no button in the list leads nowhere').toHaveCount(0);", "await expect(T(page, 'trend-table-1').locator('button:not([data-testid^=\"trend-row-change-\"])'), 'no button in the list leads nowhere').toHaveCount(0);"],
  [DELETED, "await expect(T(page, 'trend-table-1').locator('th').last()).toHaveText('Source');", "await expect(T(page, 'trend-table-1').locator('th').nth(-2)).toHaveText('Source');"],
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
