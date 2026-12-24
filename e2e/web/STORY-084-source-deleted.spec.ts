// STORY-084 AC1, AC3, AC5 in the browser (S5-B7, web) and the web half of AC2: a value whose report was deleted stays on the chart, with a badge and the words "source deleted", never a broken link.
// Plan: docs/testing/s5/S5-B7.md (TC-7). Ids and words: docs/design/contracts/S5-B7.md (trend-detail-deleted-<id>, trend-deleted-note-<id>, trend-see-<id>, the key row). The component tests of the same names are
// apps/*/test/STORY-084.source-deleted-trend.test.tsx. The seed (`otherTrendData`, person "Xavier Xtra"): HGB with five confirmed values, the third one's document purged (document_id null, source_deleted).
// Synthetic people only. Needs local Supabase and the stand-in. AC4 (Doctor Mode, visit summary) is slice 6 and 7.
import { expect, test } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { signInAs } from './support/family.ts';
import { openSheet, pickPerson } from './support/person.ts';
import { NAMES, T, chart, closeDetails, dmy, expectTabState, idOfKey, openDetails, openTest, openTrends, otherPoints, pointIds, point, seedTrendsWorld, sentenceOf, shapeOf, textOf, type World } from './support/trends.ts';
import { NS, otherTrendData } from '../support/seed-trends-data.ts';

let w: World;
const DELETED_KEY = 'h3';
test.beforeEach(async () => { requireEnv(); w = await seedTrendsWorld(db()); });

/** The report a value was read from. */
const reportOf = async (valueId: string): Promise<string> => (await db().rows(`select document_id from public.lab_values where id = '${valueId}'`))[0]![0]!;
/** "See on report" (S5-B10, STORY-015 AC3, STORY-084 AC2): the button opens that report's page over the chart, asks for that report's file and no other, and Back gives the chart and the focus back.
 *  The seeded values have no stored box, so the page says the row is not marked: it says so only on the page of the value that was asked for. The picture and the frame are in STORY-015-report-values.spec.ts. */
async function expectOpensReport(page: import('@playwright/test').Page, button: string, want: { valueId: string; page: number; pages: number; date: string; person: string }): Promise<void> {
  const documentId = await reportOf(want.valueId);
  const url = page.url();
  const asked = page.waitForRequest((r) => r.url().includes('/functions/v1/sign-download') && r.method() === 'POST');
  await T(page, button).click();
  const over = T(page, 'see-on-report');
  await expect(over.getByTestId('report-page-title')).toHaveText(`Page ${want.page} of ${want.pages}`);
  await expect(over.getByTestId('report-page-report')).toHaveText(`Lab report, ${want.date}. For ${want.person}`);
  await expect(over.getByTestId('report-page-nobox')).toBeVisible();
  expect((await asked).postDataJSON(), 'the file asked for is the one this value came from').toEqual({ document_id: documentId });
  await over.getByTestId('report-page-back').click();
  await expect(over).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => document.activeElement?.getAttribute('data-testid') ?? ''), { message: 'focus returns to the button pressed' }).toBe(button);
  expect(page.url(), 'the page over a chart has no address of its own').toBe(url);
}

/** Signs in as the owner, shows Xavier Xtra's person and opens the haemoglobin trend. */
async function openHgb(page: import('@playwright/test').Page): Promise<void> {
  await signInAs(page, 'owner');
  await openTrends(page); await expectTabState(page, 'content');
  await openSheet(page); await pickPerson(page, w.other, NAMES.other);
  await expectTabState(page, 'content');
  await openTest(page, 'HGB');
}
const HGB = () => otherPoints('HGB');
const deletedId = () => idOfKey(otherTrendData(), NS.other, DELETED_KEY);

test('STORY-084 AC1 five confirmed values, one with a deleted source: all five are plotted, and the deleted one carries the badge (web)', async ({ page }) => {
  await openHgb(page);
  expect(HGB()).toHaveLength(5);
  expect(await pointIds(page)).toEqual(HGB().map((p) => p.id));
  for (const p of HGB()) {
    const shape = await shapeOf(page, p.id);
    if (p.id === deletedId()) expect(shape, 'the deleted-source point').toContain('badge');
    else expect(shape, `the point of ${p.date}`).not.toContain('badge');
    expect(shape).toContain('solid'); // confirmed values: solid; deleting a source does not make a value unverified
  }
  // the key row explains the badge in words
  await expect(T(page, 'trend-key-1')).toContainText('Broken link: Source deleted');
});

