// STORY-015 AC3 and AC7 (S5-B10, design review of 6f18a105, 23 Dec 2026): the framed row is seen on a phone, buttons stay in their pairs, the page view is as wide as the contract says,
// the values table keeps its words whole, and a report's pages have their own entries. Developer spec. Synthetic people only.
// With SHOTS=<folder> it also saves what the person first sees (the window, not the whole page).
import { seeButton } from './support/new-look.ts';
import { expect, test, type Page } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { signInAs } from './support/family.ts';
import { T, docOf, idOf, seedReviewWorld } from './support/review.ts';
import { expectTabState, openDetails, openTest, openTrends } from './support/trends.ts';
import { pageAnswered } from './support/viewport.ts';

const bigText = (page: Page) => page.evaluate(() => { document.documentElement.style.fontSize = '200%'; }).then(() => pageAnswered(page));
const shot = async (page: Page, name: string): Promise<void> => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/first-${name}.png` }); };
/** Whether the framed row is wholly inside the window and above a tab bar at the bottom. `over` is true for the page over a chart, which covers the bar. */
const rowSeen = (page: Page, over: boolean): Promise<boolean> => page.evaluate((covered) => {
  const mark = document.querySelector('[data-testid="page-highlight"]')?.getBoundingClientRect();
  if (!mark || mark.height <= 0) return false;
  const bar = covered ? null : document.querySelector('.appnav, .calm-tabs')?.getBoundingClientRect();
  const bottom = bar && bar.height > 0 && bar.top > innerHeight / 2 ? bar.top : innerHeight;
  return mark.top >= 0 && mark.bottom <= bottom && mark.left >= 0 && mark.right <= innerWidth + 1;
}, over);
const top = (page: Page, id: string) => T(page, id).evaluate((e) => Math.round(e.getBoundingClientRect().top));

for (const [width, height] of [[360, 640], [320, 568]] as const) for (const calm of [false, true]) {
  const look = calm ? 'calm' : 'standard';
  for (const percent of [100, 200]) {
    test(`STORY-015 AC3 ${look} ${width}x${height} ${percent}%: the framed row is in view when the page opens, and Back is still there`, async ({ page }) => {
      requireEnv();
      const w = await seedReviewWorld(db(), { calm });
      await page.setViewportSize({ width, height });
      await signInAs(page, 'owner');
      await page.goto(`/reports/${docOf(w, 'A')}`);
      await expect(T(page, 'report-values')).toBeVisible();
      if (percent === 200) await bigText(page);
      await (await seeButton(page, idOf(w, 'GLU'))).click();
      await expect(T(page, 'page-highlight')).toBeVisible();
      await expect.poll(() => rowSeen(page, false), { message: 'the framed row is in view' }).toBe(true);
      await shot(page, `${look}-${width}x${height}-${percent}`);
      await T(page, 'report-page-back').click();
      await expect(T(page, `report-value-see-${idOf(w, 'GLU')}`)).toBeFocused();
    });

    test(`STORY-015 AC3 ${look} ${width}x${height} ${percent}%: the framed row is in view over a chart`, async ({ page }) => {
      requireEnv();
      const w = await seedReviewWorld(db(), { calm });
      const id = idOf(w, 'CHOL');
      await page.setViewportSize({ width, height });
      await signInAs(page, 'owner');
      await page.goto('/');
      await openTrends(page);
      await expectTabState(page, 'content');
      await openTest(page, 'CHOL_TOTAL');
      await openDetails(page, id);
      if (percent === 200) await bigText(page);
      await T(page, `trend-see-${id}`).click();
      await expect(T(page, 'page-highlight')).toBeVisible();
      await expect.poll(() => rowSeen(page, true), { message: 'the framed row is in view' }).toBe(true);
      await shot(page, `${look}-${width}x${height}-${percent}-over-chart`);
    });
  }
}

for (const width of [360, 768, 1280]) {
  test(`STORY-015 AC7 ${width}: Bigger with Smaller, Previous with Next, each on one line, and the page as wide as it may be`, async ({ page }) => {
    requireEnv();
    const w = await seedReviewWorld(db());
    await page.setViewportSize({ width, height: 800 });
    await signInAs(page, 'owner');
    await page.goto(`/reports/${docOf(w, 'A')}/page/1`);
    await expect(T(page, 'report-page-region').locator('img')).toBeVisible();
    expect(await top(page, 'report-page-bigger')).toBe(await top(page, 'report-page-smaller'));
    expect(await top(page, 'report-page-prev')).toBe(await top(page, 'report-page-next'));
    for (const id of ['report-page-prev', 'report-page-next']) expect(await T(page, id).evaluate((e) => e.getBoundingClientRect().height), `${id} on one line`).toBeLessThan(62);
    if (width > 360) {
      const room = await page.evaluate(() => document.documentElement.clientWidth - 144);
      const want = width === 768 ? Math.min(704, room) : Math.min(960, room);
      expect(await T(page, 'report-page').evaluate((e) => Math.round(e.getBoundingClientRect().width))).toBeGreaterThanOrEqual(want - 1);
    }
  });
}

for (const width of [768, 800, 900]) {
  for (const offline of [false, true]) {
    test(`STORY-015 AC3 ${width}${offline ? ' offline' : ''}: the values make no sideways scroll and "Unverified" is one line`, async ({ page, context }) => {
      requireEnv();
      const w = await seedReviewWorld(db());
      await page.setViewportSize({ width, height: 800 });
      await signInAs(page, 'owner');
      await page.goto(`/reports/${docOf(w, 'A')}`);
      await expect(T(page, 'report-values')).toBeVisible();
      if (offline) { await context.setOffline(true); await expect(T(page, 'report-open-offline')).toHaveText('Needs a connection'); }
      await expect(T(page, 'report-values')).toHaveAttribute('role', 'listbox'); // one list to choose from, in the order of the paper (STORY-133)
      const tall = await page.locator('[data-testid="report-values"] .look-note').evaluateAll((els) => els.filter((e) => e.getBoundingClientRect().height > 44).length);
      expect(tall).toBe(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    });
  }
}

test('STORY-015 AC3 360: a change of size moves no button', async ({ page }) => {
  requireEnv();
  const w = await seedReviewWorld(db());
  await page.setViewportSize({ width: 360, height: 800 });
  await signInAs(page, 'owner');
  await page.goto(`/reports/${docOf(w, 'A')}/page/1`);
  await expect(T(page, 'report-page-region').locator('img')).toBeVisible();
  const places = () => page.evaluate(() => ['report-page-bigger', 'report-page-smaller', 'report-page-prev', 'report-page-next'].map((id) => { const r = document.querySelector(`[data-testid="${id}"]`)!.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y + scrollY)]; }));
  const before = await places();
  await T(page, 'report-page-bigger').click();
  await expect(T(page, 'report-page-size')).toHaveText('Size: 150%');
  expect(await places()).toEqual(before);
});

for (const width of [1280]) {
  test(`STORY-015 AC3 ${width}: the table says the range without repeating its heading, and each chip is one line`, async ({ page }) => {
    requireEnv();
    const w = await seedReviewWorld(db());
    await page.setViewportSize({ width, height: 800 });
    await signInAs(page, 'owner');
    await page.goto(`/reports/${docOf(w, 'A')}`);
    await expect(T(page, 'report-values')).toBeVisible();
    await expect(T(page, `report-value-range-${idOf(w, 'LDL')}`)).toHaveText('150 to 199'); // the unit stands beside the value
    const tall = await page.locator('[data-testid="report-values"] .look-note').evaluateAll((els) => els.filter((e) => e.getBoundingClientRect().height > 44).map((e) => e.textContent));
    expect(tall).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  });
}

test('STORY-015 AC3 360: in a row, the status and the word "Unverified" do not touch', async ({ page }) => {
  requireEnv();
  const w = await seedReviewWorld(db());
  await page.setViewportSize({ width: 360, height: 800 });
  await signInAs(page, 'owner');
  await page.goto(`/reports/${docOf(w, 'A')}`);
  const id = idOf(w, 'HDL');
  await expect(T(page, `report-value-unverified-${id}`)).toHaveText('Unverified');
  const a = (await T(page, `report-value-status-${id}`).boundingBox())!; const b = (await T(page, `report-value-unverified-${id}`).boundingBox())!;
  expect(b.y >= a.y + a.height - 1 ? b.y - a.y - a.height : b.x - a.x - a.width).toBeGreaterThanOrEqual(0);
  expect(b.y >= a.y + a.height - 1 || b.x - a.x - a.width >= 3).toBe(true); // a space between them on one line
});

test('STORY-015 AC3 each page of a report has its own entry; it opens that page with no frame, and Back returns to the entry', async ({ page }) => {
  requireEnv();
  const w = await seedReviewWorld(db());
  await page.setViewportSize({ width: 360, height: 800 });
  await signInAs(page, 'viewer');
  await page.goto(`/reports/${docOf(w, 'A')}`);
  await expect(T(page, 'report-page-link-2')).toHaveText('Page 2 of 2');
  await T(page, 'report-page-link-2').click();
  await expect(T(page, 'report-page-title')).toHaveText('Page 2 of 2');
  await expect(T(page, 'report-page-region').locator('img')).toBeVisible();
  await expect(T(page, 'page-highlight')).toHaveCount(0);
  await T(page, 'report-page-back').click();
  await expect(T(page, 'report-page-link-2')).toBeFocused();
});
