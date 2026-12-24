// STORY-014 (design section 152, finding 3): when the "Undo" message goes away on "Check this value", "Yes, it matches" and "No, change it" stay where they were. Made-up values.
import { expect, test, type Page } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { signInAs } from './support/family.ts';
import { T, idOf, openValue, seedReviewWorld } from './support/review.ts';

test.beforeEach(() => { requireEnv(); });

const ready = (page: Page) => expect(T(page, 'review-yes')).not.toHaveAttribute('aria-disabled', 'true');
/** Where the two answers are in the window. */
const places = async (page: Page) => ({ yes: Math.round((await T(page, 'review-yes').boundingBox())!.y), no: Math.round((await T(page, 'review-no').boundingBox())!.y) });
/** "Yes" in the middle of the window, as far as the page can scroll: not at the end, where a shorter page would hide the move by scrolling back the same way. */
const middle = (page: Page) => T(page, 'review-yes').evaluate((e) => e.scrollIntoView({ block: 'center' }));
/** Measures with the message, lets its time on the screen pass (the page clock moves forward; the test does not sit out the 15 s), measures again. */
async function stays(page: Page, label: string) {
  await expect(T(page, 'review-snackbar')).toBeVisible();
  await ready(page);
  await middle(page);
  const before = await places(page);
  await page.clock.fastForward(16_000);
  await expect(T(page, 'review-snackbar')).toHaveCount(0);
  const after = await places(page);
  console.log(`PLACES ${label}: yes ${before.yes} -> ${after.yes}, no ${before.no} -> ${after.no}`);
  expect(after).toEqual(before);
}
async function open(page: Page, look: 'standard' | 'calm', width: number, percent: number) {
  await page.setViewportSize({ width, height: width === 320 ? 640 : 740 });
  const w = await seedReviewWorld(db(), { calm: look === 'calm' });
  await page.clock.install(); // runs on at normal speed until stays() moves it
  await signInAs(page, 'owner');
  await openValue(page, idOf(w, 'LDL'));
  await page.evaluate((size) => { document.documentElement.style.fontSize = `${size}%`; }, percent);
  await ready(page);
}

for (const look of ['standard', 'calm'] as const) for (const width of [320, 360]) for (const percent of [100, 200]) {
  test(`STORY-014 ${look} ${width} at ${percent}%: the answers stay put when the message goes (web)`, async ({ page }) => {
    await open(page, look, width, percent);
    await T(page, 'review-yes').click();
    await stays(page, `${look} ${width} ${percent}%`);
  });
}

test('STORY-014 two answers in a row: the answers stay put when the second message goes (web)', async ({ page }) => {
  await open(page, 'calm', 360, 100);
  await T(page, 'review-yes').click();
  await expect(T(page, 'review-snackbar')).toBeVisible();
  await ready(page);
  await T(page, 'review-yes').click();
  await stays(page, 'second in a row');
});

test('STORY-014 "Value changed." has no Undo: the answers stay put when it goes (web)', async ({ page }) => {
  await open(page, 'calm', 360, 100);
  await T(page, 'review-no').click();
  await T(page, 'review-change-value').fill('60');
  await T(page, 'review-change-save').click();
  await stays(page, 'value changed');
});

test('STORY-014 the held answer cannot be sent: the answers stay put, the message below them says so (web)', async ({ page }) => {
  await open(page, 'calm', 360, 100);
  await page.route('**/rest/v1/lab_values*', (route) => (route.request().method() === 'PATCH' ? route.abort() : route.fallback()));
  await T(page, 'review-yes').click();
  await stays(page, 'send failed');
});
