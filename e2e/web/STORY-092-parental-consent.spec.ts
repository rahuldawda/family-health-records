// STORY-092 on the web (web-qa): adding a child. AC1 and AC4 (FS-4 comes before anything is saved; the date of birth cannot be skipped), AC2 (the record),
// AC7 (a caregiver's child waits for the owner; only the creator and the owner see it; the owner approves), AC8 (only the owner approves), AC9 (decline
// deletes everything and tells nobody), AC12 (Cancel saves nothing), the "not the parent" path, error and offline states, and a keyboard-only decline.
// Synthetic people only. Needs local Supabase and the stand-in.
import { expect, test, type Page } from '@playwright/test';
import { consentEntries } from '../../apps/web/test/helpers/consent-text.ts';
import { db, expectNoAxeViolations, requireEnv } from './support/app.ts';
import {
  CHILD_DOB, VIEWPORTS, addChild, failWrites, iso, must, newSessionAs, openFamily, personRow, seedFamily, shippedTextVersions, signInAs, tableCounts, tabTo, typeDate, typed,
  type Family,
} from './support/family.ts';

let fam: Family;
test.beforeEach(async () => { requireEnv(); fam = await seedFamily(db(), ['caregiver', 'member', 'viewer']); });

const KID = 'Kiran Kid';
const profilesNamed = async (name: string) => Number((await db().rows(`select count(*) from public.profiles where full_name = '${name}'`))[0]![0]);

/** Family, "Add a person", FS-3 with a child's date of birth, Continue: lands on FS-4. */
async function toChildStep(page: Page, name = KID) {
  await openFamily(page);
  await page.getByTestId('family-add').click();
  await page.getByTestId('add-name').fill(name);
  await typeDate(page, 'add', typed(CHILD_DOB()));
  await page.getByTestId('add-relationship').selectOption({ label: 'Child' });
  await page.getByTestId('add-continue').click();
  await expect(page.getByTestId('child-title')).toBeVisible();
}
async function agree(page: Page) {
  await page.getByTestId('child-tick-parent').click();
  await page.getByTestId('child-tick-agree').click();
  await page.getByTestId('child-agree').click();
}
const waitingRow = (page: Page, name: string) => page.locator('[data-testid^="family-person-"], [data-testid^="family-approve-"]').filter({ hasText: name });

