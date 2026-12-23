// STORY-014 AC-5 (design ruling s5-b9-a11, part 2): a value id in the address that is not the chosen person's goes to Home, the same for another person's id and an unknown one, and Back does not return to it. Synthetic people only.
import { expect, test } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { signInAs } from './support/family.ts';
import { seedReviewWorld, T } from './support/review.ts';

for (const calm of [false, true]) {
  test(`STORY-014 AC-5 ${calm ? 'Calm' : 'Standard'}: another person's value id and an unknown id go to Home with nothing said`, async ({ page }) => {
    requireEnv();
    const w = await seedReviewWorld(db(), { roles: ['member'], calm });
    await signInAs(page, 'owner');
    await expect(T(page, 'review-card').or(page.locator('h1')).first()).toBeVisible();
    for (const id of [Object.values(w.memberOwn!.ids)[0]!, '99999999-9999-4999-8999-999999999999']) {
      await page.goto(`/values-to-check/${id}`);
      await expect(page).toHaveURL(/\/$/);
      await expect(page.locator('h1')).toBeFocused();
      for (const t of ['review-title', 'review-done', 'review-gone', 'review-refused']) await expect(T(page, t), t).toHaveCount(0);
      await page.goBack();
      await expect(page).not.toHaveURL(new RegExp(id));
    }
  });
}
