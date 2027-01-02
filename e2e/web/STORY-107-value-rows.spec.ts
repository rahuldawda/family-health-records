// STORY-107 AC7, AC8, AC10 (web): TR-1 rows, VR-2 "Read as", the TR-2 latest value, and where no line may be drawn. Synthetic people only.
// New test ids (contract for the builder): trends-row-status-<code>, trends-row-range-<code>, review-read-status, trend-latest. STORY-130: no range line in the Trends list and on the check screen.
import { expect, test, type Page } from '@playwright/test';
import { db, expectNoAxeViolations, requireEnv } from './support/app.ts';
import { signInAs } from './support/family.ts';
import { SETS, colourVar, expectNothingCut, largeText, useSet } from './support/layout-c.ts';
import { chooseLookSql } from './support/look.ts';
import { openValue, idOf, seedReviewWorld } from './support/review.ts';
import { expectTabState, mainPoints, openTest, openTrends, seedTrendsWorld } from './support/trends.ts';

test.beforeEach(async () => { requireEnv(); });
const WORD = { high: 'High', low: 'Low', in_range: 'In range', no_range: 'No range on report' } as const;

async function trends(page: Page, look: 'standard' | 'calm' = 'standard') {
  const w = await seedTrendsWorld(db());
  await db().exec(chooseLookSql(w.mainUserId, look));
  await signInAs(page, 'owner');
  await openTrends(page);
  await expectTabState(page, 'content');
  if (look === 'calm') await page.getByTestId('trends-more').click();
  await expect(page.getByTestId('trends-list')).toBeVisible();
  return page.locator('[data-testid^="trends-row-latest-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')!.slice('trends-row-latest-'.length)));
}

test('STORY-107 AC7 TR-1 Calm: every test row says its status and shows its range words, and no row has a range line (web)', async ({ page }) => {
  const codes = await trends(page, 'calm'); // Standard has a grid of tests with a small chart each (STORY-133)
  expect(codes.length).toBeGreaterThan(1);
  for (const code of codes) {
    const latest = mainPoints(code).at(-1)!;
    await expect(page.getByTestId(`trends-row-status-${code}`)).toContainText(latest.unverified ? 'Unverified' : WORD[latest.status]);
    await expect(page.getByTestId(`trends-row-range-${code}`)).toContainText(latest.status === 'no_range' ? 'No range on report' : /\d/);
  }
  await expect(page.locator('[data-testid*="rangeline"]')).toHaveCount(0);
});