test.describe('STORY-092 add a child (web)', () => {
  test('STORY-092 AC1 FS-4 is the page title, shows every line of the shipped parental text with the name filled in, and nothing is saved before "I agree"', async ({ page }) => {
    await signInAs(page, 'owner');
    await toChildStep(page);
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect(page.getByTestId('child-title')).toHaveText("You are adding a child's profile");
    await expect(page).toHaveTitle(/You are adding a child's profile/);
    const shown = (await page.getByTestId('child-text').innerText()).replace(/\s+/g, ' ');
    let at = 0;
    for (const e of consentEntries(shippedTextVersions().parental, KID).filter((x) => /^consent\.parental\.(body|promise|withdraw|grievance)$/.test(x.key))) { // child-text is body to grievance (UI contract FS-4)
      const i = shown.indexOf(e.text.replace(/\s+/g, ' '), at);
      expect(i, `entry ${e.key} is shown, after the one before it`).toBeGreaterThanOrEqual(at);
      at = i;
    }
    await expect(page.getByTestId('child-agree')).toHaveAttribute('aria-disabled', 'true');
    await expect(page.getByTestId('child-reason')).toHaveText('Tick both boxes to continue');
    await page.getByTestId('child-tick-parent').click();
    await expect(page.getByTestId('child-agree')).toHaveAttribute('aria-disabled', 'true');
    await page.getByTestId('child-agree').click({ force: true }); // aria-disabled: Playwright would wait for it to be enabled
    expect(await profilesNamed(KID), 'one box is not enough: nothing saved').toBe(0);
    await page.getByTestId('child-tick-agree').click();
    await expect(page.getByTestId('child-agree')).not.toHaveAttribute('aria-disabled', 'true');
    expect(await profilesNamed(KID), 'ticking saves nothing').toBe(0);
  });

  test('STORY-092 AC4 the date of birth cannot be skipped: without it Continue stays disabled and no child step is reached', async ({ page }) => {
    await signInAs(page, 'owner');
    await openFamily(page);
    await page.getByTestId('family-add').click();
    await page.getByTestId('add-name').fill(KID);
    await expect(page.getByTestId('add-continue')).toHaveAttribute('aria-disabled', 'true');
    await expect(page.getByTestId('add-reason')).toHaveText('Add a date of birth');
    await page.getByTestId('add-continue').click({ force: true }); // aria-disabled: Playwright would wait for it to be enabled
    await expect(page.getByTestId('child-title')).toHaveCount(0);
    await expect(page.getByTestId('agree-title')).toHaveCount(0);
    expect(await profilesNamed(KID)).toBe(0);
  });

  test('STORY-092 AC2 AC7 when the owner adds a child the profile and the parental record are saved together, approved at once, and every member sees the child', async ({ page, browser, baseURL }) => {
    await signInAs(page, 'owner');
    await toChildStep(page);
    await agree(page);
    await expect(page.getByTestId('family-title')).toBeVisible();
    const row = personRow(page, KID);
    await expect(row).toBeVisible();
    await expect(row).not.toContainText('Waiting for the owner to approve');
    await expect(page.locator('[data-testid^="family-waiting-"]')).toHaveCount(0);
    expect(await db().rows(`select managed_by = '${fam.owner.userId}', account_id is null, date_of_birth::text, approved_at is not null, approved_by = '${fam.owner.userId}' from public.profiles where full_name = '${KID}'`)).toEqual([['t', 't', iso(CHILD_DOB()), 't', 't']]);
    expect(await db().rows(`select c.kind, c.capacity, c.method, c.text_version, c.account_id = '${fam.owner.userId}', c.evidence_document_id is null from public.consent_records c join public.profiles p on p.id = c.subject_profile_id where p.full_name = '${KID}'`))
      .toEqual([['parental', 'parent', 'button', shippedTextVersions().parental, 't', 't']]);
    const other = await newSessionAs(browser, baseURL, 'member');
    await openFamily(other);
    await expect(personRow(other, KID)).toBeVisible();
    await other.context().close();
  });

  test('STORY-092 AC7 AC8 a caregiver\'s child waits for the owner: only the creator and the owner see it, only the owner can approve, and after approval everyone sees it', async ({ page, browser, baseURL }) => {
    await signInAs(page, 'caregiver');
    await toChildStep(page);
    await agree(page);
    await expect(page.getByTestId('family-title')).toBeVisible();
    // the creator sees the child with the waiting chip, and no approve control
    await expect(personRow(page, KID)).toBeVisible();
    await expect(page.locator('[data-testid^="family-waiting-"]')).toContainText('Waiting for the owner to approve');
    await expect(page.locator('[data-testid^="family-approve-"]')).toHaveCount(0);
    expect(await db().rows(`select approved_at is null, approved_by is null from public.profiles where full_name = '${KID}'`)).toEqual([['t', 't']]);
    // a member and a viewer do not see the child at all
    for (const role of ['member', 'viewer'] as const) {
      const other = await newSessionAs(browser, baseURL, role);
      await openFamily(other);
      await expect(personRow(other, KID), `${role} must not see a waiting child`).toHaveCount(0);
      await expect(other.getByText(KID)).toHaveCount(0);
      await other.context().close();
    }
    // the owner sees it with the chip and the approval dialog (name, age, who added it)
    const owner = await newSessionAs(browser, baseURL, 'owner');
    await openFamily(owner);
    await expect(owner.locator('[data-testid^="family-waiting-"]')).toContainText('Waiting for the owner to approve');
    await waitingRow(owner, KID).click();
    await expect(owner.getByTestId('approval-name')).toHaveText(KID);
    await expect(owner.getByTestId('approval-age')).toContainText('10');
    await expect(owner.getByTestId('approval-by')).toContainText(must(fam, 'caregiver').name);
    await expect(owner.getByRole('dialog')).toBeVisible();
    await owner.getByTestId('approval-approve').click();
    await expect(owner.getByTestId('approval-name')).toHaveCount(0);
    await expect(owner.locator('[data-testid^="family-waiting-"]')).toHaveCount(0);
    expect(await db().rows(`select approved_at is not null, approved_by = '${fam.owner.userId}' from public.profiles where full_name = '${KID}'`)).toEqual([['t', 't']]);
    await owner.context().close();
    const member = await newSessionAs(browser, baseURL, 'member');
    await openFamily(member);
    await expect(personRow(member, KID)).toBeVisible();
    await member.context().close();
  });

  test('STORY-092 AC9 B2 declining deletes the child and the agreement, keeps nothing and tells the creator nothing; the confirm names the rule and first focus is Cancel', async ({ page, browser, baseURL }) => {
    const kidId = await addChild(db(), fam, { name: KID, dob: CHILD_DOB(), by: 'caregiver', approved: false });
    await signInAs(page, 'owner');
    await openFamily(page);
    await waitingRow(page, KID).click();
    await page.getByTestId('approval-decline').click();
    const confirm = page.getByTestId('approval-confirm-text');
    await expect(confirm).toContainText(`Decline and delete? ${KID}'s profile and the parent's agreement will be deleted. Nothing is kept. This cannot be undone.`);
    await expect(confirm).toContainText(`${must(fam, 'caregiver').name.split(' ')[0]} will not be told.`);
    await expect(page.getByTestId('approval-confirm-cancel')).toBeFocused();
    // Cancel changes nothing
    await page.getByTestId('approval-confirm-cancel').click();
    expect(await profilesNamed(KID)).toBe(1);
    await expect(page.getByTestId('approval-confirm-text')).toHaveCount(0);
    // Decline for real: only profiles and consent_records lose one row each; nothing is added anywhere (no notice, no log entry)
    if (!(await page.getByTestId('approval-decline').isVisible())) await waitingRow(page, KID).click();
    await page.getByTestId('approval-decline').click();
    const before = await tableCounts(db());
    await page.getByTestId('approval-confirm-yes').click();
    await expect(page.getByText('Declined. Nothing was kept.')).toBeVisible();
    await expect(page.getByRole('button', { name: /undo/i })).toHaveCount(0);
    await expect(waitingRow(page, KID)).toHaveCount(0);
    const after = await tableCounts(db());
    const changed = Object.keys(after).filter((t) => after[t] !== before[t]);
    expect(changed.sort()).toEqual(['consent_records', 'profiles']);
    expect(after.profiles).toBe(before.profiles! - 1);
    expect(after.consent_records).toBe(before.consent_records! - 1);
    expect(await db().rows(`select count(*) from public.consent_records where subject_profile_id = '${kidId}'`)).toEqual([['0']]);
    // the creator is told nothing: the list simply has no such person, and no message mentions the decision
    const creator = await newSessionAs(browser, baseURL, 'caregiver');
    await openFamily(creator);
    await expect(creator.getByText(KID)).toHaveCount(0);
    await expect(creator.getByText(/declin|did not approve|not approved/i)).toHaveCount(0);
    await creator.context().close();
  });

  test('STORY-092 AC12 Cancel on FS-4 saves nothing and returns to Family', async ({ page }) => {
    await signInAs(page, 'owner');
    await toChildStep(page);
    await page.getByTestId('child-tick-parent').click();
    await page.getByTestId('child-tick-agree').click();
    await page.getByTestId('child-cancel').click();
    await expect(page.getByTestId('family-title')).toBeVisible();
    expect(await profilesNamed(KID)).toBe(0);
    expect(await db().rows(`select count(*) from public.consent_records where kind = 'parental'`)).toEqual([['0']]);
  });

  test('STORY-092 not the parent: Cancel with "I am the parent or legal guardian" unticked says to ask the child\'s parent, then OK; nothing is saved', async ({ page }) => {
    await signInAs(page, 'owner');
    await toChildStep(page);
    await page.getByTestId('child-cancel').click();
    await expect(page.getByTestId('child-notparent')).toHaveText(`Ask ${KID}'s parent or guardian to add them.`);
    await page.getByTestId('child-notparent-ok').click();
    await expect(page.getByTestId('family-title')).toBeVisible();
    expect(await profilesNamed(KID)).toBe(0);
  });

  test('STORY-092 AC8 a caregiver sees a waiting child but has no approve or decline control for it', async ({ page }) => {
    await addChild(db(), fam, { name: KID, dob: CHILD_DOB(), by: 'caregiver', approved: false });
    await signInAs(page, 'caregiver');
    await openFamily(page);
    await expect(personRow(page, KID)).toBeVisible();
    await personRow(page, KID).click().catch(() => undefined);
    await expect(page.getByTestId('approval-approve')).toHaveCount(0);
    await expect(page.getByTestId('approval-decline')).toHaveCount(0);
  });

  test('STORY-092 error: a failed approve says "Nothing was changed. Try again." and leaves the child waiting', async ({ page }) => {
    await addChild(db(), fam, { name: KID, dob: CHILD_DOB(), by: 'caregiver', approved: false });
    await signInAs(page, 'owner');
    await openFamily(page);
    await waitingRow(page, KID).click();
    const restore = await failWrites(page);
    await page.getByTestId('approval-approve').click();
    await expect(page.getByTestId('approval-banner')).toHaveText('Nothing was changed. Try again.');
    expect(await db().rows(`select approved_at is null from public.profiles where full_name = '${KID}'`)).toEqual([['t']]);
    await restore();
  });

  test('STORY-092 offline: both approval buttons are disabled with the reason "Needs a connection"', async ({ page, context }) => {
    await addChild(db(), fam, { name: KID, dob: CHILD_DOB(), by: 'caregiver', approved: false });
    await signInAs(page, 'owner');
    await openFamily(page);
    await waitingRow(page, KID).click();
    await context.setOffline(true);
    await expect(page.getByTestId('approval-approve')).toHaveAttribute('aria-disabled', 'true');
    await expect(page.getByTestId('approval-decline')).toHaveAttribute('aria-disabled', 'true');
    await expect(page.getByTestId('approval-reason')).toHaveText('Needs a connection');
    await context.setOffline(false);
  });

  test('STORY-092 keyboard only: the owner declines a waiting child with Tab and Enter only, and focus starts on Cancel in the confirm', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'keyboard-only run is chromium only (Safari and Firefox tab differently by platform setting)');
    await addChild(db(), fam, { name: KID, dob: CHILD_DOB(), by: 'caregiver', approved: false });
    await signInAs(page, 'owner');
    await openFamily(page);
    await tabTo(page, (await page.locator('[data-testid^="family-approve-"]').first().getAttribute('data-testid'))!);
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('approval-name')).toBeVisible();
    await tabTo(page, 'approval-decline');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('approval-confirm-cancel')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByTestId('approval-confirm-yes')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByText('Declined. Nothing was kept.')).toBeVisible();
    expect(await profilesNamed(KID)).toBe(0);
  });
});

test.describe('STORY-092 accessibility of the child screens (web)', () => {
  for (const vp of VIEWPORTS) {
    test(`STORY-092 AC1 ${vp.name}px FS-4 and the approval dialogs have no axe violations`, async ({ page, browser, baseURL }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await signInAs(page, 'owner');
      await toChildStep(page);
      await expectNoAxeViolations(page, `FS-4 ${vp.name}`);
      await page.getByTestId('child-cancel').click();
      await page.getByTestId('child-notparent-ok').click();
      await addChild(db(), fam, { name: 'Waiting Kid', dob: CHILD_DOB(), by: 'caregiver', approved: false });
      const owner = await newSessionAs(browser, baseURL, 'owner');
      await owner.setViewportSize({ width: vp.width, height: vp.height });
      await openFamily(owner);
      await waitingRow(owner, 'Waiting Kid').click();
      await expect(owner.getByTestId('approval-name')).toBeVisible();
      await expectNoAxeViolations(owner, `approval dialog ${vp.name}`);
      await owner.getByTestId('approval-decline').click();
      await expect(owner.getByTestId('approval-confirm-text')).toBeVisible();
      await expectNoAxeViolations(owner, `decline confirm ${vp.name}`);
      await owner.context().close();
    });
  }
});
