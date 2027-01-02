// STORY-110 acceptance (web, qa-lead): AC2, AC4, AC11 in full, the failed save, and AC12, AC15, AC16 (Standard and Calm) through the real server.
// Written from docs/stories/STORY-110.md and docs/design/contracts/STORY-110.md. Synthetic people only.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { OLDER_TEXT_VERSIONS, TEXT_VERSIONS } from '../support/seed.ts';
import { db, requireEnv } from './support/app.ts';
import { CHILD_DOB, OLD_DOB, addChild, addManagedAdult, beginSignIn, must, seedFamily, type Family, type Role } from './support/family.ts';
import { chooseLookSql } from './support/look.ts';

test.beforeEach(async () => { requireEnv(); test.setTimeout(120_000); });

/** A newer privacy text than the app holds, published before the app's own; removed after the test. */
const NEWER = 'privacy-ffffffff';
test.afterEach(async () => { await db().exec(`delete from public.consent_records where text_version = '${NEWER}'; delete from public.consent_text_versions where text_version = '${NEWER}';`); });

/** The account agreed to an earlier text, on an earlier day. */
const agreedEarlier = (userId: string) => db().exec(`update public.consent_records set granted_at = '2026-01-05T06:00:00Z', text_version = case kind when 'privacy_notice' then '${OLDER_TEXT_VERSIONS.privacy_notice}' else '${OLDER_TEXT_VERSIONS.family_visibility}' end where account_id = '${userId}' and kind in ('privacy_notice', 'family_visibility');`);
const agreements = async (userId: string) => db().rows(`select kind, text_version, method, (withdrawn_at is null) from public.consent_records where account_id = '${userId}' and kind in ('privacy_notice', 'family_visibility') order by kind, granted_at`);
const count = async (sql: string) => Number((await db().rows(sql))[0]![0]);
const deletionRequests = (userId: string) => count(`select count(*) from public.deletion_requests where account_id = '${userId}'`);

/** Signs in somebody who agreed earlier and stops on the first "agree again" screen. */
async function toAgainScreen(page: Page, fam: Family, role: Role, look: 'standard' | 'calm' = 'standard') {
  await agreedEarlier(must(fam, role).userId);
  await db().exec(chooseLookSql(must(fam, role).userId, look));
  await beginSignIn(page, role);
  await expect(page.getByTestId('consent-again-title')).toBeVisible();
}
/** The same, when the server has a text the page does not hold. */
async function toUpdateScreen(page: Page, fam: Family, role: Role, look: 'standard' | 'calm' = 'standard') {
  await db().exec(`insert into public.consent_text_versions (kind, text_version) values ('privacy_notice', '${NEWER}') on conflict do nothing;`);
  await db().exec(chooseLookSql(must(fam, role).userId, look));
  await beginSignIn(page, role);
  await expect(page.getByTestId('update-needed-title')).toBeVisible();
}
const SCREENS = [
  { screen: 'agree again', open: toAgainScreen, here: 'consent-again-title' },
  { screen: 'needs an update', open: toUpdateScreen, here: 'update-needed-title' },
] as const;

async function toCn3(page: Page) {
  await page.getByTestId('consent-next').click();
  await page.getByTestId('consent-understood').check();
  await page.getByTestId('consent-agree').click();
}
/** CN-7 to the end of the request, whichever look (Calm has a second check that arms after a moment). */
async function confirmDeletion(page: Page, look: 'standard' | 'calm') {
  await page.getByTestId('delete-start').click();
  await page.getByTestId('delete-confirm').click();
  if (look === 'calm') {
    const last = page.getByTestId('delete-confirm-last');
    await expect(last).not.toHaveAttribute('aria-disabled', 'true');
    await last.click();
  }
}
const height = async (l: Locator) => (await l.boundingBox())!.height;
const fontSize = (l: Locator) => l.evaluate((el) => getComputedStyle(el).fontSize);
/** "Delete my account" on the screen, then asking to delete: the delete screen explains first, and the server's refusal comes after the confirmation (AC15, AC16; STORY-088 AC10). Nothing is requested. */
async function askToDelete(page: Page, look: 'standard' | 'calm', owner: string) {
  await page.getByTestId('consent-again-delete').click();
  await confirmDeletion(page, look);
  await expect(page.getByTestId('delete-start')).toHaveCount(0);
  await expect(page.getByTestId(/^delete-(transfer|managed-open)$/)).toBeVisible();
  expect(await deletionRequests(owner)).toBe(0);
}
/** Nothing of the rest of the app can be reached from this screen. */
async function nothingElse(page: Page) {
  await expect(page.getByRole('navigation')).toHaveCount(0);
  await expect(page.getByTestId('home-title')).toHaveCount(0);
}

