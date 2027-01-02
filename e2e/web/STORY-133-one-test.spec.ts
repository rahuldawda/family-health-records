// STORY-133 AC15, AC17 (web): the page of one test in Standard, as it opens, and the paper beside the values. The specs of STORY-026 and STORY-084 go on to the chart of several tests (support/new-look.ts, toPoints), so what the
// first page says of every result is read here: each result once, newest first, with its own report's status, "Unverified", "Source deleted", and the way to the right report. Synthetic people only.
import { expect, test, type Page } from '@playwright/test';
import { db, expectNoAxeViolations, requireEnv } from './support/app.ts';
import { expectNoHorizontalOverflow, signInAs } from './support/family.ts';
import { openSheet, pickPerson } from './support/person.ts';
import { docOf, idOf, seedReviewWorld } from './support/review.ts';
import { NAMES, T, dmy, expectTabState, mainPoints, openTrends, otherPoints, seedTrendsWorld } from './support/trends.ts';
import { TREND_MARKS } from '../support/seed-trends-data.ts';

test.beforeEach(() => { requireEnv(); });
test.setTimeout(120_000);
const WORD = { high: 'High', low: 'Low', in_range: 'In range', no_range: 'No range on report' } as const;
const SIZES = [{ name: 'a laptop', width: 1280, height: 800 }, { name: 'a phone', width: 360, height: 740 }] as const;

for (const size of SIZES) {
  test(`STORY-133 AC17 STORY-026 AC-4 AC-8 STORY-084 AC1 AC2 the page of one test on ${size.name}: every result once, newest first, both of one day, with its own status and marks; a deleted report has no way to it (web)`, async ({ page }) => {
    const w = await seedTrendsWorld(db());
    await page.setViewportSize({ width: size.width, height: size.height });
    await signInAs(page, 'owner');
    for (const code of ['LDL_C', 'HDL_C', 'CHOL_TOTAL']) {
      await openTrends(page); await expectTabState(page, 'content');
      await T(page, `trends-row-${code}`).click();
      const want = mainPoints(code);
      const items = T(page, 'trend-results').locator('li');
      await expect(items).toHaveCount(want.length);
      await expect(T(page, 'trend-person'), 'whose results these are').toHaveText(w.mainName);
      const days = await items.evaluateAll((els) => els.map((e) => /\d{1,2} [A-Z][a-z]{2} \d{4}/.exec(e.textContent ?? '')?.[0]));
      expect(days, `${code}: newest first`).toEqual([...want].reverse().map((p) => dmy(p.date)));
      for (const p of want) {
        const item = T(page, `trend-result-${p.id}`);
        await expect(item, `${code} ${p.date}`).toContainText(WORD[p.status]);
        for (const [is, words] of [[p.unverified, 'Unverified'], [p.deleted, 'Source deleted']] as const) { if (is) await expect(item).toContainText(words); else await expect(item, `${code} ${p.date}`).not.toContainText(words); }
        if (p.deleted) await expect(item.locator('a, button'), 'nothing to open').toHaveCount(0);
        else await expect(item.locator('a, button')).toHaveAccessibleName(new RegExp(`^See on report: .+, ${dmy(p.date)}$`));
      }
      await expectNoAxeViolations(page, `${code} on ${size.name}`); await expectNoHorizontalOverflow(page, `${code} on ${size.name}`);
      await T(page, 'trend-back').click(); // "Trends" in the navigation stays on the page of a test
    }
    // the two results of one day, each with its number
    await openTrends(page); await expectTabState(page, 'content'); await T(page, 'trends-row-LDL_C').click();
    for (const p of mainPoints('LDL_C').filter((x) => x.date === TREND_MARKS.sameDay)) await expect(T(page, `trend-result-${p.id}`)).toContainText(p.text);
  });
}

test('STORY-133 AC17 STORY-026 AC-8 another person is chosen: the page of the same test has their results and name, and none of the person before (web)', async ({ page }) => {
  const w = await seedTrendsWorld(db());
  await signInAs(page, 'owner');
  await openTrends(page); await expectTabState(page, 'content');
  await openSheet(page); await pickPerson(page, w.other, NAMES.other); await expectTabState(page, 'content');
  await T(page, 'trends-row-LDL_C').click();
  await expect(T(page, 'trend-person')).toHaveText(NAMES.other);
  await expect(T(page, 'trend-results').locator('li')).toHaveCount(otherPoints('LDL_C').length);
  for (const p of otherPoints('LDL_C')) await expect(T(page, `trend-result-${p.id}`)).toBeVisible();
  for (const p of mainPoints('LDL_C')) await expect(T(page, `trend-result-${p.id}`)).toHaveCount(0);
});

/** Every link the page asks for to the file of a report. */
const signsOf = (page: Page): unknown[] => {
  const asked: unknown[] = [];
  page.on('request', (r) => { if (r.url().includes('/functions/v1/sign-download') && r.method() === 'POST') asked.push(r.postDataJSON()); });
  return asked;
};
/** What Activity has of this report being opened: one entry for each link that was given out. */
const openings = async (doc: string): Promise<number> => Number((await db().rows(`select count(*) from public.activity_log where action = 'view' and document_id = '${doc}'`))[0]![0]);

