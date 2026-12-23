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
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
    await page.goBack();
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(200);
  });
}
