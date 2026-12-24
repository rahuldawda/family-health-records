// STORY-073 (design review, 23 Dec 2026): the Home tab opened part-way down from a scrolled Trends page. A new screen opens at its top; Back keeps the place.
// Developer spec, synthetic people only.
import { expect, test } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { signInAs } from './support/family.ts';
import { T, seedReviewWorld } from './support/review.ts';

for (const calm of [false, true]) {
  test(`STORY-073 ${calm ? 'Calm' : 'Standard'}: Home opens at its top from a scrolled Trends page, and the browser's Back returns to the place in Trends`, async ({ page }) => {
    requireEnv();
    await seedReviewWorld(db(), { calm });
    await page.setViewportSize({ width: 360, height: 500 });
    await signInAs(page, 'owner');
    await T(page, calm ? 'calm-tab-trends' : 'nav-trends').click();
    await expect(T(page, 'trends-title')).toBeVisible();
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
    await expect.poll(() => page.evaluate(() => { scrollTo(0, 200); return scrollY; })).toBe(200);
    await T(page, calm ? 'calm-tab-home' : 'nav-home').click();
    await expect(T(page, 'home-title')).toBeVisible();
    // Calm at large text: the page's own top, under the person button, Settings and the tab rows (design section 145); else the window's top
    if (calm) await expect.poll(() => page.evaluate(() => Math.round(document.querySelector('.calm-main')!.getBoundingClientRect().top))).toBe(0);
    else await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
    await page.goBack();
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(200);
  });
}

test('STORY-073 on a slow connection the browser\'s Back still returns to the place in Trends, once its results are there', async ({ page }) => {
  requireEnv();
  await seedReviewWorld(db(), {});
  await page.setViewportSize({ width: 360, height: 500 });
  await signInAs(page, 'owner');
  await T(page, 'nav-trends').click();
  await expect(T(page, 'trends-title')).toBeVisible();
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  await expect.poll(() => page.evaluate(() => { scrollTo(0, 200); return scrollY; })).toBe(200);
  await T(page, 'nav-home').click();
  await expect(T(page, 'home-title')).toBeVisible();
  // every read of the results now takes 1.5 s, so Trends is only its short "Loading..." page when the browser goes back to it
  await page.route('**/rest/v1/**', async (route) => { await new Promise((r) => setTimeout(r, 1500)); await route.continue().catch(() => {}); });
  await page.goBack();
  await expect.poll(() => page.evaluate(() => scrollY), { timeout: 15_000 }).toBe(200);
});

test('STORY-073 Back returns to the last place on Trends, not to one kept by an earlier visit', async ({ page }) => {
  requireEnv();
  await seedReviewWorld(db(), {});
  await page.setViewportSize({ width: 360, height: 500 });
  await signInAs(page, 'owner');
  await T(page, 'nav-trends').click();
  await expect(T(page, 'trends-title')).toBeVisible();
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  const scrollTo = (y: number) => expect.poll(() => page.evaluate((to) => { window.scrollTo(0, to); return scrollY; }, y)).toBe(y);
  const place = () => page.evaluate(() => scrollY);
  await scrollTo(200);
  await T(page, 'nav-home').click();
  await expect(T(page, 'home-title')).toBeVisible();
  await page.goBack();
  await expect.poll(place).toBe(200);
  // the newer place, then a step inside Trends that keeps none
  const row = page.locator('button[data-testid^="trends-row-"]').first();
  await scrollTo(300);
  await row.evaluate((el) => (el as HTMLElement).click()); // a real click could scroll the page first
  await expect(T(page, 'trend-legend-1')).toBeVisible();
  await page.goBack();
  await expect(row).toBeVisible();
  await expect.poll(place).toBe(300);
  await page.waitForTimeout(1_500); // longer than a kept place is watched
  expect(await place()).toBe(300);
});
