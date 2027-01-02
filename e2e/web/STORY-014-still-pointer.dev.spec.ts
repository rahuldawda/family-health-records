// STORY-014 (WebKit, 2 January 2027): "Yes, it matches" is pressed where the "Undo" message then comes up. The page moved, not the person: the message goes after its time and the answer is sent, once.
// Who really points at the message, or has the focus on it, keeps it, and Undo works. Made-up values.
import { expect, test, type Page } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { signInAs } from './support/family.ts';
import { T, idOf, openValue, seedReviewWorld } from './support/review.ts';

const ready = (page: Page) => expect(T(page, 'review-yes')).not.toHaveAttribute('aria-disabled', 'true');

/** Presses "Yes" with its lower edge 80 px over the end of the window, and leaves the pointer there: after the answer the page is at its top and the message lies under it. Gives the writes that went out. */
async function answerWithStillPointer(page: Page): Promise<() => number> {
  requireEnv();
  await page.setViewportSize({ width: 320, height: 640 });
  const w = await seedReviewWorld(db(), {});
  let writes = 0;
  page.on('request', (r) => { if (r.method() === 'PATCH' && r.url().includes('/rest/v1/lab_values')) writes += 1; });
  await page.clock.install();
  await signInAs(page, 'owner');
  await openValue(page, idOf(w, 'LDL'));
  await ready(page);
  await T(page, 'review-yes').evaluate((e) => { window.scrollBy(0, e.getBoundingClientRect().bottom - (window.innerHeight - 80)); });
  const yes = (await T(page, 'review-yes').boundingBox())!;
  const at = { x: Math.round(yes.x + yes.width / 2), y: Math.round(yes.y + yes.height / 2) };
  await page.mouse.click(at.x, at.y);
  await expect(T(page, 'review-snackbar')).toBeVisible();
  await expect.poll(async () => { const b = (await T(page, 'review-snackbar').boundingBox())!; return b.y < at.y && b.y + b.height > at.y; }, { message: 'the message is under the pointer' }).toBe(true);
  await ready(page); // the picture of the next value is there: nothing moves any more
  return () => writes;
}

test('STORY-014 the message comes up under a pointer that stands still: it goes after its time and the answer is sent once (web)', async ({ page }) => {
  const writes = await answerWithStillPointer(page);
  await page.clock.fastForward(16_000);
  await expect(T(page, 'review-snackbar')).toHaveCount(0);
  await expect.poll(writes).toBe(1);
  await page.clock.fastForward(16_000);
  await page.waitForTimeout(300);
  expect(writes()).toBe(1);
});

test('STORY-014 a pointer that moves on the message keeps it, and Undo takes the answer back; nothing is sent (web)', async ({ page }) => {
  const writes = await answerWithStillPointer(page);
  const undo = (await T(page, 'review-undo').boundingBox())!;
  await page.mouse.move(undo.x + undo.width / 2, undo.y + undo.height / 2, { steps: 4 });
  await page.clock.fastForward(16_000);
  await page.waitForTimeout(300);
  await expect(T(page, 'review-snackbar')).toBeVisible();
  await T(page, 'review-undo').click();
  await expect(T(page, 'review-snackbar')).toHaveCount(0);
  await page.clock.fastForward(16_000);
  await page.waitForTimeout(300);
  expect(writes()).toBe(0);
});

test('STORY-014 the message keeps its time while the focus is on Undo, and goes on when the focus leaves (web)', async ({ page }) => {
  const writes = await answerWithStillPointer(page);
  await T(page, 'review-undo').focus();
  await page.clock.fastForward(16_000);
  await page.waitForTimeout(300);
  await expect(T(page, 'review-snackbar')).toBeVisible();
  expect(writes()).toBe(0);
  await T(page, 'review-undo').blur();
  await page.clock.fastForward(16_000);
  await expect(T(page, 'review-snackbar')).toHaveCount(0);
  await expect.poll(writes).toBe(1);
});
