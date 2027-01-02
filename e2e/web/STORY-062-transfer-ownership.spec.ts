// STORY-062 on the web (web-qa): the owner's People and roles screen, the role dialog (no Owner offered, applies at once) and the transfer of ownership
// with one explicit confirm that names the new owner. Cells 1 (owner changes a role), 8 and 12 (transfer, audit) through the browser; the owner rows are
// hidden from everyone else and a stale link to them says "Only the owner can do this". Error and empty states, and a keyboard-only transfer.
// Synthetic people only. Needs local Supabase and the stand-in.
import { expect, test, type Page } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import {
  OLD_DOB, WHO, addManagedAdult, failWrites, must, newSessionAs, openFamily, seedFamily, signInAs, tabTo, addressOf, type Family,
} from './support/family.ts';

let fam: Family;
test.beforeEach(async () => { requireEnv(); fam = await seedFamily(db(), ['caregiver', 'member', 'viewer']); });

const roleOf = async (userId: string) => (await db().rows(`select role from public.memberships where account_id = '${userId}'`))[0]![0];
const owners = async () => (await db().rows(`select account_id from public.memberships where role = 'owner'`)).map((r) => r[0]);
const memberRow = (page: Page, name: string) => page.locator('[data-testid^="roles-member-"]').filter({ hasText: name });
async function toRoles(page: Page) {
  await openFamily(page);
  await page.getByTestId('family-roles').click();
  await expect(page.getByTestId('roles-title')).toBeVisible();
}
async function toTransfer(page: Page) {
  await toRoles(page);
  await page.getByTestId('roles-transfer').click();
  await expect(page.locator('[data-testid^="transfer-option-"]').first()).toBeVisible();
}