// -------------------------------------------------------------------------------------------------------------- AC2, AC4, AC11, save failed
test('STORY-110 AC2 AC3 one new record per changed text, at the current version, with method "button"; the first ones stay (web)', async ({ page }) => {
  const fam = await seedFamily(db(), ['member']);
  const id = must(fam, 'member').userId;
  await toAgainScreen(page, fam, 'member');
  await toCn3(page);
  await page.getByTestId('consent-next').click();
  await expect(page.getByTestId('home-title')).toBeVisible();
  const rows = await agreements(id);
  for (const kind of ['family_visibility', 'privacy_notice'] as const) {
    const mine = rows.filter((r) => r[0] === kind);
    expect(mine.map((r) => r[1]), kind).toEqual([OLDER_TEXT_VERSIONS[kind], TEXT_VERSIONS[kind]]);
    expect(mine[1]![2], kind).toBe('button');
    expect(mine[1]![3], `${kind} is live`).toBe('t');
  }
});

test('STORY-110 AC4 every screen says "Not now", never "No, do not join", and after it the member is asked again (web)', async ({ page }) => {
  const fam = await seedFamily(db(), ['member']);
  const id = must(fam, 'member').userId;
  await toAgainScreen(page, fam, 'member');
  const before = await agreements(id);
  for (const n of [1, 2, 3]) {
    await expect(page.getByTestId('consent-step')).toHaveText(`Step ${n} of 3`);
    await expect(page.getByTestId('consent-not-now')).toHaveText('Not now');
    await expect(page.getByText('No, do not join')).toHaveCount(0);
    if (n === 1) await page.getByTestId('consent-next').click();
    if (n === 2) { await page.getByTestId('consent-understood').check(); await page.getByTestId('consent-agree').click(); }
  }
  await page.getByTestId('consent-not-now').click();
  await expect(page.getByTestId('signin-google')).toBeVisible();
  expect(await agreements(id)).toEqual(before);
  await page.getByTestId('signin-google').click(); // beginSignIn would install the stand-in a second time on this page, which Playwright refuses
  await expect(page.getByTestId('consent-again-title')).toBeVisible();
});

test('STORY-110 AC11 after agreeing again, "Your privacy" shows the new date and not the first one (web)', async ({ page }) => {
  const fam = await seedFamily(db(), ['member']);
  await toAgainScreen(page, fam, 'member');
  await toCn3(page);
  await page.getByTestId('consent-next').click();
  await expect(page.getByTestId('home-title')).toBeVisible();
  await page.evaluate(() => { history.pushState(null, '', '/settings/privacy'); dispatchEvent(new PopStateEvent('popstate')); });
  const line = page.getByTestId('consent-agreed');
  await expect(line).toHaveText(/^You agreed to the privacy policy on \d{1,2} \w{3} \d{4}\.$/);
  await expect(line).not.toContainText(OLDER_TEXT_VERSIONS.privacy_notice);
  await expect(line).not.toContainText('Jan 2026');
});

