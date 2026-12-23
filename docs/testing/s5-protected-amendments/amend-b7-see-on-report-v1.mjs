#!/usr/bin/env node
// Amendment to FIVE PROTECTED tests (react-developer, 23 Dec 2026), for the qa-lead to approve: the design review of PR #105 (finding 1, team lead decision) and owner decision OD-026.
// "See on report" opens the report page, which is S5-B10 (v1.1). In v1 no host passes `onSee`, the button did nothing, and NAVIGATION 11.1 says no button leads nowhere. It is now drawn only when `onSee` is passed
// (docs/design/contracts/S5-B7.md, "v1: no See on report"). What the tests assert changes, so this is not the fast path:
//   - component tests (web, Android): the rows that had a button still have one WHEN `onSee` is passed (kept), and have none without it (added).
//   - browser and Android flows: the button is now asserted ABSENT, and no button or link leads anywhere from the details (only "Close") or the list (none).
//   - browser list view: with no deleted source and no way to open a report, there is no empty "Source" column (LDL seed: five columns). With a deleted source the column stays (asserted in the STORY-084 spec).
//
//   node docs/testing/s5-protected-amendments/amend-b7-see-on-report-v1.mjs --check
//   node docs/testing/s5-protected-amendments/amend-b7-see-on-report-v1.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');

const unit = [[
  "  it('STORY-084 AC1 a deleted source has no \"See on report\" in the list; the others do', () => {\n"
  + "    expect(byId(html, 'trend-row-see-a-del')).toBeNull();\n"
  + "    for (const id of ['a-high', 'a-in', 'a-unv', 'a-none', 'a-d1', 'a-d2']) expect(byId(html, `trend-row-see-${id}`), id).not.toBeNull();\n"
  + "  });\n",
  "  it('STORY-084 AC1 a deleted source has no \"See on report\" in the list; the others do when the report can be opened (`onSee`)', () => {\n"
  + "    const open = chartHtml(one, { view: 'table', onSee: noop });\n"
  + "    expect(byId(open, 'trend-row-see-a-del')).toBeNull();\n"
  + "    for (const id of ['a-high', 'a-in', 'a-unv', 'a-none', 'a-d1', 'a-d2']) expect(byId(open, `trend-row-see-${id}`), id).not.toBeNull();\n"
  + "  });\n"
  + "  it('STORY-084 v1 (OD-026) without `onSee` no row has \"See on report\": no button leads nowhere', () => {\n"
  + "    for (const id of ['a-high', 'a-in', 'a-unv', 'a-none', 'a-del', 'a-d1', 'a-d2']) expect(byId(html, `trend-row-see-${id}`), id).toBeNull();\n"
  + "    expect(pageText(html)).not.toMatch(/see on report/i);\n"
  + "  });\n",
]];

