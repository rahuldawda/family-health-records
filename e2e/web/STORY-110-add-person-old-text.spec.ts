// STORY-110 design contract 2a (web): `create-profile` answers consent_outdated because this page shows an older consent text. The page says that nothing was saved and offers to
// load again; it never offers "Try again". The server's refusal is faked at the network, as a newer published text cannot be created while the shared stack runs. Synthetic people only.
import { expect, test, type Locator } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { OLD_DOB, seedFamily, signInAs, typeDate, typed } from './support/family.ts';
import { chooseLookSql } from './support/look.ts';

test.beforeEach(async () => { requireEnv(); test.setTimeout(90_000); });

const NAME = 'Ajji Newtext';
const fontSize = (l: Locator) => l.evaluate((e) => getComputedStyle(e).fontSize);

for (const look of ['standard', 'calm'] as const) {
  test(`STORY-110 2a (${look}) a refused consent text: nothing was saved, load the page again, "Back" goes to the Family list (web)`, async ({ page }) => {
    const fam = await seedFamily(db(), []);
    if (look === 'calm') await db().exec(chooseLookSql(fam.owner.userId, 'calm'));
    await signInAs(page, 'owner');
    await page.route('**/functions/v1/create-profile', (r) => r.request().method() === 'OPTIONS' ? r.continue() : r.fulfill({ status: 400, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ error: 'consent_outdated' }) }));
    await page.evaluate(() => { history.pushState(null, '', '/family'); dispatchEvent(new PopStateEvent('popstate')); });
    await page.getByTestId('family-add').click();
    await page.getByTestId('add-name').fill(NAME);
    await typeDate(page, 'add', typed(OLD_DOB));
    await page.getByTestId('add-relationship').selectOption({ label: 'Parent' });
    await page.getByTestId('add-continue').click();
    await page.getByTestId('agree-capacity').click();
    await page.getByTestId('agree-agreed').click();
    await page.getByTestId('agree-method-oral').click();
    await page.getByTestId('agree-save').click();

    const title = page.getByTestId('update-needed-title');
    await expect(title).toHaveText('This page needs an update');
    await expect(title).toBeFocused();
    await expect(page.getByTestId('update-needed-not-saved')).toHaveText(`Nothing was saved. ${NAME} was not added.`);
    await expect(page.getByTestId('update-needed-body')).toHaveText(`We changed the consent text for adding a person. This page does not have the new text. Load the page again, then add ${NAME} again.`);
    await expect(page.getByTestId('update-needed-get')).toHaveText('Load the page again');
    await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
    await expect(page.getByTestId('update-needed-help')).toHaveCount(0); // the owner
    if (look === 'calm') {
      expect(await fontSize(title)).toBe('36px');
      for (const id of ['update-needed-get', 'update-needed-back']) expect((await page.getByTestId(id).boundingBox())!.height, id).toBeGreaterThanOrEqual(64);
    }
    await page.getByTestId('update-needed-back').click();
    await expect(page).toHaveURL(/\/family$/);
    await expect(page.getByTestId('family-add')).toBeVisible();
    await expect(page.getByTestId('add-name')).toHaveCount(0);
  });
}
