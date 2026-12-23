// STORY-051 (security low on bc0b6957): a kept draft never writes over a card changed meanwhile. The conditional update runs against the real database here. Needs local Supabase. Synthetic people only.
import { expect, test } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { seedFamily, signInAs } from './support/family.ts';

test.beforeEach(() => { requireEnv(); });
test.use({ viewport: { width: 360, height: 640 } });

test('STORY-051 the card changed while the form was open: Save writes nothing; then "Save over the new card" does (web)', async ({ page }) => {
  const fam = await seedFamily(db(), ['member']);
  const a = fam.owner.profileId;
  await db().exec(`insert into public.emergency_cards (profile_id, allergies) values ('${a}', '{"At the start"}');`);
  const saved = async () => (await db().rows(`select array_to_string(allergies, ',') from public.emergency_cards where profile_id = '${a}';`))[0]![0];
  await signInAs(page, 'owner');
  await page.getByTestId('home-emergency').click();
  await page.getByTestId(`ec-person-${a}`).click();
  await page.getByTestId('ec-edit').click();
  await page.getByTestId('ec-input-allergy').fill('Typed here');
  await page.getByTestId('ec-add-allergy').click();
  await db().exec(`update public.emergency_cards set allergies = '{"Changed elsewhere"}', updated_at = now() where profile_id = '${a}';`);
  await page.getByTestId('ec-save').click();
  await expect(page.getByTestId('ec-changed')).toBeVisible();
  await expect(page.getByTestId('ec-save')).toHaveCount(0);
  expect(await saved()).toBe('Changed elsewhere');
  await page.getByTestId('ec-see-new').click();
  await expect(page.getByTestId('ec-allergies')).toContainText('Changed elsewhere');
  await expect(page.getByTestId('ec-save-problem')).toBeVisible();
  await page.getByTestId('ec-edit').click();
  await expect(page.getByRole('heading', { name: 'This card was changed after you started typing.' }), 'reopened: the notice has focus, not the name').toBeFocused();
  await page.getByTestId('ec-save-over').click();
  await expect(page.getByTestId('ec-allergies')).toContainText('Typed here');
  expect(await saved()).toBe('At the start,Typed here');
  // and an ordinary save, on the version the server now has, goes through
  await page.getByTestId('ec-edit').click();
  await page.getByTestId('ec-input-allergy').fill('Second');
  await page.getByTestId('ec-add-allergy').click();
  await page.getByTestId('ec-save').click();
  await expect(page.getByTestId('ec-allergies')).toContainText('Second');
  expect(await saved()).toBe('At the start,Typed here,Second');
});

test('STORY-051 a card added by someone else while a first one was being typed is not replaced (web)', async ({ page }) => {
  const fam = await seedFamily(db(), ['member']);
  const a = fam.owner.profileId;
  await signInAs(page, 'owner');
  await page.getByTestId('home-emergency').click();
  await page.getByTestId(`ec-person-${a}`).click();
  await page.getByTestId('ec-add').click();
  await page.getByTestId('ec-input-allergy').fill('Typed here');
  await page.getByTestId('ec-add-allergy').click();
  await db().exec(`insert into public.emergency_cards (profile_id, allergies) values ('${a}', '{"Added elsewhere"}');`);
  await page.getByTestId('ec-save').click();
  await expect(page.getByTestId('ec-changed')).toBeVisible();
  await page.getByTestId('ec-discard').click();
  await expect(page.getByTestId('ec-form')).toContainText('Added elsewhere');
  await expect(page.locator('body')).not.toContainText('Typed here');
});

test('STORY-051 "Save my changes" writes only what was typed here: the newer blood group and allergy stay (web)', async ({ page }) => {
  const fam = await seedFamily(db(), ['member']);
  const a = fam.owner.profileId;
  await db().exec(`insert into public.emergency_cards (profile_id, blood_group, allergies) values ('${a}', 'A+', '{"At the start"}');`);
  await signInAs(page, 'owner');
  await page.getByTestId('home-emergency').click();
  await page.getByTestId(`ec-person-${a}`).click();
  await page.getByTestId('ec-edit').click();
  await page.getByTestId('ec-input-medicine').fill('Typed here');
  await page.getByTestId('ec-add-medicine').click();
  await db().exec(`update public.emergency_cards set blood_group = 'B+', allergies = '{"Changed elsewhere"}', updated_at = now() where profile_id = '${a}';`);
  await page.getByTestId('ec-save').click();
  await expect(page.getByTestId('ec-changed')).toBeVisible();
  await expect(page.getByTestId('ec-form')).toContainText('Changed elsewhere');
  await page.getByTestId('ec-save-mine').click();
  await expect(page.getByTestId('ec-allergies')).toContainText('Changed elsewhere');
  const rows = await db().rows(`select blood_group, array_to_string(allergies, ','), array_to_string(medicines, ',') from public.emergency_cards where profile_id = '${a}';`);
  expect(rows).toEqual([['B+', 'Changed elsewhere', 'Typed here']]);
});
