// STORY-088 AC13 and AC14 (web): the two ways on from a refused deletion lead where they say, in Standard and in Calm. Before the fix both buttons ended on Calm Home,
// so a Calm owner could not delete the account without first changing to Standard. Needs local Supabase, the stand-in and the functions. Synthetic people only.
import { expect, test, type Page } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { OLD_DOB, addManagedAdult, seedFamily, signInAs, type Family } from './support/family.ts';
import { chooseLookSql } from './support/look.ts';

test.beforeEach(async () => { requireEnv(); test.setTimeout(90_000); });

/** The owner asks to delete the account; in Calm there are two checks, the second armed after a moment. */
async function askToDelete(page: Page, look: 'standard' | 'calm', fam: Family) {
  await db().exec(chooseLookSql(fam.owner.userId, look));
  await signInAs(page, 'owner');
  await page.evaluate(() => { history.pushState(null, '', '/settings/privacy/delete'); dispatchEvent(new PopStateEvent('popstate')); });
  await page.getByTestId('delete-start').click();
  await page.getByTestId('delete-confirm').click();
  if (look === 'calm') {
    const last = page.getByTestId('delete-confirm-last');
    await expect(last).not.toHaveAttribute('aria-disabled', 'true');
    await last.click();
  }
}

for (const look of ['standard', 'calm'] as const) {
  test(`STORY-088 AC13 (${look}) "Transfer ownership" on the delete screen opens "Transfer ownership" with the choice of a person (web)`, async ({ page }) => {
    const fam = await seedFamily(db(), ['member']);
    await askToDelete(page, look, fam);
    await page.getByTestId('delete-transfer').click();
    await expect(page.getByTestId('transfer-cta')).toBeVisible();
    await expect(page).toHaveURL(/\/family\/transfer$/);
    await expect(page.getByRole('radio')).toHaveCount(1);
  });

  test(`STORY-088 AC14 (${look}) "Go to Family" opens the Family list, and from it a person and "Withdraw consent" (web)`, async ({ page }) => {
    const fam = await seedFamily(db(), []);
    const nani = await addManagedAdult(db(), fam, { name: 'Nani Kept', dob: OLD_DOB, relationship: 'grandparent' });
    await askToDelete(page, look, fam);
    await page.getByTestId('delete-managed-open').click();
    await expect(page).toHaveURL(/\/family$/);
    await page.getByTestId(`family-person-${nani}`).click();
    if (look === 'standard') await page.getByTestId('family-open-person').click(); // the person stands beside the list; "More" opens their page (STORY-133)
    await expect(page.getByTestId('person-withdraw')).toBeVisible();
  });
}
