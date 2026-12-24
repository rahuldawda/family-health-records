// STORY-014 (design sections 147 and 149): on a 320 x 640 phone what is being checked is on screen on opening. Standard: the test name and the value stand wholly above the bottom bar.
// Calm: the test name is wholly in view; the value may need one short scroll. "Part of the row is hidden" stands under the read block. The numbers are for CI's font (DejaVu Sans). Synthetic people only.
import { expect, test, type Page } from '@playwright/test';
import { ROWS } from '../support/seed-review-data.ts';
import { db, requireEnv } from './support/app.ts';
import { signInAs } from './support/family.ts';
import { chooseLookSql } from './support/look.ts';
import { idOf, openValue, seedReviewWorld } from './support/review.ts';

test.beforeEach(async () => { requireEnv(); });
/** Where the LDL row stands on the page of fixture fx01, as fractions of the page: a small row, so the picture opens enlarged and part of it is hidden. */
const FX01_LDL: [number, number, number, number] = [0.0672, 0.2817, 0.736, 0.0107];
const rows = ROWS.map((r) => ({ ...r, box: FX01_LDL }));

/** Inside the window and nothing lies over it: what is at its top and bottom (a little inwards) is itself. */
async function inView(page: Page, id: string): Promise<boolean> {
  return page.getByTestId(id).evaluate((e) => {
    const b = e.getBoundingClientRect();
    if (b.top < 0 || b.bottom > innerHeight) return false;
    return [b.top + 2, b.bottom - 2].every((y) => { const at = document.elementFromPoint(b.left + 4, y); return at !== null && (at === e || e.contains(at)); });
  });
}

for (const calm of [false, true]) {
  const look = calm ? 'calm' : 'standard';
  test(`STORY-014 at 320 x 640, ${look}: ${calm ? 'the name is' : 'name and value are'} in view on opening (web)`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    const w = await seedReviewWorld(db(), { roles: ['member'], rows });
    if (calm) await db().exec(chooseLookSql(w.fam.owner.userId, 'calm'));
    await signInAs(page, 'owner');
    await openValue(page, idOf(w, 'LDL'));
    await expect(page.getByTestId('review-crop').locator('img')).toBeVisible();
    await expect(page.getByTestId('review-crop-hidden')).toBeVisible();
    await page.waitForTimeout(500);
    expect.soft(await inView(page, 'review-read-name'), 'the name').toBe(true);
    if (!calm) expect.soft(await inView(page, 'review-read-value'), 'the value').toBe(true);
  });
}
