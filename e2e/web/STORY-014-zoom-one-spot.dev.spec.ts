// STORY-014 (design sections 140 and 147): the line "Part of the row is hidden" stands under what was read, not among the buttons, so pressing one spot again and again keeps pressing the same button. Synthetic people only.
import { firstCorrect } from './support/new-look.ts';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { ROWS } from '../support/seed-review-data.ts';
import { db, requireEnv } from './support/app.ts';
import { signInAs } from './support/family.ts';
import { docOf, seedReviewWorld } from './support/review.ts';

test.beforeEach(async () => { requireEnv(); });
/** Where the LDL row stands on the page of fixture fx01, as fractions of the page. */
const FX01_LDL: [number, number, number, number] = [0.0672, 0.2817, 0.736, 0.0107];
// every row stands there, so whichever value the report offers to correct has a picture of a small row
const rows = ROWS.map((r) => ({ ...r, box: FX01_LDL }));

/** The button's middle once it is on screen: every later press goes to this point of the window, wherever the button is by then. */
async function spotOf(button: Locator) {
  await button.scrollIntoViewIfNeeded();
  const b = (await button.boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}
async function press(page: Page, at: { x: number; y: number }, times: number) {
  for (let i = 0; i < times; i += 1) {
    await page.mouse.click(at.x, at.y);
    await page.waitForTimeout(250); // the line and the picture settle before the next press, as for a person
  }
}

for (const calm of [false, true]) {
  test(`STORY-014 at 360 in Correct${calm ? ', Calm' : ''}: "Smaller" four times and "Bigger" from 100 percent on one spot (web)`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    const w = await seedReviewWorld(db(), { roles: ['member'], rows });
    if (calm) await db().exec(`update public.accounts set ui_mode = 'calm', ui_mode_chosen_at = now() where id = '${w.fam.owner.userId}'`);
    await signInAs(page, 'owner');
    await page.goto(`/reports/${docOf(w, 'A')}`);
    await (await firstCorrect(page)).click();
    const bigger = page.getByTestId('review-crop-bigger');
    const smaller = page.getByTestId('review-crop-smaller');
    await expect(page.locator('html')).toHaveAttribute('data-ui-mode', calm ? 'calm' : 'standard');
    await expect(page.getByTestId('review-crop-hidden')).toBeVisible(); // it opens enlarged, so the line is there to begin with

    await press(page, await spotOf(smaller), 4);
    await expect(page.getByTestId('value-page')).toHaveCount(0);
    await expect(smaller).toHaveAttribute('aria-disabled', 'true');
    await expect(page.getByTestId('review-crop-hidden')).toBeHidden();
    await expect(page.getByTestId('review-crop-hidden')).toHaveCSS('visibility', 'hidden');

    await press(page, await spotOf(bigger), 3);
    await expect(bigger).toHaveAttribute('aria-disabled', 'true');
    await expect(page.getByTestId('review-crop-hidden')).toBeVisible();
    await expect(page.getByTestId('value-page')).toHaveCount(0);
  });
}