test('STORY-133 AC15 STORY-057 the paper beside the values on a laptop: what Activity will say stands at the paper from the start; that a copy is saved is said only after "Download" (web)', async ({ page }) => {
  const w = await seedReviewWorld(db()); const doc = docOf(w, 'A');
  await page.setViewportSize({ width: 1280, height: 800 });
  await signInAs(page, 'owner');
  let release = () => {}; const held = new Promise<void>((r) => { release = r; });
  await page.route('**/functions/v1/sign-download', async (route) => { if (route.request().method() === 'POST') await held; await route.continue(); });
  await page.goto(`/reports/${doc}`);
  const note = T(page, 'report-open-note'); const copy = T(page, 'report-open-copy');
  await expect(T(page, `report-value-${idOf(w, 'LDL')}`)).toBeVisible();
  await expect(note, 'before the file is there').toBeVisible();
  await expect(note).toHaveText('Your family sees in Activity that you opened it.');
  await expect(copy, 'showing the file saves no copy').toBeHidden();
  release();
  await expect(T(page, 'report-paper-open')).toBeVisible({ timeout: 30_000 });
  await expect(note).toBeVisible(); await expect(copy).toBeHidden();
  const [paper, line] = [(await T(page, 'report-paper').boundingBox())!, (await note.boundingBox())!];
  expect(line.x, '"it" is the file: the line stands in the column of the paper').toBeGreaterThanOrEqual(paper.x - 1);
  expect(line.x + line.width).toBeLessThanOrEqual(paper.x + paper.width + 1);
  const saved = page.waitForEvent('download');
  await T(page, 'report-open').click(); await saved;
  await expect(T(page, 'report-open-started')).toBeVisible();
  await expect(copy).toBeVisible();
  await expect(copy).toHaveText('This saves a copy on this device. If others use it, delete the copy afterwards.');
});

test('STORY-133 AC15 STORY-070 AC2 on a laptop one visit to a report is one entry in Activity: turning pages, other values and the large page add none; a second visit is a second one (web)', async ({ page }) => {
  const w = await seedReviewWorld(db()); const doc = docOf(w, 'A');
  await page.setViewportSize({ width: 1280, height: 800 });
  await signInAs(page, 'owner');
  await db().exec('delete from public.activity_log;');
  const asked = signsOf(page);
  await T(page, 'nav-reports').click(); await expect(T(page, 'reports-list')).toBeVisible();
  expect(asked, 'the list of reports opens no file').toEqual([]);
  await T(page, `reports-row-${doc}`).click();
  const paper = T(page, 'report-paper').locator('img'); const turned = T(page, 'report-paper-page');
  await expect(paper).toBeVisible({ timeout: 30_000 });
  await T(page, `report-value-${idOf(w, 'LDL')}`).click(); await expect(turned).toHaveText('1 of 2');
  await T(page, 'report-paper-next').click(); await expect(turned).toHaveText('2 of 2'); await expect(paper).toBeVisible();
  await T(page, 'report-paper-prev').click(); await expect(turned).toHaveText('1 of 2'); await expect(paper).toBeVisible();
  await T(page, `report-value-${idOf(w, 'GLU')}`).click(); await expect(turned).toHaveText('2 of 2'); await expect(T(page, 'page-highlight')).toBeVisible();
  await T(page, 'report-paper-open').click(); await expect(T(page, 'report-page-region').locator('img')).toBeVisible();
  await T(page, 'report-page-back').click(); await expect(paper).toBeVisible();
  await page.waitForLoadState('networkidle');
  expect(asked, 'one link, of this report').toEqual([{ document_id: doc }]);
  expect(await openings(doc), 'one entry').toBe(1);
  await T(page, 'report-back').click(); await expect(T(page, 'reports-list')).toBeVisible();
  await T(page, `reports-row-${doc}`).click(); await expect(paper).toBeVisible({ timeout: 30_000 });
  await page.waitForLoadState('networkidle');
  expect([asked.length, await openings(doc)], 'a second visit').toEqual([2, 2]);
});

test('STORY-133 AC15 STORY-057 the limit of files is reached: the place of the paper says so, the values stay, and Activity has no entry (web)', async ({ page }) => {
  const w = await seedReviewWorld(db()); const doc = docOf(w, 'A');
  await page.setViewportSize({ width: 1280, height: 800 });
  await signInAs(page, 'owner');
  await db().exec('delete from public.activity_log;');
  await page.route('**/functions/v1/sign-download', (route) => (route.request().method() === 'POST' ? route.fulfill({ status: 429, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"error":"rate_limited"}' }) : route.fallback()));
  await page.goto(`/reports/${doc}`);
  await expect(T(page, 'report-paper-state')).toContainText('You have opened many files in the last hour. Try again later.');
  await expect(T(page, `report-value-${idOf(w, 'LDL')}`)).toBeVisible();
  expect(await openings(doc)).toBe(0);
});

test('STORY-133 AC2 STORY-028 forced colours: on Home in Standard High and Low keep their word and their shape, on a laptop and on a phone (Chromium only) (web)', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'forced-colors emulation is Chromium only');
  await seedTrendsWorld(db());
  await page.emulateMedia({ forcedColors: 'active' });
  for (const size of SIZES) {
    await page.setViewportSize({ width: size.width, height: size.height });
    if (size === SIZES[0]) await signInAs(page, 'owner'); else await page.reload();
    const rows = T(page, 'summary-out').locator('[data-testid^="summary-card-"]');
    await expect(rows.first()).toBeVisible();
    for (const row of await rows.all()) { await expect(row).toContainText(/High|Low/); await expect(row.locator('svg').first()).toBeVisible(); }
  }
});