test('STORY-084 AC1 AC2 the details of the deleted-source point say "Source deleted" and give no way to open the report; the others do (web)', async ({ page }) => {
  await openHgb(page);
  const id = deletedId();
  await openDetails(page, id);
  await expect(T(page, `trend-detail-deleted-${id}`)).toHaveText(/Source deleted/);
  await expect(T(page, `trend-deleted-note-${id}`)).toHaveText('Source deleted. The report is gone; this value stays.');
  await expect(T(page, `trend-see-${id}`), 'no "See on report" for a deleted source').toHaveCount(0);
  await expect(T(page, 'trend-details').getByRole('link', { name: /open page|see on report/i })).toHaveCount(0);
  await expect(T(page, 'trend-details').getByRole('button', { name: /open page|see on report/i })).toHaveCount(0);
  await expect(T(page, `trend-detail-unverified-${id}`)).toHaveCount(0);
  // the value itself is still there: its date, value and range status
  await expect(T(page, `trend-detail-value-${id}`)).toContainText('12.9');
  await expect(T(page, `trend-detail-status-${id}-word`)).toHaveText('Low');
  await closeDetails(page);
  const live = HGB().find((p) => p.id !== id)!;
  await openDetails(page, live.id);
  await expect(T(page, `trend-see-${live.id}`)).toHaveText('See on report');
  await expect(T(page, 'trend-details').getByRole('button')).toHaveText(['Close', 'See on report', 'Correct']);
  await expectOpensReport(page, `trend-see-${live.id}`, { valueId: live.id, page: 1, pages: 1, date: dmy(live.date), person: NAMES.other });
  await expect(T(page, `trend-detail-deleted-${live.id}`)).toHaveCount(0);
  await expect(T(page, `trend-deleted-note-${live.id}`)).toHaveCount(0);
});

test('STORY-084 AC3 the accessible name of the deleted-source point contains "source deleted", and so does its row in the list view, which has no link to the report while the other rows do (web)', async ({ page }) => {
  await openHgb(page);
  const id = deletedId();
  const name = (await point(page, id).evaluate((e) => e.getAttribute('aria-label') ?? '')).replace(/\s+/g, ' ');
  const m = sentenceOf(name);
  expect(m[7], 'the sentence ends with source deleted').toBe(', source deleted');
  for (const p of HGB().filter((x) => x.id !== id)) expect(await point(page, p.id).getAttribute('aria-label'), p.date).not.toMatch(/source deleted/i);
  await T(page, 'trend-list-toggle-1').click();
  await expect(T(page, 'trend-table-1')).toBeVisible();
  expect(await textOf(T(page, `trend-row-${id}`))).toContain('Source deleted');
  await expect(T(page, `trend-row-see-${id}`)).toHaveCount(0);
  const others = HGB().filter((x) => x.id !== id);
  for (const p of others) await expect(T(page, `trend-row-see-${p.id}`), p.date).toHaveAccessibleName(new RegExp(`^See on report: .+, ${dmy(p.date)}$`));
  await expect(T(page, 'trend-table-1').locator('button:not([data-testid^="trend-row-change-"])'), 'one button for each row whose report is still there, and no other').toHaveCount(others.length);
  await expect(T(page, 'trend-table-1').locator('th').last()).toHaveText('Source');
  await expectOpensReport(page, `trend-row-see-${others[0]!.id}`, { valueId: others[0]!.id, page: 1, pages: 1, date: dmy(others[0]!.date), person: NAMES.other });
});

test('STORY-084 AC5 a value that is both unverified and source deleted is drawn hollow, with the badge, and is labelled "Source deleted" as well as "Unverified" (web)', async ({ page }) => {
  await db().exec(`update public.lab_values set verification_status = 'auto_accepted', verified_by = null, verified_at = null where id = '${deletedId()}'`);
  await openHgb(page);
  const id = deletedId();
  const shape = await shapeOf(page, id);
  expect(shape, 'drawn as unverified: hollow').toContain('hollow');
  expect(shape, 'with the badge').toContain('badge');
  const name = (await point(page, id).evaluate((e) => e.getAttribute('aria-label') ?? '')).replace(/\s+/g, ' ');
  expect(name).toMatch(/, unverified, source deleted$/);
  await openDetails(page, id);
  await expect(T(page, `trend-detail-deleted-${id}`)).toHaveText(/Source deleted/);
  await expect(T(page, `trend-detail-unverified-${id}`)).toHaveText(/Unverified/);
  await expect(T(page, `trend-see-${id}`)).toHaveCount(0);
  await closeDetails(page);
});

test('STORY-084 AC1 a trend whose values all have a deleted source still draws, with a badge on every point (web)', async ({ page }) => {
  await db().exec(`update public.lab_values set source_deleted = true, document_id = null where profile_id = '${w.other}' and marker_code = 'HGB'`);
  await openHgb(page);
  await expect(chart(page)).toBeVisible();
  expect(await pointIds(page)).toHaveLength(5);
  for (const p of HGB()) expect(await shapeOf(page, p.id)).toContain('badge');
  await expect(T(page, 'trend-empty')).toHaveCount(0);
  await openDetails(page, HGB()[0]!.id);
  await expect(T(page, `trend-deleted-note-${HGB()[0]!.id}`)).toBeVisible();
});
