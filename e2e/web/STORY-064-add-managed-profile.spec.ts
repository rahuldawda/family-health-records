// STORY-064 on the web (web-qa): the owner or a caregiver adds an adult who has no phone (FS-3, then FS-6 "Record agreement"). AC1 (one call, the two rows),
// AC2 (owner and caregiver yes, member and viewer no), AC5 (capacity: nothing is sent unless both boxes are ticked), AC7 (the person is in every member's
// Family list), AC8 (under 18 goes to FS-4 before anything is saved), AC9 (reasons), B1 (leaving FS-6 says nothing was saved), error and offline states,
// and a keyboard-only run. Synthetic people only. Needs local Supabase and the stand-in.
import { ROLE_WORD } from './support/new-look.ts';
import { expect, test, type Page } from '@playwright/test';
import { consentEntries } from '../../apps/web/test/helpers/consent-text.ts';
import { db, requireEnv } from './support/app.ts';
import {
  CHILD_DOB, OLD_DOB, WHO, addManagedAdult, iso, must, newSessionAs, openFamily, personRow, seedFamily, shippedTextVersions, signInAs, tabTo, typeDate, typed,
  watchWrites, failWrites, addressOf, type Family,
} from './support/family.ts';

let fam: Family;
test.beforeEach(async () => { requireEnv(); fam = await seedFamily(db(), ['caregiver', 'member', 'viewer']); });

const NEW = 'Ravi Relative';
const profilesNamed = async (name: string) => Number((await db().rows(`select count(*) from public.profiles where full_name = '${name}'`))[0]![0]);
const consentFor = async (name: string) => db().rows(`select c.kind, c.capacity, c.method, c.text_version, (c.account_id = p.managed_by), (p.account_id is null) from public.consent_records c join public.profiles p on p.id = c.subject_profile_id where p.full_name = '${name}'`);

/** Family, "Add a person", FS-3 filled in with an adult and the relationship, Continue: lands on FS-6. */
async function toAgreement(page: Page, name = NEW) {
  await openFamily(page);
  await page.getByTestId('family-add').click();
  await expect(page.getByTestId('add-title')).toBeVisible();
  await page.getByTestId('add-name').fill(name);
  await typeDate(page, 'add', typed(OLD_DOB));
  await page.getByTestId('add-relationship').selectOption({ label: 'Parent' });
  await page.getByTestId('add-continue').click();
  await expect(page.getByTestId('agree-title')).toHaveText(`${name}'s agreement`);
}
/** Leaves FS-6 without saving by its Back control. The contract has no test id for it (`onBack` only), so it is found by its name: raised in the report. */
const leaveAgreement = (page: Page) => page.getByRole('button', { name: 'Back', exact: true }).or(page.getByRole('link', { name: 'Back', exact: true })).first().click();
async function tickAndSave(page: Page, method: 'oral' | 'form' = 'oral') {
  await page.getByTestId('agree-capacity').click();
  await page.getByTestId('agree-agreed').click();
  await page.getByTestId(`agree-method-${method}`).click();
  await page.getByTestId('agree-save').click();
}

