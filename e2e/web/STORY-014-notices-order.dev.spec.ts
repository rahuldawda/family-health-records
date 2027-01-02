// STORY-014 (design section 159): the save notices stand straight under the answer buttons, before "More". "Yes", "No" and "Save" do not move when the error comes, the error's first line is whole in the window,
// Tab goes "No", "Try again", "More", and a notice that comes does not take the focus. Made-up values.
import { expect, test, type Page } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { signInAs } from './support/family.ts';
import { T, idOf, openValue, seedReviewWorld } from './support/review.ts';

test.beforeEach(() => { requireEnv(); });

const refuseSaves = (page: Page) => page.route(/\/rest\/v1\/(?:lab_values|rpc\/answer_readings)(?:\?|$)/, (r) => (r.request().method() === 'PATCH' || r.request().url().includes('/rpc/') ? r.fulfill({ status: 500, contentType: 'application/json', body: '{}' }) : r.continue()));
const centre = (page: Page, id: string) => T(page, id).evaluate((e) => e.scrollIntoView({ block: 'center' }));
const tops = async (page: Page, ids: string[]) => Promise.all(ids.map(async (id) => Math.round((await T(page, id).boundingBox())!.y)));
const on = (page: Page, id: string) => expect(T(page, id)).not.toHaveAttribute('aria-disabled', 'true');
/** The first line of the error's text is inside the window. */
async function firstLineInWindow(page: Page, height: number) {
  const line = await T(page, 'review-save-error').evaluate((e) => { const r = document.createRange(); r.selectNodeContents(e); const first = r.getClientRects()[0]!; return { top: first.top, bottom: first.bottom }; });
  expect(line.top, 'the first line of the error starts in the window').toBeGreaterThanOrEqual(0);
  expect(line.bottom, 'the first line of the error ends in the window').toBeLessThanOrEqual(height);
}

for (const look of ['standard', 'calm'] as const) for (const height of [640, 560]) {
  test(`STORY-014 ${look} 320 by ${height}: a save error stands under "No", before "More", and "Yes" and "No" do not move (web)`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height });
    const w = await seedReviewWorld(db(), { calm: look === 'calm' });
    await signInAs(page, 'owner');
    await openValue(page, idOf(w, 'LDL'));
    await on(page, 'review-yes');
    await refuseSaves(page);
    await centre(page, 'review-yes');
    const before = await tops(page, ['review-yes', 'review-no']);
    await T(page, 'review-no').click();
    await T(page, 'review-change-save').click();
    await expect(T(page, 'review-save-error')).toBeVisible();
    await T(page, 'review-change-cancel').click();
    await expect(T(page, 'review-change')).toHaveCount(0);
    await expect(T(page, 'review-save-error')).toBeVisible();
    expect(await tops(page, ['review-yes', 'review-no'])).toEqual(before);
    await firstLineInWindow(page, height);
    await T(page, 'review-no').focus();
    await page.keyboard.press('Tab');
    await expect(T(page, 'review-save-retry')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(T(page, 'review-more')).toBeFocused();
  });

  test(`STORY-014 ${look} 320 by ${height}: on an unreadable row the save error stands under "Save", which does not move (web)`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height });
    const w = await seedReviewWorld(db(), { calm: look === 'calm' });
    await signInAs(page, 'owner');
    await openValue(page, idOf(w, 'UNREAD'));
    await refuseSaves(page);
    await T(page, 'unreadable-choose').check();
    await T(page, 'unreadable-test').fill('HbA1c');
    await T(page, 'unreadable-test-option-HBA1C').click();
    await T(page, 'unreadable-value').fill('6.2'); await T(page, 'unreadable-unit').selectOption('%');
    await T(page, 'unreadable-value').blur(); // the focused field is drawn with a thicker border, which makes it higher
    await centre(page, 'unreadable-save');
    const before = await tops(page, ['unreadable-save']);
    await T(page, 'unreadable-save').click();
    await expect(T(page, 'review-save-error')).toBeVisible();
    expect(await tops(page, ['unreadable-save'])).toEqual(before);
    await firstLineInWindow(page, height);
  });
}

test('STORY-014 320 by 640: a notice that comes between "No" and "More" leaves the focus where it is (web)', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const w = await seedReviewWorld(db());
  await signInAs(page, 'owner');
  await openValue(page, idOf(w, 'LDL'));
  await on(page, 'review-yes');
  for (const id of ['review-more', 'review-no']) {
    await T(page, id).focus();
    await page.context().setOffline(true);
    await expect(T(page, 'review-offline-reason')).toBeVisible();
    await expect(T(page, id)).toBeFocused();
    await page.context().setOffline(false);
    await expect(T(page, 'review-offline-reason')).toHaveCount(0);
    await expect(T(page, id)).toBeFocused();
  }
});