test.describe('STORY-062 roles and ownership (web)', () => {
  test('STORY-062 cell 1 the owner lists the members with their roles, opens the role dialog (Caregiver, Member, Viewer; never Owner) and a choice applies at once', async ({ page }) => {
    await addManagedAdult(db(), fam, { name: 'Zed Elder', dob: OLD_DOB });
    await signInAs(page, 'owner');
    await toRoles(page);
    await expect(page.locator('[data-testid^="roles-member-"]')).toHaveCount(3);
    await expect(memberRow(page, WHO.member.name)).toContainText('Member');
    await expect(memberRow(page, WHO.caregiver.name)).toContainText('Caregiver');
    await expect(memberRow(page, WHO.viewer.name)).toContainText('Viewer');
    await expect(page.getByText('Zed Elder'), 'a person with no sign-in has no role to change').toHaveCount(0);
    const ownerRow = page.locator('[data-testid^="roles-owner-"]');
    await expect(ownerRow).toHaveCount(1);
    await expect(ownerRow).toContainText(WHO.owner.name);
    await expect(ownerRow.locator('button, a, [role="button"], [tabindex="0"]'), 'the owner row has no control').toHaveCount(0);

    await memberRow(page, WHO.member.name).click();
    await expect(page.getByTestId('role-sheet-title')).toHaveText(`Role for ${WHO.member.name}`);
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.getByRole('radio')).toHaveCount(3);
    await expect(page.getByTestId('role-option-owner')).toHaveCount(0);
    await expect(page.getByRole('radio', { name: /owner/i })).toHaveCount(0);
    await expect(page.getByTestId('role-option-member')).toBeChecked();
    await expect(page.getByRole('button', { name: /^save/i }), 'no Save button: it applies at once').toHaveCount(0);
    const brother = must(fam, 'member');
    await page.getByTestId('role-option-viewer').click();
    await expect.poll(() => roleOf(brother.userId)).toBe('viewer');
    await expect(page.getByText(`${WHO.member.name} is now a Viewer`)).toBeVisible();
    // the log holds ids and words only (STORY-070 AC12)
    expect(await db().rows(`select action, old_role, new_role, actor_account_id = '${fam.owner.userId}', target_account_id = '${brother.userId}', profile_id is null, invite_id is null from public.activity_log where action = 'role_change'`))
      .toEqual([['role_change', 'member', 'viewer', 't', 't', 't', 't']]);
  });

  test('STORY-062 cell 1 the new role takes effect for that person: a caregiver made a viewer loses "Add a person" and keeps "Leave the family"', async ({ page, browser, baseURL }) => {
    await signInAs(page, 'owner');
    await toRoles(page);
    await memberRow(page, WHO.caregiver.name).click();
    await expect(page.getByTestId('role-option-caregiver')).toBeChecked();
    await page.getByTestId('role-option-viewer').click();
    await expect.poll(() => roleOf(must(fam, 'caregiver').userId)).toBe('viewer');
    const sita = await newSessionAs(browser, baseURL, 'caregiver');
    await openFamily(sita);
    await expect(sita.getByTestId('family-add')).toHaveCount(0);
    await expect(sita.getByTestId('family-leave')).toBeVisible();
    await sita.context().close();
  });

  for (const role of ['caregiver', 'member', 'viewer'] as const) {
    test(`STORY-062 permissions: a ${role} has no People and roles row, and a stale link to the owner screens says "Only the owner can do this"`, async ({ page, browser, baseURL }) => {
      const owner = await newSessionAs(browser, baseURL, 'owner');
      await openFamily(owner);
      const familyPath = new URL(owner.url()).pathname;
      await owner.getByTestId('family-roles').click();
      await expect(owner.getByTestId('roles-title')).toBeVisible();
      const rolesPath = addressOf(owner, familyPath);
      await owner.getByTestId('roles-transfer').click();
      await expect(owner.locator('[data-testid^="transfer-option-"]').first()).toBeVisible();
      const transferPath = addressOf(owner, rolesPath);
      await owner.context().close();

      await signInAs(page, role);
      await openFamily(page);
      for (const id of ['family-invite', 'family-roles', 'family-requests']) await expect(page.getByTestId(id), id).toHaveCount(0);
      for (const path of [rolesPath, transferPath]) {
        await page.goto(path);
        await expect(page.getByTestId('owner-only')).toHaveText('Only the owner can do this');
        await expect(page.locator('[data-testid^="roles-member-"], [data-testid^="transfer-option-"]')).toHaveCount(0);
        await page.getByTestId('owner-only-back').click();
        await expect(page.getByTestId('family-title')).toBeVisible();
      }
      expect(await owners()).toEqual([fam.owner.userId]);
    });
  }

  test('STORY-062 cells 8 and 12 transfer: choose a person, read who becomes what, confirm naming the new owner; roles swap, one owner remains, two role_change entries, and the screens follow', async ({ page, browser, baseURL }) => {
    await addManagedAdult(db(), fam, { name: 'Zed Elder', dob: OLD_DOB });
    await signInAs(page, 'owner');
    await toTransfer(page);
    const options = page.locator('[data-testid^="transfer-option-"]');
    await expect(options, 'only people with a sign-in, not the owner, not managed people').toHaveCount(3);
    await expect(page.getByText('Zed Elder')).toHaveCount(0);
    await expect(page.getByTestId('transfer-reason')).toHaveCount(0);
    await page.getByTestId('transfer-cta').click();
    await expect(page.getByTestId('transfer-reason')).toHaveText('Choose a person first');
    await expect(options.first(), 'the focus is on the first person').toBeFocused();
    await expect(page.getByTestId('transfer-body')).toHaveCount(0);
    await options.filter({ hasText: WHO.caregiver.name }).click();
    await expect(page.getByTestId('transfer-body')).toHaveText(`${WHO.caregiver.name} will control the whole family. You will become a Caregiver.`);
    await expect(page.getByTestId('transfer-cta')).not.toHaveAttribute('aria-disabled', 'true');
    expect(await owners(), 'choosing changes nothing').toEqual([fam.owner.userId]);
    await page.getByTestId('transfer-cta').click();
    await expect(page.getByTestId('transfer-confirm-text')).toHaveText(`Make ${WHO.caregiver.name} the owner? Only ${WHO.caregiver.name} can undo this.`);
    await expect(page.getByTestId('transfer-confirm-cancel')).toBeFocused();
    // Cancel changes nothing
    await page.getByTestId('transfer-confirm-cancel').click();
    await expect(page.getByTestId('transfer-confirm-text')).toHaveCount(0);
    expect(await owners()).toEqual([fam.owner.userId]);
    // Confirm
    await page.getByTestId('transfer-cta').click();
    await page.getByTestId('transfer-confirm-yes').click();
    const sita = must(fam, 'caregiver');
    await expect.poll(owners).toEqual([sita.userId]);
    expect(await roleOf(fam.owner.userId)).toBe('caregiver');
    expect(await db().rows(`select action, old_role, new_role from public.activity_log where action = 'role_change' order by new_role`))
      .toEqual([['role_change', 'owner', 'caregiver'], ['role_change', 'caregiver', 'owner']]);
    expect(await db().rows(`select count(*) from public.memberships where role = 'owner'`)).toEqual([['1']]);
    // the former owner's screens lose the owner rows, the new owner's gain them
    await page.reload();
    await openFamily(page);
    for (const id of ['family-invite', 'family-roles', 'family-requests']) await expect(page.getByTestId(id), `former owner: ${id}`).toHaveCount(0);
    await expect(page.getByTestId('family-add')).toBeVisible();
    const newOwner = await newSessionAs(browser, baseURL, 'caregiver');
    await openFamily(newOwner);
    for (const id of ['family-invite', 'family-roles', 'family-add']) await expect(newOwner.getByTestId(id), `new owner: ${id}`).toBeVisible();
    await expect(newOwner.getByTestId('family-requests')).toHaveCount(0);
    await expect(newOwner.getByTestId('family-leave')).toHaveCount(0);
    await newOwner.context().close();
  });

  test('STORY-062 empty: with nobody else to take over, the transfer screen says so and offers "Invite someone"', async ({ page }) => {
    fam = await seedFamily(db(), []);
    await signInAs(page, 'owner');
    await toRoles(page);
    await expect(page.getByTestId('roles-empty')).toHaveText('No other members');
    await page.getByTestId('roles-transfer').click();
    await expect(page.getByTestId('transfer-empty')).toHaveText('No one else can take over yet. Invite someone first.');
    await expect(page.locator('[data-testid^="transfer-option-"]')).toHaveCount(0);
    await page.getByTestId('transfer-invite-link').click();
    await expect(page.getByTestId('invite-title')).toBeVisible();
    expect(await owners()).toEqual([fam.owner.userId]);
  });

  test('STORY-062 error: a failed transfer says "Nothing was changed. Try again." and changes nothing', async ({ page }) => {
    await signInAs(page, 'owner');
    await toTransfer(page);
    await page.locator('[data-testid^="transfer-option-"]').filter({ hasText: WHO.member.name }).click();
    await page.getByTestId('transfer-cta').click();
    const restore = await failWrites(page);
    await page.getByTestId('transfer-confirm-yes').click();
    await expect(page.getByTestId('transfer-banner')).toHaveText('Nothing was changed. Try again.');
    expect(await owners()).toEqual([fam.owner.userId]);
    expect(await db().rows(`select count(*) from public.activity_log where action = 'role_change'`)).toEqual([['0']]);
    await restore();
  });

  test('STORY-062 offline: the transfer button is disabled with the reason "Needs a connection"', async ({ page, context }) => {
    await signInAs(page, 'owner');
    await toTransfer(page);
    await page.locator('[data-testid^="transfer-option-"]').filter({ hasText: WHO.member.name }).click();
    await context.setOffline(true);
    await expect(page.getByTestId('transfer-cta')).toHaveAttribute('aria-disabled', 'true');
    await expect(page.getByTestId('transfer-reason')).toHaveText('Needs a connection');
    await context.setOffline(false);
  });

  test('STORY-062 error: a failed role change leaves the role as it was', async ({ page }) => {
    await signInAs(page, 'owner');
    await toRoles(page);
    await memberRow(page, WHO.member.name).click();
    const restore = await failWrites(page);
    await page.getByTestId('role-option-viewer').click();
    await expect(page.getByTestId('roles-banner')).toHaveText('Nothing was changed. Try again.');
    expect(await roleOf(must(fam, 'member').userId)).toBe('member');
    await restore();
  });

  test('STORY-062 keyboard only: the owner transfers ownership with Tab, Space and Enter; first focus in the confirm is Cancel', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'keyboard-only run is chromium only (Safari and Firefox tab differently by platform setting)');
    await signInAs(page, 'owner');
    await openFamily(page);
    await tabTo(page, 'family-roles');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('roles-title')).toBeVisible();
    await tabTo(page, 'roles-transfer');
    await page.keyboard.press('Enter');
    const first = page.locator('[data-testid^="transfer-option-"]').filter({ hasText: WHO.viewer.name });
    await first.focus();
    await page.keyboard.press('Space');
    await expect(first).toBeChecked();
    await tabTo(page, 'transfer-cta');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('transfer-confirm-cancel')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByTestId('transfer-confirm-yes')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect.poll(owners).toEqual([must(fam, 'viewer').userId]);
  });

  test('STORY-062 keyboard only: the role dialog opens from its row, a role is chosen with the arrow keys and Space, and Escape closes it', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'keyboard-only run is chromium only');
    await signInAs(page, 'owner');
    await toRoles(page);
    const row = memberRow(page, WHO.viewer.name);
    await row.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('role-sheet-title')).toBeVisible();
    await page.getByTestId('role-option-viewer').focus();
    await page.keyboard.press('ArrowUp'); // a role applies at once, so an arrow only moves focus
    await expect(page.getByTestId('role-option-member')).toBeFocused();
    await page.waitForTimeout(1500); // nothing should happen: give a wrong write the time to reach the database
    expect(await roleOf(must(fam, 'viewer').userId), 'an arrow key changes nobody\'s rights').toBe('viewer');
    await expect(page.getByTestId('role-option-viewer')).toBeChecked();
    await page.keyboard.press('Space');
    await expect.poll(() => roleOf(must(fam, 'viewer').userId)).toBe('member');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('role-sheet-title')).toHaveCount(0);
  });
});