test.describe('STORY-064 add a managed adult (web)', () => {
  test('STORY-064 AC1 AC7 AC9 the owner adds an adult in FS-3 and FS-6: nothing is saved until Save, then the profile and the agreement are saved together and everyone sees the person', async ({ page, browser, baseURL }) => {
    await signInAs(page, 'owner');
    await openFamily(page);
    await page.getByTestId('family-add').click();
    // FS-3 reasons and fields
    await expect(page.getByTestId('add-title')).toBeVisible();
    await expect(page.getByTestId('add-continue')).toHaveText('Continue');
    await expect(page.getByTestId('add-reason')).toHaveCount(0);
    await page.getByTestId('add-continue').click();
    await expect(page.getByTestId('add-reason')).toHaveText('Add a name first'); await expect(page.getByTestId('add-name')).toBeFocused();
    await page.getByTestId('add-name').fill(NEW);
    await expect(page.getByTestId('add-reason'), 'the next one is asked for by the next press').toHaveCount(0);
    await page.getByTestId('add-continue').click();
    await expect(page.getByTestId('add-reason')).toHaveText('Add a date of birth'); await expect(page.getByTestId('add-day')).toBeFocused();
    await typeDate(page, 'add', typed(OLD_DOB));
    await page.getByTestId('add-relationship').selectOption({ label: 'Parent' });
    await expect(page.getByTestId('add-note')).toHaveText('No phone needed');
    await page.getByTestId('add-continue').click();
    // FS-6: nothing has been saved yet
    await expect(page.getByTestId('agree-title')).toHaveText(`${NEW}'s agreement`);
    expect(await profilesNamed(NEW), 'FS-3 saves nothing').toBe(0);
    await expect(page.getByTestId('agree-save')).toHaveAttribute('aria-disabled', 'true');
    await expect(page.getByTestId('agree-reason')).toHaveText('Tick both boxes to continue');
    // the reading view shows every entry of the shipped text, in file order, with the name filled in
    await page.getByTestId('agree-read').click();
    const shown = (await page.getByTestId('agree-text').innerText()).replace(/\s+/g, ' ');
    let at = 0;
    for (const e of consentEntries(shippedTextVersions().managed, NEW).filter((x) => /^consent\.managed\.(intro|keep|promise|family|where|notDevice|withdraw|grievance)$/.test(x.key))) { // intro to grievance (the title is the button, the rest are the boxes)
      const i = shown.indexOf(e.text.replace(/\s+/g, ' '), at);
      expect(i, `entry ${e.key} is shown, after the one before it`).toBeGreaterThanOrEqual(at);
      at = i;
    }
    await page.getByRole('button', { name: `Back to ${NEW}'s agreement` }).click();
    await page.getByTestId('agree-capacity').click();
    await expect(page.getByTestId('agree-reason')).toHaveText('Tick both boxes to continue');
    await page.getByTestId('agree-agreed').click();
    await expect(page.getByTestId('agree-reason')).toHaveText('Choose how they agreed');
    await expect(page.getByTestId('agree-save')).toHaveAttribute('aria-disabled', 'true');
    await page.getByTestId('agree-method-oral').click();
    await expect(page.getByTestId('agree-save')).not.toHaveAttribute('aria-disabled', 'true');
    await page.getByTestId('agree-save').click();
    // the person is in the owner's list: name, age, "No phone"
    await expect(page.getByTestId('family-title')).toBeVisible();
    const row = personRow(page, NEW);
    await expect(row).toBeVisible();
    await expect(row).toContainText('No phone');
    await expect(row).not.toContainText('sign-in');
    await expect(page.getByText(/consent not recorded/i)).toHaveCount(0);
    // AC1 the two rows, in one call
    expect(await db().rows(`select managed_by = '${fam.owner.userId}', account_id is null, relationship, date_of_birth::text, approved_at is null from public.profiles where full_name = '${NEW}'`)).toEqual([['t', 't', 'parent', iso(OLD_DOB), 't']]);
    expect(await consentFor(NEW)).toEqual([['managed_adult', 'caregiver_on_behalf', 'oral', shippedTextVersions().managed, 't', 't']]);
    // AC7 every member's list shows the person (live consent)
    for (const role of ['caregiver', 'member', 'viewer'] as const) {
      const other = await newSessionAs(browser, baseURL, role);
      await openFamily(other);
      await expect(personRow(other, NEW), `${role} sees ${NEW}`).toBeVisible();
      await other.context().close();
    }
  });

  test('STORY-064 AC2 a caregiver can add an adult too; the profile is theirs to manage', async ({ page }) => {
    await signInAs(page, 'caregiver');
    await toAgreement(page);
    await tickAndSave(page, 'form');
    await expect(personRow(page, NEW)).toBeVisible();
    expect(await consentFor(NEW)).toEqual([['managed_adult', 'caregiver_on_behalf', 'signed_form', shippedTextVersions().managed, 't', 't']]);
    expect(await db().rows(`select managed_by = '${must(fam, 'caregiver').userId}' from public.profiles where full_name = '${NEW}'`)).toEqual([['t']]);
  });

  for (const role of ['member', 'viewer'] as const) {
    test(`STORY-064 AC2 a ${role} never sees "Add a person", and a stale link to it says only the owner or a caregiver can add a person`, async ({ page, browser, baseURL }) => {
      // an owner opens FS-3 to learn its address, then the person with fewer rights uses it as a stale link
      const owner = await newSessionAs(browser, baseURL, 'owner');
      await openFamily(owner);
      const familyPath = new URL(owner.url()).pathname;
      await owner.getByTestId('family-add').click();
      await expect(owner.getByTestId('add-title')).toBeVisible();
      const stale = addressOf(owner, familyPath);
      await owner.context().close();
      await signInAs(page, role);
      await openFamily(page);
      await expect(page.getByTestId('family-add')).toHaveCount(0);
      await page.goto(stale);
      await expect(page.getByTestId('not-allowed')).toHaveText('Only the owner or a caregiver can add a person');
      await expect(page.getByTestId('add-title')).toHaveCount(0);
      await page.getByTestId('not-allowed-back').click();
      await expect(page.getByTestId('family-title')).toBeVisible();
      expect(await profilesNamed(NEW)).toBe(0);
    });
  }

  test('STORY-064 AC9 pressing Continue with the name cleared says "Add a name first" at the name, once', async ({ page }) => {
    await signInAs(page, 'owner');
    await openFamily(page);
    await page.getByTestId('family-add').click();
    await page.getByTestId('add-name').fill('x');
    await page.getByTestId('add-name').fill('');
    await page.getByTestId('add-continue').click();
    await expect(page.getByTestId('add-reason')).toHaveText('Add a name first'); await expect(page.getByTestId('add-name')).toBeFocused();
    await expect(page.getByTestId('add-error')).toHaveCount(0);
    expect(await profilesNamed('x')).toBe(0);
  });

  test('STORY-064 AC8 a date of birth under 18 goes to the child step (FS-4) before anything is saved, not to FS-6', async ({ page }) => {
    await signInAs(page, 'owner');
    await openFamily(page);
    await page.getByTestId('family-add').click();
    await page.getByTestId('add-name').fill('Kiran Kid');
    await typeDate(page, 'add', typed(CHILD_DOB()));
    await page.getByTestId('add-relationship').selectOption({ label: 'Child' });
    await page.getByTestId('add-continue').click();
    await expect(page.getByTestId('child-title')).toBeVisible();
    await expect(page.getByTestId('agree-title')).toHaveCount(0);
    expect(await profilesNamed('Kiran Kid')).toBe(0);
  });

  test('STORY-064 AC5 B1 with the capacity box unticked Save does nothing, nothing is sent, and leaving says "Nothing was saved" with the capacity line', async ({ page }) => {
    await signInAs(page, 'owner');
    await toAgreement(page);
    const writes = watchWrites(page);
    await page.getByTestId('agree-agreed').click();
    await page.getByTestId('agree-method-oral').click();
    await expect(page.getByTestId('agree-save')).toHaveAttribute('aria-disabled', 'true');
    await expect(page.getByTestId('agree-reason')).toHaveText('Tick both boxes to continue');
    await page.getByTestId('agree-save').click({ force: true }); // aria-disabled: Playwright would wait for it to be enabled
    expect(writes.count(), 'no request that changes data is sent').toBe(0);
    expect(await profilesNamed(NEW)).toBe(0);
    await leaveAgreement(page);
    await expect(page.getByTestId('agree-notsaved')).toContainText(`Nothing was saved. ${NEW} was not added.`);
    await expect(page.getByTestId('agree-notsaved')).toContainText(`This app can add ${NEW} only if they can decide for themselves.`);
    await expect(page.getByText(/ask the owner|continue anyway/i)).toHaveCount(0);
    await page.getByTestId('agree-notsaved-ok').click();
    await expect(page.getByTestId('family-title')).toBeVisible();
    expect(await profilesNamed(NEW)).toBe(0);
    expect(writes.count()).toBe(0);
  });

  test('STORY-064 B1 leaving FS-6 with the capacity box ticked also says "Nothing was saved", without the capacity line', async ({ page }) => {
    await signInAs(page, 'owner');
    await toAgreement(page);
    await page.getByTestId('agree-capacity').click();
    await leaveAgreement(page);
    await expect(page.getByTestId('agree-notsaved')).toContainText(`Nothing was saved. ${NEW} was not added.`);
    await expect(page.getByTestId('agree-notsaved')).not.toContainText('only if they can decide for themselves');
    await page.getByTestId('agree-notsaved-ok').click();
    await expect(page.getByTestId('family-title')).toBeVisible();
    expect(await profilesNamed(NEW)).toBe(0);
  });

  test('STORY-064 error: a failed save says "Nothing was saved. Try again.", keeps the ticks, saves nothing; the retry then works', async ({ page }) => {
    await signInAs(page, 'owner');
    await toAgreement(page);
    await page.getByTestId('agree-capacity').click();
    await page.getByTestId('agree-agreed').click();
    await page.getByTestId('agree-method-oral').click();
    const restore = await failWrites(page);
    await page.getByTestId('agree-save').click();
    await expect(page.getByTestId('agree-banner')).toHaveText('Nothing was saved. Try again.');
    await expect(page.getByTestId('agree-capacity')).toBeChecked();
    await expect(page.getByTestId('agree-agreed')).toBeChecked();
    expect(await profilesNamed(NEW)).toBe(0);
    await restore();
    await page.getByTestId('agree-save').click();
    await expect(page.getByTestId('family-title')).toBeVisible();
    expect(await profilesNamed(NEW)).toBe(1);
    expect((await consentFor(NEW)).length, 'exactly one agreement, not two').toBe(1);
  });

  test('STORY-064 offline: Continue and Save are disabled with "Needs a connection"', async ({ page, context }) => {
    await signInAs(page, 'owner');
    await openFamily(page);
    await page.getByTestId('family-add').click();
    await page.getByTestId('add-name').fill(NEW);
    await typeDate(page, 'add', typed(OLD_DOB));
    await page.getByTestId('add-relationship').selectOption({ label: 'Parent' });
    await context.setOffline(true);
    await expect(page.getByTestId('offline-banner')).toHaveText('Offline. This page needs a connection.');
    await expect(page.getByTestId('add-continue')).toHaveAttribute('aria-disabled', 'true');
    await expect(page.getByTestId('add-reason')).toHaveText('Needs a connection');
    await context.setOffline(false);
    await page.getByTestId('add-continue').click();
    await page.getByTestId('agree-capacity').click();
    await page.getByTestId('agree-agreed').click();
    await page.getByTestId('agree-method-form').click();
    await context.setOffline(true);
    await expect(page.getByTestId('agree-save')).toHaveAttribute('aria-disabled', 'true');
    await expect(page.getByTestId('agree-reason')).toHaveText('Needs a connection');
    await context.setOffline(false);
  });

  test('STORY-064 keyboard only: FS-3 and FS-6 are done with Tab, Space and Enter and the person is saved', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'keyboard-only run is chromium only (Safari and Firefox tab differently by platform setting)');
    await signInAs(page, 'owner');
    await openFamily(page);
    await tabTo(page, 'family-add');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('add-title')).toBeVisible();
    await tabTo(page, 'add-name');
    await page.keyboard.type(NEW);
    await tabTo(page, 'add-day');
    await page.keyboard.type(String(OLD_DOB.d));
    await page.keyboard.press('Tab');
    await page.keyboard.type(String(OLD_DOB.m));
    await page.keyboard.press('Tab');
    await page.keyboard.type(String(OLD_DOB.y));
    await tabTo(page, 'add-relationship');
    await page.getByTestId('add-relationship').selectOption({ label: 'Parent' });
    await tabTo(page, 'add-continue');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('agree-title')).toBeVisible();
    await tabTo(page, 'agree-read');
    await tabTo(page, 'agree-capacity');
    await page.keyboard.press('Space');
    await expect(page.getByTestId('agree-capacity')).toBeChecked();
    await tabTo(page, 'agree-agreed');
    await page.keyboard.press('Space');
    await expect(page.getByTestId('agree-agreed')).toBeChecked();
    await page.keyboard.press('Tab'); // the method group is one Tab stop
    await page.keyboard.press('Space');
    await expect(page.getByTestId('agree-method-oral')).toBeChecked();
    await tabTo(page, 'agree-save');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('family-title')).toBeVisible();
    await expect(personRow(page, NEW)).toBeVisible();
    expect(await profilesNamed(NEW)).toBe(1);
  });

  test('STORY-064 AC7 a managed person already in the family is listed with their age and "No phone" for every role (the list shows what the server returned)', async ({ page }) => {
    await addManagedAdult(db(), fam, { name: 'Zed Elder', dob: OLD_DOB, relationship: 'grandparent' });
    await signInAs(page, 'viewer');
    await openFamily(page);
    const own = page.locator('[data-testid^="family-person-"]').first();
    await expect(own, 'your own row is first').toContainText(WHO.viewer.name);
    await expect(own).toContainText('(you)');
    await expect(personRow(page, 'Zed Elder')).toContainText('No phone');
    await expect(personRow(page, WHO.owner.name)).toContainText(ROLE_WORD.owner);
  });
});
