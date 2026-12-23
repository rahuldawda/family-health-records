// STORY-110 AC11, AC12, AC17 (web): every consent step, and every screen opened from "Agree again", starts at its title; a return to a row or a name shows that row or name.
// A phone screen (360x640): the pages are longer than it, so the place of the scroll matters. Synthetic people only.
import { expect, test, type Page } from '@playwright/test';
import { OLDER_TEXT_VERSIONS } from '../support/seed.ts';
import { freshFamily, newInvite } from '../support/flow.ts';
import { db, installStandIn, inviteUrl, requireEnv, setIdentity } from './support/app.ts';
import { OLD_DOB, addManagedAdult, beginSignIn, must, seedFamily } from './support/family.ts';
import { chooseLookSql } from './support/look.ts';

test.use({ viewport: { width: 360, height: 640 } });
test.beforeEach(() => { requireEnv(); test.setTimeout(120_000); });

/** The page is at its top and its h1 has the focus. */
async function atTitle(page: Page, words: string | RegExp) {
  const title = page.locator('h1');
  await expect(title).toContainText(words);
  await expect(title).toBeFocused();
  await expect(title).toBeInViewport();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
}
/** Presses a button at the end of the page, as a person does after reading to it. */
async function fromTheEnd(page: Page, testId: string) {
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.getByTestId(testId).click();
}
async function tickAndAgree(page: Page) {
  await page.getByTestId('consent-understood').check();
  await fromTheEnd(page, 'consent-agree');
}

test('STORY-110 AC11 each step of the first-join consent opens at its title, "Back" included (web)', async ({ page }) => {
  await freshFamily(db());
  const token = await newInvite(db());
  await setIdentity('sister');
  await installStandIn(page);
  await page.goto(inviteUrl(token));
  await page.getByTestId('invite-join').click();
  await atTitle(page, /./);
  await fromTheEnd(page, 'consent-next');
  await atTitle(page, /family/i);
  await tickAndAgree(page);
  await atTitle(page, /./);
  await fromTheEnd(page, 'consent-next');
  await atTitle(page, /./);
  await fromTheEnd(page, 'consent-back');
  await atTitle(page, /./);
  await fromTheEnd(page, 'consent-back');
  await atTitle(page, /family/i);
});

test('STORY-110 AC12 AC17 agreeing again: each step and each screen opened from it starts at its title; a return shows the row or the name (web)', async ({ page }) => {
  const fam = await seedFamily(db(), []);
  const owner = must(fam, 'owner').userId;
  const nani = await addManagedAdult(db(), fam, { name: 'Nani', dob: OLD_DOB, by: 'owner' });
  await db().exec(`update public.consent_records set granted_at = '2026-01-05T06:00:00Z', text_version = case kind when 'privacy_notice' then '${OLDER_TEXT_VERSIONS.privacy_notice}' else '${OLDER_TEXT_VERSIONS.family_visibility}' end where account_id = '${owner}' and kind in ('privacy_notice', 'family_visibility')`);
  await db().exec(chooseLookSql(owner, 'standard'));
  await beginSignIn(page, 'owner');
  await atTitle(page, /changed/i);

  await fromTheEnd(page, 'consent-next');
  await atTitle(page, /family/i);
  await tickAndAgree(page);
  await atTitle(page, /./);
  await fromTheEnd(page, 'consent-back');
  await atTitle(page, /family/i);
  await fromTheEnd(page, 'consent-back');
  await atTitle(page, /changed/i);

  await fromTheEnd(page, 'consent-again-download');
  await atTitle(page, /./);
  await page.getByTestId('export-back').click();
  await expect(page.getByTestId('consent-again-download')).toBeFocused();
  await expect(page.getByTestId('consent-again-download')).toBeInViewport();

  await fromTheEnd(page, 'consent-again-delete');
  await atTitle(page, /./);
  await fromTheEnd(page, 'delete-start');
  await page.getByTestId('delete-confirm').click();
  await fromTheEnd(page, 'delete-managed-open');
  await atTitle(page, /./);
  await page.getByTestId(`held-row-${nani}`).click();
  await atTitle(page, 'Nani');
  await page.getByTestId('held-withdraw').click();
  await page.getByTestId('withdraw-confirm').click();
  await page.getByTestId('withdraw-ok').click();
  const name = page.locator(`#held-name-${nani}`);
  await expect(name).toBeFocused();
  await expect(name).toBeInViewport();
});

test('STORY-110 AC1 the page view of a report cannot be used to walk past "Agree again" (web)', async ({ page }) => {
  const fam = await seedFamily(db(), []);
  const owner = must(fam, 'owner').userId;
  await db().exec(`update public.consent_records set granted_at = '2026-01-05T06:00:00Z', text_version = case kind when 'privacy_notice' then '${OLDER_TEXT_VERSIONS.privacy_notice}' else '${OLDER_TEXT_VERSIONS.family_visibility}' end where account_id = '${owner}' and kind in ('privacy_notice', 'family_visibility')`);
  await db().exec(chooseLookSql(owner, 'standard'));
  await beginSignIn(page, 'owner');
  await expect(page.getByTestId('consent-again-title')).toBeVisible();
  for (const path of ['/reports/00000000-0000-4000-8000-000000000001/page/1', '/reports/00000000-0000-4000-8000-000000000001', '/reports', '/trends']) {
    await page.evaluate((to) => { history.pushState(null, '', to); window.dispatchEvent(new PopStateEvent('popstate')); }, path);
    await expect(page, path).toHaveURL(new RegExp(`${path}$`));
    await expect(page.getByTestId('consent-again-title'), path).toBeVisible();
    await expect(page.getByRole('navigation'), path).toHaveCount(0);
  }
});