test('STORY-110 a save that fails says so, keeps the screen and records nothing; the next try works (web)', async ({ page }) => {
  const fam = await seedFamily(db(), ['member']);
  const id = must(fam, 'member').userId;
  await toAgainScreen(page, fam, 'member');
  await toCn3(page);
  const before = await agreements(id);
  await page.route('**/rest/v1/rpc/record_my_consent_again', (route) => (route.request().method() === 'POST' ? route.fulfill({ status: 500, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{}' }) : route.fallback()));
  await page.getByTestId('consent-next').click();
  await expect(page.getByTestId('consent-again-error')).toHaveText('We could not save your answer. Try again.');
  await expect(page.getByTestId('consent-step')).toHaveText('Step 3 of 3');
  expect(await agreements(id)).toEqual(before);
  await page.unroute('**/rest/v1/rpc/record_my_consent_again');
  await page.getByTestId('consent-next').click();
  await expect(page.getByTestId('home-title')).toBeVisible();
});

// ------------------------------------------------------------------------------------------------------------------------------------- AC12
for (const { screen, open, here } of SCREENS) {
  test(`STORY-110 AC12 "${screen}": Download my data works before agreeing and comes back to the same screen (web)`, async ({ page }) => {
    const fam = await seedFamily(db(), ['member']);
    const id = must(fam, 'member').userId;
    await open(page, fam, 'member');
    const before = await agreements(id);
    await expect(page.getByTestId('consent-again-data')).toHaveText('Your data');
    await expect(page.getByTestId('consent-again-download')).toHaveText('Download my data');
    await expect(page.getByTestId('consent-again-delete')).toHaveText('Delete my account');
    await page.getByTestId('consent-again-download').click();
    await expect(page.getByTestId('export-screen')).toBeVisible();
    const download = page.waitForEvent('download', { timeout: 60_000 });
    await page.getByTestId('export-start').click();
    expect((await download).suggestedFilename()).toMatch(/^fhr-my-data-\d{4}-\d{2}-\d{2}\.zip$/);
    await page.getByTestId('export-finish').click();
    await expect(page.getByTestId(here)).toBeVisible();
    await expect(page.getByTestId('consent-again-download')).toBeFocused();
    expect(await agreements(id)).toEqual(before);
  });

  test(`STORY-110 AC12 "${screen}": "Keep my account" on the delete screen comes back; deleting works without agreeing (web)`, async ({ page }) => {
    const fam = await seedFamily(db(), ['member']);
    const id = must(fam, 'member').userId;
    await open(page, fam, 'member');
    const before = await agreements(id);
    await page.getByTestId('consent-again-delete').click();
    await page.getByTestId('delete-keep').click();
    await expect(page.getByTestId(here)).toBeVisible();
    await expect(page.getByTestId('consent-again-delete')).toBeFocused();
    expect(await agreements(id)).toEqual(before);
    expect(await deletionRequests(id)).toBe(0);
    await page.getByTestId('consent-again-delete').click();
    await confirmDeletion(page, 'standard');
    await expect.poll(() => deletionRequests(id)).toBe(1);
    expect(await count(`select count(*) from public.consent_records where account_id = '${id}' and text_version = '${TEXT_VERSIONS.privacy_notice}' and granted_at > '2026-02-01' and kind = 'privacy_notice' and withdrawn_at is null`), 'nothing new was agreed').toBe(0);
  });
}

test('STORY-110 AC12 from step 2 the way back keeps the step and empties the tick; offline the rows and the main button are off (web)', async ({ page, context }) => {
  const fam = await seedFamily(db(), ['member']);
  await toAgainScreen(page, fam, 'member');
  await page.getByTestId('consent-next').click();
  await page.getByTestId('consent-understood').check();
  await page.getByTestId('consent-again-delete').click();
  await page.getByTestId('delete-keep').click();
  await expect(page.getByTestId('consent-step')).toHaveText('Step 2 of 3');
  await expect(page.getByTestId('consent-understood')).not.toBeChecked();
  await page.getByTestId('consent-understood').check();
  await page.getByTestId('consent-agree').click();
  await context.setOffline(true);
  for (const id of ['consent-next', 'consent-again-download', 'consent-again-delete']) await expect(page.getByTestId(id), id).toHaveAttribute('aria-disabled', 'true');
  await expect(page.getByText('Needs a connection').first()).toBeVisible();
  await expect(page.getByTestId('consent-not-now')).not.toHaveAttribute('aria-disabled', 'true');
  await context.setOffline(false);
});

// ------------------------------------------------------------------------------------------------------------------------------- AC15, AC16
for (const look of ['standard', 'calm'] as const) {
  for (const { screen, open, here } of SCREENS) {
    test(`STORY-110 AC15 (${look}) "${screen}": an owner transfers without agreeing, is told who the owner is now, and can delete (web)`, async ({ page }) => {
      const fam = await seedFamily(db(), ['member']);
      const owner = must(fam, 'owner').userId;
      await open(page, fam, 'owner', look);
      const before = await agreements(owner);
      await askToDelete(page, look, owner);
      await expect(page.getByText('You are the owner. Transfer ownership first.')).toBeVisible();
      await page.getByTestId('delete-transfer').click();
      await expect(page.getByTestId('transfer-cta')).toBeVisible();
      await nothingElse(page);
      if (look === 'calm') {
        expect(await fontSize(page.getByRole('heading', { level: 1 }))).toBe('36px');
        expect(await height(page.getByTestId('transfer-cta'))).toBeGreaterThanOrEqual(64);
        expect(await height(page.locator('[data-testid^="transfer-option-"]').first())).toBeGreaterThanOrEqual(80);
      }
      // Back without a transfer: the same screen, focus on the row that was pressed, nothing changed.
      await page.getByRole('button', { name: 'Back' }).click();
      await expect(page.getByTestId(here)).toBeVisible();
      await expect(page.getByTestId('consent-again-delete')).toBeFocused();
      await expect(page.getByTestId('consent-again-can-delete')).toHaveCount(0);

      await askToDelete(page, look, owner);
      await expect(page.getByText('You are the owner. Transfer ownership first.')).toBeVisible();
      await page.getByTestId('delete-transfer').click();
      await page.locator('[data-testid^="transfer-option-"]').first().check();
      await page.getByTestId('transfer-cta').click();
      await page.getByTestId('transfer-confirm-yes').click();
      await expect(page.getByTestId(here)).toBeVisible();
      await expect(page.getByTestId('consent-again-can-delete')).toHaveText(`${must(fam, 'member').name} is now the owner. You can delete your account now.`);
      await expect(page.getByTestId('consent-again-delete')).toBeFocused();
      expect((await db().rows(`select role from public.memberships where account_id = '${owner}'`))[0]![0]).toBe('caregiver');
      expect(await agreements(owner)).toEqual(before);
      await page.getByTestId('consent-again-delete').click();
      await confirmDeletion(page, look);
      await expect.poll(() => deletionRequests(owner)).toBe(1);
    });
  }

  test(`STORY-110 AC16 (${look}) an owner who looks after people deals with each of them without agreeing, then can delete (web)`, async ({ page }) => {
    const fam = await seedFamily(db(), []);
    const owner = must(fam, 'owner').userId;
    const nani = await addManagedAdult(db(), fam, { name: 'Nani Kept', dob: OLD_DOB, relationship: 'grandparent' });
    const kid = await addChild(db(), fam, { name: 'Kiran Kept', dob: CHILD_DOB() });
    await toAgainScreen(page, fam, 'owner', look);
    const before = await agreements(owner);
    await askToDelete(page, look, owner);
    await expect(page.getByTestId('delete-managed')).toBeVisible();
    await page.getByTestId('delete-managed-open').click();
    await expect(page.getByTestId('held-title')).toHaveText('Family');
    await expect(page.getByTestId('held-title')).toBeFocused();
    await expect(page.getByTestId('held-body')).toHaveText('You look after these people. Choose each one, then hand them over or withdraw consent.');
    await nothingElse(page);
    for (const id of ['family-add', 'family-invite', 'family-roles']) await expect(page.getByTestId(id), id).toHaveCount(0);
    await expect(page.locator('[data-testid^="held-row-"]')).toHaveCount(2);
    await expect(page.getByTestId('held-can-delete')).toHaveCount(0);
    if (look === 'calm') {
      expect(await fontSize(page.getByTestId('held-title'))).toBe('36px');
      expect(await height(page.getByTestId(`held-row-${nani}`))).toBeGreaterThanOrEqual(80);
      expect(await height(page.getByTestId('held-back'))).toBeGreaterThanOrEqual(64);
    }

    const withdraw = async (id: string) => {
      await page.getByTestId(`held-row-${id}`).click();
      await page.getByTestId('held-withdraw').click();
      await page.getByTestId('withdraw-confirm').click();
      await page.getByRole('button', { name: 'OK' }).click();
      await expect(page.getByTestId(`held-withdrawn-${id}`)).toContainText('Being deleted');
      await expect(page.getByTestId(`held-undo-until-${id}`)).toContainText('Consent withdrawn. You can undo this until');
    };
    await withdraw(nani);
    await expect(page.getByTestId(`held-undo-${nani}`)).toHaveAccessibleName('Undo withdrawal, Nani Kept');
    await expect(page.getByTestId('held-can-delete')).toHaveCount(0);
    await withdraw(kid);
    await expect(page.getByTestId('held-can-delete')).toHaveText('You can delete your account now.');
    await expect(page.getByTestId('held-undo-first')).toHaveText('If you made a mistake, undo it before you leave this page. After that, you can undo only when you have agreed.');
    if (look === 'calm') expect(await height(page.getByTestId('held-done'))).toBeGreaterThanOrEqual(64);

    await page.getByTestId('held-done').click();
    await expect(page.getByTestId('consent-again-title')).toBeVisible();
    await expect(page.getByTestId('consent-again-delete')).toBeFocused();
    await expect(page.getByTestId('consent-again-can-delete')).toHaveText('You can delete your account now.');
    expect(await agreements(owner)).toEqual(before);
    await page.getByTestId('consent-again-delete').click();
    await confirmDeletion(page, look);
    await expect.poll(() => deletionRequests(owner)).toBe(1);
  });
}

test('STORY-110 AC16 a child not approved yet can only be declined; an adult can be handed over; from "needs an update" there is no undo (web)', async ({ page }) => {
  const fam = await seedFamily(db(), []);
  const nani = await addManagedAdult(db(), fam, { name: 'Nani Kept', dob: OLD_DOB, relationship: 'grandparent' });
  const waiting = await addChild(db(), fam, { name: 'Wani Waiting', dob: CHILD_DOB(), approved: false });
  await toUpdateScreen(page, fam, 'owner');
  await askToDelete(page, 'standard', fam.owner.userId);
  await expect(page.getByTestId('delete-managed')).toBeVisible();
  await page.getByTestId('delete-managed-open').click();
  await expect(page.getByTestId(`held-waiting-${waiting}`)).toHaveText('Waiting for the owner to approve');

  await page.getByTestId(`held-row-${waiting}`).click();
  await expect(page.getByTestId('held-decline')).toHaveText('Decline');
  await expect(page.getByTestId('held-withdraw')).toHaveCount(0);
  await page.getByTestId('held-decline').click();
  await page.getByTestId('approval-confirm-yes').click();
  await expect.poll(() => count(`select count(*) from public.profiles where id = '${waiting}'`)).toBe(0);
  await expect(page.getByTestId(`held-row-${nani}`)).toBeVisible();
  await expect(page.getByTestId(`held-row-${waiting}`)).toHaveCount(0);

  await page.getByTestId(`held-row-${nani}`).click();
  await expect(page.getByTestId('held-invite')).toHaveText('Invite Nani Kept to join');
  await expect(page.getByTestId('held-invite-help')).toBeVisible();
  await page.getByTestId('held-withdraw').click();
  await page.getByTestId('withdraw-confirm').click();
  await page.getByRole('button', { name: 'OK' }).click();
  await expect(page.getByTestId(`held-withdrawn-${nani}`)).toBeVisible();
  await expect(page.getByTestId(`held-undo-${nani}`)).toHaveCount(0);
  await expect(page.getByTestId(`held-undo-update-${nani}`)).toHaveText('To undo it, load the page again first.');
  await expect(page.getByTestId('held-undo-first')).toHaveCount(0);
  await page.getByTestId('held-done').click();
  await expect(page.getByTestId('update-needed-title')).toBeVisible();
  await expect(page.getByTestId('consent-again-can-delete')).toHaveText('You can delete your account now.');
});
