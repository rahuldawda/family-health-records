// STORY-114 in layout C (design section 130): in the "Correct" sheet "Bigger" really widens the picture, and the frame stands outside the row. Synthetic people only.
import { firstCorrect } from './support/new-look.ts';
import { expect, test, type Page } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { signInAs } from './support/family.ts';
import { docOf, seedReviewWorld } from './support/review.ts';

test.beforeEach(async () => { requireEnv(); });

/** Down to the smallest step, then one step up: the picture's width before and after. */
async function biggerWidens(page: Page, bigger: string, smaller: string) {
  const img = page.locator('.value-sheet .page-image img');
  await expect(img).toBeVisible();
  for (let i = 0; i < 3; i += 1) await page.getByTestId(smaller).click({ force: true });
  const before = (await img.boundingBox())!.width;
  await page.getByTestId(bigger).click();
  await expect.poll(async () => (await img.boundingBox())!.width / before).toBeGreaterThan(1.3);
}

test('STORY-114 the picture in the Correct sheet: "Bigger" widens it, and the frame is outside the row (web)', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const w = await seedReviewWorld(db(), { roles: ['member'] });
  await signInAs(page, 'owner');
  await page.goto(`/reports/${docOf(w, 'A')}`);
  await (await firstCorrect(page)).click();
  await biggerWidens(page, 'review-crop-bigger', 'review-crop-smaller');
  const frame = await page.locator('.value-sheet [data-testid="page-highlight"]').evaluate((e) => {
    const s = getComputedStyle(e);
    return [parseFloat(s.borderTopWidth), parseFloat(s.outlineWidth), parseFloat(s.outlineOffset) >= 0];
  });
  expect(frame).toEqual([0, 4, true]);
  await page.getByTestId('value-open-page').click();
  await biggerWidens(page, 'value-page-bigger', 'value-page-smaller');
});
