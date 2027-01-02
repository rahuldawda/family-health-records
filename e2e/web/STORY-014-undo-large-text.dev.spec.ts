// STORY-014 (design section 151): a short message with a button beside it stays inside the window at 200% text on 320: "Marked as matching. Undo", and the other two of its kind on the web (a role change, an item removed from the emergency card). Made-up values and people.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { seedFamily, signInAs } from './support/family.ts';
import { chooseLookSql } from './support/look.ts';
import { T, idOf, openValue, seedReviewWorld, statusOf } from './support/review.ts';
import { pageAnswered } from './support/viewport.ts';

test.beforeEach(() => { requireEnv(); });
test.use({ viewport: { width: 320, height: 640 } });

const large = (page: Page) => page.evaluate(() => { document.documentElement.style.fontSize = '200%'; }).then(() => pageAnswered(page));
/** The button is whole inside the window, at least `target` high, and nothing makes the page scroll sideways. */
async function inWindow(page: Page, button: Locator, target: number) {
  await button.scrollIntoViewIfNeeded();
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  const box = (await button.boundingBox())!;
  expect({ over, left: Math.floor(box.x) >= 0, right: Math.ceil(box.x + box.width) <= 320, high: Math.round(box.height) >= target }).toEqual({ over: 0, left: true, right: true, high: true });
}

for (const look of ['standard', 'calm'] as const) {
  const target = look === 'calm' ? 56 : 48;

  test(`STORY-014 ${look}: "Yes, it matches" at 200% text on 320 leaves Undo whole in the window, and it undoes (web)`, async ({ page }) => {
    const w = await seedReviewWorld(db(), { calm: look === 'calm' });
    const id = idOf(w, 'LDL');
    await signInAs(page, 'owner');
    await openValue(page, id);
    await large(page);
    await T(page, 'review-yes').click();
    await expect(T(page, 'review-undo')).toBeVisible();
    await inWindow(page, T(page, 'review-undo'), target);
    await T(page, 'review-undo').click();
    await expect(T(page, 'review-undo')).toHaveCount(0);
    await expect.poll(() => statusOf(db(), id)).toBe('pending');
  });

  test(`STORY-014 ${look}: a role change at 200% text on 320 leaves Undo whole in the window (web)`, async ({ page }) => {
    const fam = await seedFamily(db(), ['member']);
    await db().exec(chooseLookSql(fam.owner.userId, look));
    await signInAs(page, 'owner');
    await page.goto('/family/roles');
    await large(page);
    await page.locator('[data-testid^="roles-member-"]').click();
    await page.getByRole('radio', { name: /Viewer/ }).click();
    const undo = page.getByTestId('role-snackbar-undo');
    await expect(undo).toBeVisible();
    await inWindow(page, undo, target);
    await undo.click();
    await expect(page.locator('[data-testid^="roles-member-"]')).toContainText('Member');
  });

  // Calm has no Edit on the card, so this message is Standard's alone
  if (look === 'standard') test(`STORY-014 ${look}: an item removed from the emergency card at 200% text on 320 leaves its Undo whole in the window (web)`, async ({ page }) => {
    const fam = await seedFamily(db(), ['member']);
    const a = fam.owner.profileId;
    await db().exec(chooseLookSql(fam.owner.userId, look));
    await db().exec(`insert into public.emergency_cards (profile_id, allergies, contact_name, contact_phone, contact_told_at) values ('${a}', '{"Penicillin antibiotics"}', 'Test Person', '+919800000000', now());`);
    await signInAs(page, 'owner');
    await page.getByTestId('home-emergency').click(); // straight to the card of the person Home shows (STORY-133)
    await expect(page.getByTestId('ec-title')).toBeVisible();
    await large(page);
    await page.getByTestId('ec-edit').click();
    await page.getByTestId('ec-remove-allergy-0').click();
    const undo = page.getByTestId('ec-undo-button-allergy');
    await expect(undo).toBeVisible();
    await inWindow(page, undo, target);
    await undo.click();
    await expect(page.getByTestId('ec-remove-allergy-0')).toBeVisible();
  });
}
