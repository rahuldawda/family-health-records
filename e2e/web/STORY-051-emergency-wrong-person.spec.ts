// STORY-051: what is typed on one person's emergency card never reaches another person's form or card. Edit A, browser Back, open B. Needs local Supabase. Synthetic people only.
import { openCardOf } from './support/new-look.ts';
import { expect, test } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { seedFamily, signInAs } from './support/family.ts';

test.beforeEach(() => { requireEnv(); });
// a phone-sized window: the card is longer than it, so "Edit card" is below the fold
test.use({ viewport: { width: 360, height: 640 } });

test('STORY-051 typing on A, Back, open B: no form and nothing of A; saving B writes only B\'s card (web)', async ({ page }) => {
  const fam = await seedFamily(db(), ['member']);
  const a = fam.owner.profileId;
  const b = fam.members.member!.profileId;
  await db().exec(`insert into public.emergency_cards (profile_id, blood_group, allergies) values ('${a}', 'A+', '{"Saved for A"}'), ('${b}', 'B+', '{"Saved for B"}');`);
  const cards = async () => Object.fromEntries((await db().rows(`select profile_id, array_to_string(allergies, ',') from public.emergency_cards;`)).map((r) => [r[0]!, r[1]!]));
  await signInAs(page, 'owner');
  await page.getByTestId('home-emergency').click();
  await expect(page.getByTestId('ec-title')).toBeVisible(); // STORY-133: straight to the card of the person Home shows
  const heading = page.getByTestId('ec-title');
  await expect(page.getByTestId('ec-allergies')).toContainText('Saved for A');
  const nameOfA = await heading.innerText();
  const top = async (what: string) => {
    await expect.poll(() => page.evaluate(() => window.scrollY), { message: what }).toBe(0);
    await expect(heading, what).toBeInViewport();
  };
  await page.getByTestId('ec-edit').click();
  await expect(heading, 'the form says whose card it is').toHaveText(nameOfA);
  await top('the form opens at the top');
  await page.getByTestId('ec-cancel').click();
  await expect(page.getByTestId('ec-form')).toHaveCount(0);
  await top('the card is at the top after Cancel');
  await page.getByTestId('ec-edit').click();
  await page.getByTestId('ec-input-allergy').fill('Typed for A');
  await page.getByTestId('ec-add-allergy').click();
  await page.getByTestId('ec-input-condition').fill('Not added yet for A');
  await page.goBack();
  await openCardOf(page, b);
  await expect(page.getByTestId('ec-allergies')).toContainText('Saved for B');
  await expect(page.getByTestId('ec-form')).toHaveCount(0);
  await expect(page.locator('body')).not.toContainText('Typed for A');
  await page.getByTestId('ec-edit').click();
  await expect(heading).not.toHaveText(nameOfA);
  await expect(page.locator('body')).not.toContainText('Typed for A');
  await expect(page.getByTestId('ec-input-condition')).toHaveValue('');
  await page.getByTestId('ec-input-allergy').fill('Typed for B');
  // the read after the save is held back: "Loading", never the card as it was
  let release = () => {};
  const held = new Promise<void>((r) => { release = r; });
  let saved = false;
  await page.route('**/rest/v1/emergency_cards*', async (route) => {
    if (route.request().method() !== 'GET') saved = true;
    else if (saved) await held;
    await route.continue();
  });
  await page.getByTestId('ec-save').click();
  await expect(page.getByTestId('ec-form')).toHaveCount(0);
  await expect(page.getByTestId('ec-card').getByRole('status')).toBeVisible();
  await expect(page.getByTestId('ec-allergies')).toHaveCount(0);
  release();
  await top('the card is at the top after Save');
  await expect(page.getByTestId('ec-allergies')).toContainText('Typed for B');
  expect(await cards()).toEqual({ [a]: 'Saved for A', [b]: 'Saved for B,Typed for B' });

  // A's typing is still A's: Edit there brings it back (EC-3: the draft is kept for the session)
  await page.goBack();
  await openCardOf(page, a);
  await page.getByTestId('ec-edit').click();
  await expect(heading).toHaveText(nameOfA);
  await expect(page.locator('body')).toContainText('Typed for A');
  await expect(page.getByTestId('ec-input-condition')).toHaveValue('Not added yet for A');
});

