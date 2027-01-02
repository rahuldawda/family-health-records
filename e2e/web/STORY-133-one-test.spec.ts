// STORY-133 AC15, AC17 (web): the page of one test in Standard, as it opens, and the paper beside the values. The specs of STORY-026 and STORY-084 go on to the chart of several tests (support/new-look.ts, toPoints), so what the
// first page says of every result is read here: each result once, newest first, with its own report's status, "Unverified", "Source deleted", and the way to the right report. Synthetic people only.
import { expect, test } from '@playwright/test';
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

test('STORY-133 AC15 STORY-057 the paper beside the values: one opening, of this report only; the person is told without opening a menu; at the limit the words say so and the values stay (web)', async ({ page }) => {
  const w = await seedReviewWorld(db()); const doc = docOf(w, 'A');
  await page.setViewportSize({ width: 1280, height: 800 });
  await signInAs(page, 'owner');
  const asked: unknown[] = [];
  page.on('request', (r) => { if (r.url().includes('/functions/v1/sign-download') && r.method() === 'POST') asked.push(r.postDataJSON()); });
  await page.goto('/reports'); await expect(T(page, 'reports-list')).toBeVisible();
  expect(asked, 'the list of reports opens no file').toEqual([]);
  await page.goto(`/reports/${doc}`);
  await expect(T(page, 'report-paper-open')).toBeVisible({ timeout: 30_000 });
  expect(asked).toEqual([{ document_id: doc }]);
  await expect(T(page, 'report-open-note')).toBeVisible();
  await expect(T(page, 'report-open-note')).toHaveText('Your family sees in Activity that you opened it.');
  await expect(T(page, 'report-open-copy'), 'what a download leaves behind is said at the button').toBeVisible();
  await page.route('**/functions/v1/sign-download', (route) => route.fulfill({ status: 429, contentType: 'application/json', body: '{"error":"rate_limited"}' }));
  await page.reload();
  await expect(T(page, 'report-paper-state')).toContainText('You have opened many files in the last hour. Try again later.');
  await expect(T(page, `report-value-${idOf(w, 'LDL')}`)).toBeVisible();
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
