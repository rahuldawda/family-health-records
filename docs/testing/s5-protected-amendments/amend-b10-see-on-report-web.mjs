#!/usr/bin/env node
// Amendment to THREE PROTECTED web specs (qa-lead, 23 Dec 2026): S5-B10 ("See on report", the page view and the values on a report) is v1 for every role (team lead decision), so the
// tests that amend-b7-see-on-report-v1 turned to "absent" now assert the button (present, its words and spoken name) and what it opens (the right report and page, then back with the focus).
// Changed assertions, so not the fast path. Goes in the PR that builds S5-B10 (feat/s5-b10-see-on-report); it does not pass without that code.
//   STORY-026: the list view (Source column, one button a row), the same-day stack (one button a value, two different reports), the AC-6 details (page 2 of 3), the Viewer.
//   STORY-084: live values have the button in the details and the list, and it opens their report; every deleted-source assertion is unchanged.
//   STORY-057 AC-6: the value list and "See on report" are there, the button is a Tab stop, it opens /reports/<id>/page/2; reading the report opens no file.
//
//   node docs/testing/s5-protected-amendments/amend-b10-see-on-report-web.mjs --check
//   node docs/testing/s5-protected-amendments/amend-b10-see-on-report-web.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');

const edits = [
  [
    "e2e/web/STORY-026-trend-chart.spec.ts",
    "const LDL = () => mainPoints('LDL_C');\n",
    "const LDL = () => mainPoints('LDL_C');\n\n/** The report a value was read from. */\nconst reportOf = async (valueId: string): Promise<string> => (await db().rows(`select document_id from public.lab_values where id = '${valueId}'`))[0]![0]!;\n/** \"See on report\" (S5-B10, STORY-015 AC3, STORY-084 AC2): the button opens that report's page over the chart, asks for that report's file and no other, and Back gives the chart and the focus back.\n *  The seeded values have no stored box, so the page says the row is not marked: it says so only on the page of the value that was asked for. The picture and the frame are in STORY-015-report-values.spec.ts. */\nasync function expectOpensReport(page: import('@playwright/test').Page, button: string, want: { valueId: string; page: number; pages: number; date: string; person: string }): Promise<void> {\n  const documentId = await reportOf(want.valueId);\n  const url = page.url();\n  const asked = page.waitForRequest((r) => r.url().includes('/functions/v1/sign-download') && r.method() === 'POST');\n  await T(page, button).click();\n  const over = T(page, 'see-on-report');\n  await expect(over.getByTestId('report-page-title')).toHaveText(`Page ${want.page} of ${want.pages}`);\n  await expect(over.getByTestId('report-page-report')).toHaveText(`Lab report, ${want.date}. For ${want.person}`);\n  await expect(over.getByTestId('report-page-nobox')).toBeVisible();\n  expect((await asked).postDataJSON(), 'the file asked for is the one this value came from').toEqual({ document_id: documentId });\n  await over.getByTestId('report-page-back').click();\n  await expect(over).toHaveCount(0);\n  await expect.poll(() => page.evaluate(() => document.activeElement?.getAttribute('data-testid') ?? ''), { message: 'focus returns to the button pressed' }).toBe(button);\n  expect(page.url(), 'the page over a chart has no address of its own').toBe(url);\n}\n",
  ],
  [
    "e2e/web/STORY-026-trend-chart.spec.ts",
    "  expect(head, 'no deleted source in this list and no report page in v1: no empty \"Source\" column').toEqual(['Date', 'Value', 'Unit', 'Status', 'Report range']);\n",
    "  expect(head, 'the \"Source\" column holds \"See on report\"').toEqual(['Date', 'Value', 'Unit', 'Status', 'Report range', 'Source']);\n",
  ],
  [
    "e2e/web/STORY-026-trend-chart.spec.ts",
    "    await expect(T(page, `trend-row-see-${p.id}`), 'no \"See on report\" in v1').toHaveCount(0);\n  }\n  await expect(table.getByRole('button'), 'no button in the list leads nowhere').toHaveCount(0);\n  await expect(table.getByRole('link')).toHaveCount(0);\n",
    "    const see = T(page, `trend-row-see-${p.id}`);\n    if (p.deleted) await expect(see).toHaveCount(0);\n    else {\n      await expect(see).toHaveText('See on report');\n      await expect(see, 'the spoken name tells the rows apart').toHaveAccessibleName(`See on report: LDL cholesterol, ${dmy(p.date)}`);\n    }\n  }\n  await expect(table.getByRole('button'), 'one button for each row with a report, and no other').toHaveCount(want.filter((p) => !p.deleted).length);\n  await expect(table.getByRole('link')).toHaveCount(0);\n  const newest = want.at(-1)!;\n  await expectOpensReport(page, `trend-row-see-${newest.id}`, { valueId: newest.id, page: 1, pages: 1, date: dmy(newest.date), person: w.mainName });\n  await expect(table, 'the list is as it was').toBeVisible();\n",
  ],
  [
    "e2e/web/STORY-026-trend-chart.spec.ts",
    "  await expect(T(page, `trend-see-${same[0]!.id}`)).toHaveCount(0); await expect(T(page, `trend-see-${same[1]!.id}`)).toHaveCount(0);\n  await expect(T(page, 'trend-details').getByRole('button'), '\"Close\" is the only button of the details').toHaveText(['Close']);\n  await expect(T(page, 'trend-details').getByRole('link')).toHaveCount(0);\n",
    "  await expect(T(page, 'trend-details').getByRole('button'), 'one \"See on report\" for each of the two values').toHaveText(['Close', 'See on report', 'See on report']);\n  await expect(T(page, 'trend-details').getByRole('link')).toHaveCount(0);\n  expect(await reportOf(same[0]!.id), 'the two values come from two reports').not.toBe(await reportOf(same[1]!.id));\n  for (const p of same) await expectOpensReport(page, `trend-see-${p.id}`, { valueId: p.id, page: 1, pages: 1, date: dmy(day), person: w.mainName });\n",
  ],
  [
    "e2e/web/STORY-026-trend-chart.spec.ts",
    "test('STORY-026 AC-6 the details: unverified and no-range points carry their words and chips; v1 has no \"See on report\" and no button that leads nowhere (web)',",
    "test('STORY-026 AC-6 the details: unverified and no-range points carry their words and chips; \"See on report\" opens the page of that value (web)',",
  ],
  [
    "e2e/web/STORY-026-trend-chart.spec.ts",
    "  await openTrends(page); await expectTabState(page, 'content');\n  await openTest(page, 'HDL_C');\n  const hdl = mainPoints('HDL_C');\n  const unv = hdl.find((p) => p.unverified)!; const norange = hdl.find((p) => p.date.startsWith(String(TREND_MARKS.noRangeYear)))!;\n",
    "  const hdl = mainPoints('HDL_C');\n  const unv = hdl.find((p) => p.unverified)!; const norange = hdl.find((p) => p.date.startsWith(String(TREND_MARKS.noRangeYear)))!;\n  // this value is on page 2 of a three-page report: the button opens its page, not the first one\n  await db().exec(`update public.documents set page_count = 3 where id = '${await reportOf(unv.id)}'; update public.lab_values set page_no = 2 where id = '${unv.id}';`);\n  await openTrends(page); await expectTabState(page, 'content');\n  await openTest(page, 'HDL_C');\n",
  ],
  [
    "e2e/web/STORY-026-trend-chart.spec.ts",
    "  await expect(T(page, `trend-see-${unv.id}`)).toHaveCount(0);\n  await expect(T(page, 'trend-details').getByRole('button')).toHaveText(['Close']);\n  await closeDetails(page);\n  await openDetails(page, norange.id);\n",
    "  await expect(T(page, `trend-see-${unv.id}`)).toHaveText('See on report');\n  await expect(T(page, `trend-see-${unv.id}`)).toHaveAccessibleName(`See on report: HDL cholesterol, ${dmy(unv.date)}`);\n  await expect(T(page, 'trend-details').getByRole('button')).toHaveText(['Close', 'See on report']);\n  await expectOpensReport(page, `trend-see-${unv.id}`, { valueId: unv.id, page: 2, pages: 3, date: dmy(unv.date), person: w.mainName });\n  await expect(T(page, `trend-detail-${unv.id}`), 'the details are as they were').toBeVisible();\n  await closeDetails(page);\n  await openDetails(page, norange.id);\n",
  ],
  [
    "e2e/web/STORY-026-trend-chart.spec.ts",
    "  await expect(T(page, `trend-see-${p.id}`)).toHaveCount(0);\n  await expect(T(page, 'trend-details').getByRole('button')).toHaveText(['Close']);\n});\n",
    "  await expect(T(page, `trend-see-${p.id}`)).toHaveText('See on report');\n  await expect(T(page, 'trend-details').getByRole('button')).toHaveText(['Close', 'See on report']);\n  await expectOpensReport(page, `trend-see-${p.id}`, { valueId: p.id, page: 1, pages: 1, date: dmy(p.date), person: w.mainName });\n});\n",
  ],
  [
    "e2e/web/STORY-084-source-deleted.spec.ts",
    "test.beforeEach(async () => { requireEnv(); w = await seedTrendsWorld(db()); });\n",
    "test.beforeEach(async () => { requireEnv(); w = await seedTrendsWorld(db()); });\n\n/** The report a value was read from. */\nconst reportOf = async (valueId: string): Promise<string> => (await db().rows(`select document_id from public.lab_values where id = '${valueId}'`))[0]![0]!;\n/** \"See on report\" (S5-B10, STORY-015 AC3, STORY-084 AC2): the button opens that report's page over the chart, asks for that report's file and no other, and Back gives the chart and the focus back.\n *  The seeded values have no stored box, so the page says the row is not marked: it says so only on the page of the value that was asked for. The picture and the frame are in STORY-015-report-values.spec.ts. */\nasync function expectOpensReport(page: import('@playwright/test').Page, button: string, want: { valueId: string; page: number; pages: number; date: string; person: string }): Promise<void> {\n  const documentId = await reportOf(want.valueId);\n  const url = page.url();\n  const asked = page.waitForRequest((r) => r.url().includes('/functions/v1/sign-download') && r.method() === 'POST');\n  await T(page, button).click();\n  const over = T(page, 'see-on-report');\n  await expect(over.getByTestId('report-page-title')).toHaveText(`Page ${want.page} of ${want.pages}`);\n  await expect(over.getByTestId('report-page-report')).toHaveText(`Lab report, ${want.date}. For ${want.person}`);\n  await expect(over.getByTestId('report-page-nobox')).toBeVisible();\n  expect((await asked).postDataJSON(), 'the file asked for is the one this value came from').toEqual({ document_id: documentId });\n  await over.getByTestId('report-page-back').click();\n  await expect(over).toHaveCount(0);\n  await expect.poll(() => page.evaluate(() => document.activeElement?.getAttribute('data-testid') ?? ''), { message: 'focus returns to the button pressed' }).toBe(button);\n  expect(page.url(), 'the page over a chart has no address of its own').toBe(url);\n}\n",
  ],
  [
    "e2e/web/STORY-084-source-deleted.spec.ts",
    "give no way to open the report; in v1 the others give none either (web)',",
    "give no way to open the report; the others do (web)',",
  ],
  [
    "e2e/web/STORY-084-source-deleted.spec.ts",
    "  await expect(T(page, `trend-see-${live.id}`), 'v1: the report page is not built, so no button').toHaveCount(0);\n  await expect(T(page, 'trend-details').getByRole('button')).toHaveText(['Close']);\n",
    "  await expect(T(page, `trend-see-${live.id}`)).toHaveText('See on report');\n  await expect(T(page, 'trend-details').getByRole('button')).toHaveText(['Close', 'See on report']);\n  await expectOpensReport(page, `trend-see-${live.id}`, { valueId: live.id, page: 1, pages: 1, date: dmy(live.date), person: NAMES.other });\n",
  ],
  [
    "e2e/web/STORY-084-source-deleted.spec.ts",
    "and so does its row in the list view, which has no link to the report (web)',",
    "and so does its row in the list view, which has no link to the report while the other rows do (web)',",
  ],
  [
    "e2e/web/STORY-084-source-deleted.spec.ts",
    "  for (const p of HGB().filter((x) => x.id !== id)) await expect(T(page, `trend-row-see-${p.id}`), p.date).toHaveCount(0);\n  await expect(T(page, 'trend-table-1').getByRole('button'), 'no button in the list leads nowhere').toHaveCount(0);\n  await expect(T(page, 'trend-table-1').locator('th').last()).toHaveText('Source');\n",
    "  const others = HGB().filter((x) => x.id !== id);\n  for (const p of others) await expect(T(page, `trend-row-see-${p.id}`), p.date).toHaveAccessibleName(new RegExp(`^See on report: .+, ${dmy(p.date)}$`));\n  await expect(T(page, 'trend-table-1').getByRole('button'), 'one button for each row whose report is still there, and no other').toHaveCount(others.length);\n  await expect(T(page, 'trend-table-1').locator('th').last()).toHaveText('Source');\n  await expectOpensReport(page, `trend-row-see-${others[0]!.id}`, { valueId: others[0]!.id, page: 1, pages: 1, date: dmy(others[0]!.date), person: NAMES.other });\n",
  ],
  [
    "e2e/web/STORY-084-source-deleted.spec.ts",
    "import { NAMES, T, chart, closeDetails, expectTabState,",
    "import { NAMES, T, chart, closeDetails, dmy, expectTabState,",
  ],
  [
    "e2e/web/STORY-057-report-screen.spec.ts",
    "test('STORY-057 AC-6 no control that opens something that does not exist yet: no search, filter, edit, change type, check values, thumbnails, value list, \"See on report\", Move to Trash',",
    "test('STORY-057 AC-6 no control that opens something that does not exist yet (no search, filter, edit, change type, check values, thumbnails, Move to Trash); the values are listed with \"See on report\", which opens the value\\'s page (STORY-015 AC3)',",
  ],
  [
    "e2e/web/STORY-057-report-screen.spec.ts",
    "    await openSeeded(page, 'a6', { values: [{ status: 'pending' }] });\n    for (const name of [/edit/i, /change type/i, /check (values|them)/i, /see on report/i, /move to trash/i, /^search/i, /filter/i]) await expect(page.getByRole('button', { name }), String(name)).toHaveCount(0);\n    await expect(page.locator('img, canvas')).toHaveCount(0);\n",
    "    const signed: unknown[] = [];\n    page.on('request', (r) => { if (r.url().includes('/functions/v1/sign-download') && r.method() === 'POST') signed.push(r.postDataJSON()); });\n    await openSeeded(page, 'a6', { pages: 3, values: [{ status: 'pending' }] });\n    // the one value of this report is on page 2 of 3\n    await db().exec(`update public.lab_values set page_no = 2 where document_id = '${reportId('a6')}'`);\n    const valueId = (await db().rows(`select id from public.lab_values where document_id = '${reportId('a6')}'`))[0]![0]!;\n    await page.reload();\n    for (const name of [/edit/i, /change type/i, /check (values|them)/i, /move to trash/i, /^search/i, /filter/i]) await expect(page.getByRole('button', { name }), String(name)).toHaveCount(0);\n    await expect(page.getByTestId('report-values-title')).toHaveText('Values in this report');\n    const see = page.getByTestId(`report-value-see-${valueId}`);\n    await expect(see).toHaveText('See on report');\n    await expect(see).toHaveAccessibleName(/^See on report: .+, 14 Jun 2026$/);\n    await expect(page.getByRole('button', { name: /see on report/i })).toHaveCount(1);\n    await expect(page.locator('img, canvas')).toHaveCount(0);\n    expect(signed, 'reading the report opens no file').toEqual([]);\n",
  ],
  [
    "e2e/web/STORY-057-report-screen.spec.ts",
    "    expect(new Set(interactive)).toEqual(new Set(['report-back', 'report-open']));\n",
    "    expect(new Set(interactive)).toEqual(new Set(['report-back', 'report-open', `report-value-see-${valueId}`]));\n",
  ],
  [
    "e2e/web/STORY-057-report-screen.spec.ts",
    "return all[all.length - 1] === f || f.contains(all[all.length - 1]!); }), 'the footer is the last element').toBe(true);\n  });\n",
    "return all[all.length - 1] === f || f.contains(all[all.length - 1]!); }), 'the footer is the last element').toBe(true);\n    await see.click();\n    await expect(page.getByTestId('report-page-title')).toHaveText('Page 2 of 3');\n    expect(new URL(page.url()).pathname + new URL(page.url()).search).toBe(`/reports/${reportId('a6')}/page/2?row=${valueId}`);\n    await expect(page.getByTestId('report-page-report')).toHaveText(`Lab report, 14 Jun 2026. For ${fam.owner.name}`);\n    await expect.poll(() => signed, { message: 'one opening, of this report' }).toEqual([{ document_id: reportId('a6') }]);\n    await page.getByTestId('report-page-back').click();\n    await expect(page.getByTestId('report-title')).toBeVisible();\n    await expect.poll(() => page.evaluate(() => document.activeElement?.getAttribute('data-testid') ?? '')).toBe(`report-value-see-${valueId}`);\n    expect(new URL(page.url()).pathname).toBe(`/reports/${reportId('a6')}`);\n  });\n",
  ],
];

const texts = new Map();
let bad = false;
for (const [file, from, to] of edits) {
  const src = texts.get(file) ?? readFileSync(resolve(root, file), 'utf8');
  const n = src.split(from).length - 1;
  if (n !== 1) { process.stderr.write(`${file}: expected the old text once, found ${n}: ${from.split('\n')[0]}\n`); bad = true; continue; }
  texts.set(file, src.replace(from, () => to));
}
if (bad) { process.stderr.write('Nothing was changed.\n'); process.exit(1); }
if (check) { process.stdout.write(`ok: ${edits.length} old texts, each found exactly once, in ${texts.size} files\n`); process.exit(0); }
for (const [file, src] of texts) { writeFileSync(resolve(root, file), src); process.stdout.write(`amended ${file}\n`); }
