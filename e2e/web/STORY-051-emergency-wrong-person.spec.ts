// STORY-051: what is typed on one person's emergency card never reaches another person's form or card. Edit A, browser Back, open B. Needs local Supabase. Synthetic people only.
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
  await page.getByTestId(`ec-person-${a}`).click();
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
  await page.getByTestId(`ec-person-${b}`).click();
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
  await page.getByTestId(`ec-person-${a}`).click();
  await page.getByTestId('ec-edit').click();
  await expect(heading).toHaveText(nameOfA);
  await expect(page.locator('body')).toContainText('Typed for A');
  await expect(page.getByTestId('ec-input-condition')).toHaveValue('Not added yet for A');
});