test('STORY-051 the form keeps the card it opened with when the connection drops and the read fails; Save does not empty it (web)', async ({ page, context }) => {
  const fam = await seedFamily(db(), ['member']);
  const a = fam.owner.profileId;
  await db().exec(`insert into public.emergency_cards (profile_id, blood_group, allergies) values ('${a}', 'A+', '{"Saved for A"}');`);
  await signInAs(page, 'owner');
  await page.getByTestId('home-emergency').click();
  await expect(page.getByTestId('ec-title')).toBeVisible(); // STORY-133: straight to the card of the person Home shows
  await expect(page.getByTestId('ec-allergies')).toContainText('Saved for A');
  await page.getByTestId('ec-edit').click();
  await expect(page.getByTestId('ec-form')).toContainText('Saved for A');
  await context.setOffline(true);
  await expect(page.getByTestId('ec-offline')).toBeVisible();
  let failed = 0;
  await page.route('**/rest/v1/emergency_cards*', async (route) => {
    if (route.request().method() !== 'GET') return route.continue();
    failed++;
    await route.abort();
  });
  await context.setOffline(false);
  await expect.poll(() => failed, { message: 'the card was read again, and that read failed' }).toBeGreaterThan(0);
  await expect(page.getByTestId('ec-form')).toContainText('Saved for A');
  await page.unroute('**/rest/v1/emergency_cards*');
  await page.getByTestId('ec-save').click();
  await expect(page.getByTestId('ec-form')).toHaveCount(0);
  const rows = await db().rows(`select blood_group, array_to_string(allergies, ',') from public.emergency_cards where profile_id = '${a}';`);
  expect(rows).toEqual([['A+', 'Saved for A']]);
});

test('STORY-051 Save on a slow connection, Cancel, Edit: no form until the save is answered, and nothing recorded is lost (web)', async ({ page }) => {
  const fam = await seedFamily(db(), ['member']);
  const a = fam.owner.profileId;
  await db().exec(`insert into public.emergency_cards (profile_id, blood_group, allergies, conditions) values ('${a}', 'A+', '{"Saved for A"}', '{"Old condition"}');`);
  await signInAs(page, 'owner');
  await page.getByTestId('home-emergency').click();
  await expect(page.getByTestId('ec-title')).toBeVisible(); // STORY-133: straight to the card of the person Home shows
  await page.getByTestId('ec-edit').click();
  await page.getByTestId('ec-input-allergy').fill('From the slow save');
  await page.getByTestId('ec-add-allergy').click();
  let release = () => {};
  const held = new Promise<void>((r) => { release = r; });
  await page.route('**/rest/v1/emergency_cards*', async (route) => {
    if (route.request().method() === 'PATCH') await held;
    await route.continue();
  });
  await page.getByTestId('ec-save').click();
  await page.getByTestId('ec-cancel').click();
  await expect(page.getByTestId('ec-card').getByRole('status')).toBeVisible();
  await expect(page.getByTestId('ec-edit')).toHaveCount(0);
  release();
  await expect(page.getByTestId('ec-allergies')).toContainText('From the slow save');
  await page.getByTestId('ec-edit').click();
  await expect(page.getByTestId('ec-form')).toContainText('From the slow save');
  await page.getByTestId('ec-input-medicine').fill('One medicine');
  await page.getByTestId('ec-add-medicine').click();
  await page.getByTestId('ec-save').click();
  await expect(page.getByTestId('ec-medicines')).toContainText('One medicine');
  const rows = await db().rows(`select blood_group, array_to_string(allergies, ','), array_to_string(conditions, ','), array_to_string(medicines, ',') from public.emergency_cards where profile_id = '${a}';`);
  expect(rows).toEqual([['A+', 'Saved for A,From the slow save', 'Old condition', 'One medicine']]);
});