for (const width of [1280, 390] as const) {
  test(`STORY-107 AC7 TR-1 Standard at ${width}: no range in numbers on a row; it is spoken, its limits are lines, and it stands on the page of the test (web)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const codes = await trends(page);
    expect(codes.length).toBeGreaterThan(1);
    const band = await colourVar(page, '--color-band');
    for (const code of codes) {
      const latest = mainPoints(code).at(-1)!;
      const row = page.getByTestId(`trends-row-${code}`);
      await expect(row).toContainText(WORD[latest.status]);
      if (latest.unverified) await expect(row).toContainText('Unverified');
      await expect(page.getByTestId(`trends-row-range-${code}`)).toHaveCount(0);
      await expect(row).not.toContainText(/report range/i);
      if (latest.status === 'no_range') { await expect(row).toHaveAccessibleName(/No range on report/); continue; }
      await expect(row).toHaveAccessibleName(/Report range .*\d/);
      const limits = await row.locator('.look-chart__limit').evaluateAll((els) => els.map((e) => getComputedStyle(e).stroke));
      expect(limits.length, code).toBeGreaterThan(0);
      expect([...new Set(limits)], code).toEqual([band]);
    }
    await expect(page.getByTestId('trends-row-LDL_C')).toHaveAccessibleName(/Report range under 100 mg\/dL/);
    await page.getByTestId('trends-row-LDL_C').click(); // the page of the test itself: openTest goes on to the chart of several
    await expect(page.getByTestId('trend-latest-status')).toContainText('under 100');
    const of = (date: string) => page.getByTestId(`trend-result-${mainPoints('LDL_C').find((p) => p.date === date)!.id}`);
    await expect(of('2022-06-15')).toContainText('under 130');
    await expect(of('2023-06-15')).toBeVisible();
    await expect(of('2023-06-15')).not.toContainText('under');
  });
}

test('STORY-107 AC8 TR-2: the latest value is set in the hero size, above the chart, which sits in a group; no line there (web)', async ({ page }) => {
  await trends(page);
  await openTest(page, 'LDL_C');
  const latest = page.getByTestId('trend-latest');
  await expect(latest).toContainText(mainPoints('LDL_C').at(-1)!.text);
  expect(await latest.evaluate((e) => Math.max(...[e, ...e.querySelectorAll('*')].map((x) => parseFloat(getComputedStyle(x).fontSize))))).toBe(56);
  expect((await latest.boundingBox())!.y).toBeLessThan((await page.getByTestId('trend-chart-1').boundingBox())!.y);
  expect(await page.getByTestId('trend-chart-1').evaluate((e) => { for (let x: Element | null = e; x && x.tagName !== 'MAIN'; x = x.parentElement) if (parseFloat(getComputedStyle(x).borderTopLeftRadius) >= 10) return true; return false; })).toBe(true);
  await expect(page.locator('[data-testid*="rangeline"]')).toHaveCount(0);
});

test('STORY-107 AC7 print and the emergency card draw no range line (web)', async ({ page }) => {
  await seedTrendsWorld(db());
  await signInAs(page, 'owner');
  await expect(page.locator('[data-testid*="rangeline"]').first()).toBeVisible();
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('[data-testid*="rangeline"]:visible')).toHaveCount(0);
  await page.emulateMedia({ media: 'screen' });
  await page.goto('/emergency');
  await expect(page.locator('h1').first()).toBeVisible();
  await expect(page.locator('[data-testid$="-loading"]')).toHaveCount(0);
  await expect(page.locator('[data-testid*="rangeline"]')).toHaveCount(0);
});

// VR-2 as ruled on 23 Dec 2026 (tokens 6.0b): one column up to 1279, two from 1280 (Standard); Calm one column everywhere; from 768 Yes and No in one row in Standard; in Calm "No" stands under "Yes" at every width.
for (const look of ['standard', 'calm'] as const) for (const width of [360, 768, 1279, 1280] as const) {
  test(`STORY-107 AC8 VR-2 ${look} at ${width}: the pill and no line in "Read as", the "No" border, and the columns (web)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const w = await seedReviewWorld(db(), { roles: ['member'], calm: look === 'calm' });
    await signInAs(page, 'owner');
    await openValue(page, idOf(w, 'LDL'));
    await expect(page.getByTestId('review-read-status')).toContainText('Unverified');
    await expect(page.locator('[data-testid*="rangeline"]')).toHaveCount(0);
    await expect(page.getByTestId('review-read-range')).toBeVisible();
    const box = async (id: string) => (await page.getByTestId(id).boundingBox())!;
    const [picture, read, yes, no] = [await box('review-crop'), await box('review-read'), await box('review-yes'), await box('review-no')];
    if (look === 'standard' && width >= 1280) expect(read.x, 'picture left, values right').toBeGreaterThanOrEqual(picture.x + picture.width);
    else expect(read.y, 'one column, picture first').toBeGreaterThanOrEqual(picture.y + picture.height);
    if (look === 'standard' && width >= 768 && width < 1280) expect(picture.height).toBeGreaterThanOrEqual(220);
    if (look === 'calm') {
      expect(no.y, 'No under Yes').toBeGreaterThanOrEqual(yes.y + yes.height);
      expect(Math.abs(yes.x - no.x), 'one column of answers').toBeLessThan(2);
    } else if (width >= 768) expect(Math.abs(yes.y - no.y), 'one row').toBeLessThan(2);
    expect([Math.round(yes.width), Math.round(yes.height)]).toEqual([Math.round(no.width), Math.round(no.height)]);
    await expect(page.getByTestId('review-no')).not.toHaveAttribute('aria-disabled', 'true'); // the answers come on 700 ms after the value and its picture stand still (design 157)
    expect(await page.getByTestId('review-no').evaluate((e) => getComputedStyle(e).borderTopWidth)).toBe(look === 'standard' && width >= 768 ? '1px' : '2px');
  });
}

for (const look of ['standard', 'calm'] as const) {
  test(`STORY-107 AC10 ${look}: the value rows at 200% text on 360 cut nothing off and pass axe in each set (web)`, async ({ page }) => {
    test.setTimeout(240_000);
    await trends(page, look);
    for (const s of SETS) {
      await useSet(page, s);
      await openTrends(page);
      await expectTabState(page, 'content');
      if (look === 'calm') await page.getByTestId('trends-more').click();
      await expect(page.getByTestId('trends-list')).toBeVisible();
      await largeText(page);
      await expectNothingCut(page, `${look} ${s.palette} ${s.mode}`);
      await expectNoAxeViolations(page, `${look} ${s.palette} ${s.mode}`);
    }
  });
}
