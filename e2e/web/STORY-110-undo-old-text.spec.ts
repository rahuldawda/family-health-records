// STORY-110 AC16 / STORY-101 AC10 (web): the server takes an undo only with the current consent text. A page holding an older text is told it needs an update, and the
// withdrawal stands. The server's refusal is stood in for. Synthetic people only.
import { expect, test } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { OLD_DOB, addManagedAdult, seedFamily, signInAs } from './support/family.ts';

test.beforeEach(async () => { requireEnv(); });

test('STORY-110 AC16 an undo refused because the page holds an older text says the page needs an update, and the withdrawal stands (web)', async ({ page }) => {
  const fam = await seedFamily(db(), []);
  const nani = await addManagedAdult(db(), fam, { name: 'Nani Older', dob: OLD_DOB, relationship: 'grandparent' });
  const sent: Array<{ text_version?: string }> = [];
  await page.route('**/functions/v1/undo-consent-withdrawal', (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    sent.push(route.request().postDataJSON() as { text_version?: string });
    return route.fulfill({ status: 409, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ error: 'consent_outdated' }) });
  });
  await signInAs(page, 'owner');
  await page.evaluate((id) => { history.pushState(null, '', `/family/person/${id}`); dispatchEvent(new PopStateEvent('popstate')); }, nani);
  await page.getByTestId('person-withdraw').click();
  await page.getByTestId('withdraw-confirm').click();
  await page.getByRole('button', { name: 'OK' }).click();
  await page.getByTestId('person-undo').click();
  await page.getByTestId('agree-capacity').check();
  await page.getByTestId('agree-agreed').check();
  await page.getByTestId('agree-method-oral').check();
  await page.getByTestId('agree-save').click();
  await expect(page.getByTestId('update-needed-title')).toHaveText('This page needs an update');
  await expect(page.getByTestId('undo-notice')).toHaveText('Nothing was changed. The withdrawal stands.');
  await expect(page.getByTestId('update-needed-get')).toHaveText('Load the page again');
  expect(sent).toHaveLength(1);
  expect(sent[0]!.text_version).toMatch(/^managed-[0-9a-f]{8}$/);
});