const files = {
  'apps/web/test/STORY-026.trend-chart.test.tsx': unit,
  'apps/mobile/test/STORY-026.trend-chart.test.tsx': unit,
  'e2e/web/STORY-026-trend-chart.spec.ts': [
    ["  expect(head).toEqual(['Date', 'Value', 'Unit', 'Status', 'Report range', 'Source']);\n",
      "  expect(head, 'no deleted source in this list and no report page in v1: no empty \"Source\" column').toEqual(['Date', 'Value', 'Unit', 'Status', 'Report range']);\n"],
    ["    if (p.deleted) await expect(T(page, `trend-row-see-${p.id}`)).toHaveCount(0); else await expect(T(page, `trend-row-see-${p.id}`)).toBeVisible();\n  }\n",
      "    await expect(T(page, `trend-row-see-${p.id}`), 'no \"See on report\" in v1').toHaveCount(0);\n  }\n"
      + "  await expect(table.getByRole('button'), 'no button in the list leads nowhere').toHaveCount(0);\n"
      + "  await expect(table.getByRole('link')).toHaveCount(0);\n"],
    ["  await expect(T(page, `trend-see-${same[0]!.id}`)).toBeVisible(); await expect(T(page, `trend-see-${same[1]!.id}`)).toBeVisible();\n",
      "  await expect(T(page, `trend-see-${same[0]!.id}`)).toHaveCount(0); await expect(T(page, `trend-see-${same[1]!.id}`)).toHaveCount(0);\n"
      + "  await expect(T(page, 'trend-details').getByRole('button'), '\"Close\" is the only button of the details').toHaveText(['Close']);\n"
      + "  await expect(T(page, 'trend-details').getByRole('link')).toHaveCount(0);\n"],
    ["test('STORY-026 AC-6 the details: unverified and no-range points carry their words and chips; \"See on report\" is the main action for a live source (web)',",
      "test('STORY-026 AC-6 the details: unverified and no-range points carry their words and chips; v1 has no \"See on report\" and no button that leads nowhere (web)',"],
    ["  await expect(T(page, `trend-see-${unv.id}`)).toBeVisible();\n",
      "  await expect(T(page, `trend-see-${unv.id}`)).toHaveCount(0);\n"
      + "  await expect(T(page, 'trend-details').getByRole('button')).toHaveText(['Close']);\n"],
    ["test('STORY-026 AC-8 a Viewer sees the same tab and the same chart, with no \"Check them\" and no \"Add a report\", and \"See on report\" works for them (web)',",
      "test('STORY-026 AC-8 a Viewer sees the same tab and the same chart, with no \"Check them\" and no \"Add a report\", and opens the point details like anyone (web)',"],
    ["  await openDetails(page, p.id);\n  await expect(T(page, `trend-see-${p.id}`)).toBeVisible();\n",
      "  await openDetails(page, p.id);\n  await expect(T(page, `trend-detail-value-${p.id}`)).toContainText(p.text);\n  await expect(T(page, `trend-see-${p.id}`)).toHaveCount(0);\n"
      + "  await expect(T(page, 'trend-details').getByRole('button')).toHaveText(['Close']);\n"],
  ],
  'e2e/web/STORY-084-source-deleted.spec.ts': [
    ["give no way to open the report; the others do (web)',", "give no way to open the report; in v1 the others give none either (web)',"],
    ["  await expect(T(page, `trend-see-${live.id}`)).toBeVisible();\n",
      "  await expect(T(page, `trend-see-${live.id}`), 'v1: the report page is not built, so no button').toHaveCount(0);\n"
      + "  await expect(T(page, 'trend-details').getByRole('button')).toHaveText(['Close']);\n"],
    ["  for (const p of HGB().filter((x) => x.id !== id)) await expect(T(page, `trend-row-see-${p.id}`), p.date).toBeVisible();\n",
      "  for (const p of HGB().filter((x) => x.id !== id)) await expect(T(page, `trend-row-see-${p.id}`), p.date).toHaveCount(0);\n"
      + "  await expect(T(page, 'trend-table-1').getByRole('button'), 'no button in the list leads nowhere').toHaveCount(0);\n"
      + "  await expect(T(page, 'trend-table-1').locator('th').last()).toHaveText('Source');\n"],
  ],
  'e2e/mobile/STORY-026-trend-chart.yaml': [
    ["- assertVisible:\n    text: \"See on report\"\n", "# v1 (OD-026): the report page is not built, so there is no button that would lead nowhere\n- assertNotVisible:\n    text: \"See on report\"\n"],
  ],
};

const planned = [];
let bad = false;
for (const [file, edits] of Object.entries(files)) {
  let src = readFileSync(resolve(root, file), 'utf8');
  for (const [from, to] of edits) {
    const n = src.split(from).length - 1;
    if (n !== 1) { process.stderr.write(`${file}: expected the old text once, found ${n}: ${from.split('\n')[0]}\n`); bad = true; continue; }
    src = src.replace(from, () => to);
  }
  planned.push([file, src]);
}
if (bad) { process.stderr.write('Nothing was changed.\n'); process.exit(1); }
if (check) { process.stdout.write(`ok: every old text is found exactly once in ${planned.length} files\n`); process.exit(0); }
for (const [file, src] of planned) { writeFileSync(resolve(root, file), src); process.stdout.write(`amended ${file}\n`); }
