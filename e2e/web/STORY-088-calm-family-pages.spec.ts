// STORY-088 AC13 AC14 with design contract STORY-110 3c (web): a person who chose Calm gets Calm sizes on the Family pages reached from "Delete my account", and "Back" on the
// Family list returns to the delete screen. Synthetic people only.
import { expect, test, type Locator } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { OLD_DOB, addManagedAdult, seedFamily, signInAs } from './support/family.ts';
import { chooseLookSql } from './support/look.ts';

test.beforeEach(async () => { requireEnv(); test.setTimeout(90_000); });

const fontSize = (l: Locator) => l.evaluate((e) => getComputedStyle(e).fontSize);
const height = async (l: Locator) => Math.round((await l.boundingBox())!.height);

test('STORY-088 AC14 (calm) the Family list from the delete screen is in the Calm sizes, and "Back" returns to the delete screen (web)', async ({ page }) => {
  const fam = await seedFamily(db(), []);
  const nani = await addManagedAdult(db(), fam, { name: 'Nani Kept', dob: OLD_DOB, relationship: 'grandparent' });
  await db().exec(chooseLookSql(fam.owner.userId, 'calm'));
  await signInAs(page, 'owner');
  await page.evaluate(() => { history.pushState(null, '', '/settings/privacy/delete'); dispatchEvent(new PopStateEvent('popstate')); });
  await page.getByTestId('delete-start').click();
  await page.getByTestId('delete-confirm').click();
  const last = page.getByTestId('delete-confirm-last');
  await expect(last).not.toHaveAttribute('aria-disabled', 'true');
  await last.click();
  await page.getByTestId('delete-managed-open').click();

  const row = page.getByTestId(`family-person-${nani}`);
  await expect(row).toBeVisible();
  expect(await height(row)).toBeGreaterThanOrEqual(80);
  expect(await fontSize(row.locator('strong'))).toBe('26px');
  expect(await fontSize(row.locator('.chip').first())).toBe('20px');
  expect(await fontSize(page.getByTestId('family-title'))).toBe('36px');
  expect(await height(page.getByTestId('family-add'))).toBeGreaterThanOrEqual(64);
  const back = page.getByRole('button', { name: 'Back' });
  expect(await height(back)).toBeGreaterThanOrEqual(64);
  await back.click();
  await expect(page).toHaveURL(/\/settings\/privacy\/delete$/);
  await expect(page.getByTestId('delete-start')).toBeVisible();
});
