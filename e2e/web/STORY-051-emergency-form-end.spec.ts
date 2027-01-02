// STORY-051 (EMERGENCY-FORM-END): where a stopped Save goes, how the form ends under the newer-card notice, and Undo after Cancel. Real database, 320x640 at 200% text. Synthetic people only.
import { expect, test, type Page } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { seedFamily, signInAs } from './support/family.ts';
import { resize } from './support/viewport.ts';

test.beforeEach(() => { requireEnv(); });
test.use({ viewport: { width: 320, height: 640 } });

const large = (page: Page) => page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
async function openCard(page: Page, card: string) {
  const fam = await seedFamily(db(), ['member']);
  const a = fam.owner.profileId;
  await db().exec(`insert into public.emergency_cards (profile_id, allergies, contact_name, contact_phone, contact_told_at) values ('${a}', '{"${card}"}', 'Test Person', '+919800000000', now());`);
  await signInAs(page, 'owner');
  await page.getByTestId('home-emergency').click();
  await expect(page.getByTestId('ec-title')).toBeVisible(); // STORY-133: straight to the card of the person Home shows
  await large(page);
  await page.getByTestId('ec-edit').click();
  return a;
}

test('STORY-051 a wrong phone number: Save goes to the field and its message; "Go to the save choices" goes to the notice; "Replace these with mine" goes back to the phone (web)', async ({ page }) => {
  const a = await openCard(page, 'At the start');
  await page.getByTestId('ec-input-contact-phone').fill('abc');
  await page.getByTestId('ec-save').click();
  await expect(page.getByTestId('ec-input-contact-phone')).toBeFocused();
  await expect(page.getByTestId('ec-input-contact-phone')).toBeInViewport({ ratio: 1 });
  await expect(page.getByTestId('ec-error-phone')).toBeInViewport({ ratio: 1 });

  await db().exec(`update public.emergency_cards set contact_phone = '+919800000001', updated_at = now() where profile_id = '${a}';`);
  await page.getByTestId('ec-input-contact-phone').fill('+919800000002');
  await page.getByTestId('ec-save').click();
  await expect(page.getByTestId('ec-changed')).toBeVisible();
  // the newer number stands on one line at this width and text size
  const number = page.getByTestId('ec-changed-contact').getByText('+919800000001');
  expect(await number.evaluate((e) => { const r = document.createRange(); r.selectNodeContents(e); return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size; })).toBe(1);

  await page.getByTestId('ec-to-choices').click();
  await expect(page.getByRole('heading', { name: 'This card was changed after you started typing.' })).toBeFocused();
  await expect(page.getByRole('heading', { name: 'This card was changed after you started typing.' })).toBeInViewport();
  // not flush with the top edge
  expect((await page.getByRole('heading', { name: 'This card was changed after you started typing.' }).boundingBox())!.y).toBeGreaterThanOrEqual(8);
  await page.getByTestId('ec-input-contact-phone').fill('abc');
  await page.getByTestId('ec-save-over').click();
  await expect(page.getByTestId('ec-input-contact-phone')).toBeFocused();
  await expect(page.getByTestId('ec-error-phone')).toBeInViewport({ ratio: 1 });
});

test('STORY-051 "Save my changes" at the end of the form: a failed save goes to its message, the next one saves (web)', async ({ page }) => {
  const a = await openCard(page, 'At the start');
  await page.getByTestId('ec-input-medicine').fill('Typed here');
  await page.getByTestId('ec-add-medicine').click();
  await db().exec(`update public.emergency_cards set allergies = '{"Changed elsewhere"}', updated_at = now() where profile_id = '${a}';`);
  await page.getByTestId('ec-save').click();
  await expect(page.getByTestId('ec-changed')).toBeVisible();
  await page.route('**/rest/v1/emergency_cards*', (route) => (route.request().method() === 'PATCH' ? route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"no"}' }) : route.continue()));
  await page.getByTestId('ec-save-end').click();
  await expect(page.getByTestId('ec-save-failed')).toBeFocused();
  await expect(page.getByTestId('ec-save-failed')).toBeInViewport();
  await page.unroute('**/rest/v1/emergency_cards*');
  await page.getByTestId('ec-save-end').click();
  await expect(page.getByTestId('ec-medicines')).toContainText('Typed here');
  await expect(page.getByTestId('ec-allergies')).toContainText('Changed elsewhere');
});

test('STORY-051 Cancel and "Delete what I typed" act at once and can be undone (web)', async ({ page }) => {
  const a = await openCard(page, 'At the start');
  await page.getByTestId('ec-input-allergy').fill('Not added yet');
  await page.getByTestId('ec-cancel').click();
  await expect(page.getByTestId('ec-form')).toHaveCount(0);
  await expect(page.getByTestId('ec-typed-undo')).toContainText('What you typed was deleted.');
  // a wide window: the snackbar stands in the middle, as the others do
  await resize(page, { width: 1280, height: 640 });
  const bar = (await page.getByTestId('ec-typed-undo').boundingBox())!;
  const main = (await page.locator('main').boundingBox())!;
  expect(Math.abs((bar.x + bar.width / 2) - (main.x + main.width / 2))).toBeLessThan(2);
  await resize(page, { width: 320, height: 640 });
  await page.getByTestId('ec-typed-undo-button').click();
  await expect(page.getByTestId('ec-input-allergy')).toHaveValue('Not added yet');
  await expect(page.getByTestId('ec-title')).toBeFocused();

  await db().exec(`update public.emergency_cards set allergies = '{"Changed elsewhere"}', updated_at = now() where profile_id = '${a}';`);
  await page.getByTestId('ec-save').click();
  await expect(page.getByTestId('ec-changed')).toBeVisible();
  await page.getByTestId('ec-discard').click();
  await expect(page.getByTestId('ec-changed')).toHaveCount(0);
  await expect(page.getByTestId('ec-typed-undo')).toBeVisible();
  await expect(page.getByTestId('ec-title')).toBeFocused();
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await page.getByTestId('ec-typed-undo-button').click();
  await expect(page.getByTestId('ec-changed')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'This card was changed after you started typing.' })).toBeFocused();
});
