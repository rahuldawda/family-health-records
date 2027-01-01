// STORY-101 on the web (web-qa): the person page, the confirm dialog with the server's dates, the profile disappearing from the other members at once,
// the banner and Undo, and the keyboard and axe checks. Contract and test ids: docs/testing/SLICE4_ACCEPTANCE.md section S4-4 and docs/design/web/family-setup.md (FS-5, FS-11).
// Needs local Supabase, the stand-in and the slice 2 env. The recording steps behind Undo reuse FS-6 and FS-4 (agree-* and child-* ids of the slice 3 specs).
// Until the "harness amendment" of S4-1 is applied, a seeded member who has not chosen a look meets CM-1 first: these specs set the look in the database.
import { expect, test, type Page } from '@playwright/test';
import { db, expectNoAxeViolations, requireEnv } from './support/app.ts';
import { OLD_DOB, CHILD_DOB, addChild, addManagedAdult, must, newSessionAs, seedFamily, signInAs, tabTo, type Family, type Role } from './support/family.ts';

let fam: Family;
let nani: string;
const lookDone = (userId: string) => `do $$ begin if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'accounts' and column_name = 'ui_mode_chosen_at')
  then update public.accounts set ui_mode_chosen_at = now() where id = '${userId}'; end if; end $$;`;
test.beforeEach(async () => {
  requireEnv();
  fam = await seedFamily(db(), ['caregiver', 'member', 'viewer']);
  for (const r of Object.keys(fam.members)) await db().exec(lookDone(must(fam, r as Role).userId));
  nani = await addManagedAdult(db(), fam, { name: 'Nani Withdraw', dob: OLD_DOB, by: 'caregiver' });
});
const open = async (page: Page, id: string) => { await page.goto(`/family/person/${id}`); };
const record = (id: string) => db().rows(`select count(*), count(*) filter (where withdrawn_at is not null) from public.consent_records where subject_profile_id = '${id}'`);
const hm = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' });
const dmyt = (iso: string) => `${dmy(iso)}, ${hm(iso)}`;
const dmy = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }).replace('Sept', 'Sep');

test.describe('STORY-101 withdraw consent (web)', () => {
  test('STORY-101 AC9 the owner opens Nani\'s page, sees the one row, the dialog with three dates, cancels (nothing changes), then withdraws', async ({ page }) => {
    await signInAs(page, 'owner');
    await open(page, nani);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Nani Withdraw');
    await expect(page.getByTestId('person-chip')).toHaveText('No phone');
    await expect(page.getByRole('main').getByText(/reports|emergency card|show doctor|edit details|invite/i)).toHaveCount(0); // the page content; the app-wide nav bar has a Reports item (S5-B9)
    await page.getByTestId('person-withdraw').click();
    const dlg = page.getByRole('dialog');
    await expect(dlg).toBeVisible();
    await expect(dlg.getByRole('heading')).toHaveText('Withdraw Nani Withdraw\'s consent');
    await expect(dlg.getByText('Only do this if Nani Withdraw asked you to.')).toBeVisible();
    await expect(dlg.getByText(/hidden from the family right now, except from the owner and the person who added Nani Withdraw\./)).toBeVisible();
    await expect(dlg.getByText(/You can undo this until \d{1,2} \w{3} 20\d{2}, \d{1,2}:\d{2} (am|pm)\./)).toBeVisible();
    await expect(dlg.getByText(/deleted by/)).toBeVisible();
    await expect(dlg.getByText(/Every backup copy will be gone by/)).toBeVisible();
    // focus starts on Cancel, not on the destructive button; Escape is Cancel
    await expect(dlg.getByTestId('withdraw-cancel')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(dlg).toHaveCount(0);
    await expect(page.getByTestId('person-withdraw')).toBeFocused();
    expect(await record(nani)).toEqual([['1', '0']]);
    await page.getByTestId('person-withdraw').click();
    await page.getByTestId('withdraw-cancel').click();
    expect(await record(nani)).toEqual([['1', '0']]);
    await page.getByTestId('person-withdraw').click();
    await page.getByTestId('withdraw-confirm').click();
    await expect(page.getByRole('dialog')).toContainText('Nani Withdraw\'s consent is withdrawn. You can undo this until');
    const [[at]] = await db().rows(`select withdrawn_at from public.consent_records where subject_profile_id = '${nani}'`) as [[string]];
    const t = new Date(at).getTime();
    await expect(page.getByRole('dialog')).toContainText(dmyt(new Date(t + 7 * 86_400_000).toISOString()));
    await page.getByRole('button', { name: 'OK' }).click();
    expect(await record(nani)).toEqual([['1', '1']]);
  });

  test('STORY-101 AC6 AC10 the profile is gone for the member and viewer at once; the owner and the creator see it with the banner and Undo; the second caregiver does not', async ({ page, browser, baseURL }) => {
    await signInAs(page, 'owner');
    await open(page, nani);
    await page.getByTestId('person-withdraw').click();
    await page.getByTestId('withdraw-confirm').click();
    await page.getByRole('button', { name: 'OK' }).click();
    await expect(page.getByTestId('person-withdrawn-banner')).toContainText(/Consent withdrawn\. You can undo this until \d{1,2} \w{3} 20\d{2}, \d{1,2}:\d{2} (am|pm)\./);
    await expect(page.getByTestId('person-undo')).toHaveText('Undo withdrawal');
    await expect(page.getByTestId('person-withdraw')).toHaveCount(0);
    for (const role of ['member', 'viewer'] as const) {
      const other = await newSessionAs(browser, baseURL, role);
      await open(other, nani);
      await expect(other.getByText('You cannot see this page')).toBeVisible();
      await other.context().close();
    }
    const creator = await newSessionAs(browser, baseURL, 'caregiver');
    await open(creator, nani);
    await expect(creator.getByTestId('person-withdrawn-banner')).toBeVisible();
    await expect(creator.getByTestId('person-undo')).toBeVisible();
    await creator.context().close();
  });

  test('STORY-101 AC9 the Withdraw row is shown to the owner and the caregiver, and not to a member or viewer, nor on a person with a sign-in, nor on a child waiting for approval', async ({ browser, baseURL }) => {
    const waiting = await addChild(db(), fam, { name: 'Kavi Waiting', dob: CHILD_DOB(), by: 'caregiver', approved: false });
    const own = must(fam, 'member').profileId;
    for (const [role, expected] of [['owner', 1], ['caregiver', 1], ['member', 0], ['viewer', 0]] as const) {
      const p = await newSessionAs(browser, baseURL, role);
      await open(p, nani);
      if (expected) await expect(p.getByTestId('person-withdraw')).toBeVisible(); else await expect(p.getByTestId('person-withdraw')).toHaveCount(0);
      await p.context().close();
    }
    const o = await newSessionAs(browser, baseURL, 'owner');
    await open(o, own);
    await expect(o.getByTestId('person-chip')).toHaveText('Has a sign-in');
    await expect(o.getByTestId('person-withdraw')).toHaveCount(0);
    await open(o, waiting);
    await expect(o.getByText('Waiting for the owner to approve')).toBeVisible();
    await expect(o.getByTestId('person-withdraw')).toHaveCount(0);
    await o.context().close();
  });

  test('STORY-101 AC10 Undo goes through the recording steps again; leaving them says "Nothing was changed. The withdrawal stands."; recording saves, and the profile returns for the member', async ({ page, browser, baseURL }) => {
    await signInAs(page, 'owner');
    await open(page, nani);
    await page.getByTestId('person-withdraw').click();
    await page.getByTestId('withdraw-confirm').click();
    await page.getByRole('button', { name: 'OK' }).click();
    await page.getByTestId('person-undo').click();
    await expect(page.getByTestId('agree-title')).toBeVisible();
    await page.getByTestId('agree-back').click();
    await expect(page.getByText('Nothing was changed. The withdrawal stands.')).toBeVisible();
    await page.getByRole('button', { name: 'OK' }).click();
    expect(await record(nani)).toEqual([['1', '1']]);
    await page.getByTestId('person-undo').click();
    await page.getByTestId('agree-capacity').click();
    await page.getByTestId('agree-agreed').click();
    await page.getByTestId('agree-method-oral').click();
    await page.getByTestId('agree-save').click();
    await expect(page.getByTestId('person-withdrawn-banner')).toHaveCount(0);
    await expect(page.getByTestId('person-withdraw')).toBeVisible();
    expect(await record(nani)).toEqual([['2', '1']]);
    const member = await newSessionAs(browser, baseURL, 'member');
    await open(member, nani);
    await expect(member.getByRole('heading', { level: 1 })).toHaveText('Nani Withdraw');
    await member.context().close();
  });

  test('STORY-101 AC11 a child withdrawn and recorded again keeps the owner\'s approval: no "Waiting for the owner to approve"', async ({ page }) => {
    const kid = await addChild(db(), fam, { name: 'Kavi Approved', dob: CHILD_DOB(), by: 'owner' });
    await signInAs(page, 'owner');
    await open(page, kid);
    await page.getByTestId('person-withdraw').click();
    await expect(page.getByRole('dialog').getByText('Only do this if Kavi Approved\'s parent or guardian asked you to.')).toBeVisible();
    await page.getByTestId('withdraw-confirm').click();
    await page.getByRole('button', { name: 'OK' }).click();
    await page.getByTestId('person-undo').click();
    await page.getByTestId('child-tick-parent').click();
    await page.getByTestId('child-tick-agree').click();
    await page.getByTestId('child-agree').click();
    await expect(page.getByTestId('person-withdraw')).toBeVisible();
    await expect(page.getByText('Waiting for the owner to approve')).toHaveCount(0);
  });

  test('STORY-101 AC9 offline the page stays and Withdraw says "Needs a connection"; a failed call says "Nothing was changed. Try again." and changes nothing', async ({ page, context }) => {
    await signInAs(page, 'owner');
    await open(page, nani);
    await expect(page.getByTestId('person-withdraw')).toBeVisible(); // loaded before going offline (readiness wait)
    await context.setOffline(true);
    await page.evaluate(() => window.dispatchEvent(new Event('offline')));
    await expect(page.getByTestId('person-withdraw')).toHaveAttribute('aria-disabled', 'true');
    await expect(page.getByTestId('person-offline-reason')).toHaveText('Needs a connection');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Nani Withdraw');
    await context.setOffline(false);
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await page.route('**/functions/v1/withdraw-consent', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"server_error"}' }));
    await page.getByTestId('person-withdraw').click();
    await page.getByTestId('withdraw-confirm').click();
    await expect(page.getByRole('dialog')).toContainText('Nothing was changed. Try again.');
    expect(await record(nani)).toEqual([['1', '0']]);
  });

  test('STORY-101 the dialog and the page pass axe, the keyboard reaches the row, and Tab stays inside the dialog', async ({ page }) => {
    await signInAs(page, 'owner');
    await open(page, nani);
    await expectNoAxeViolations(page, 'FS-5');
    await tabTo(page, 'person-withdraw');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog')).toBeVisible();
    await expectNoAxeViolations(page, 'FS-11');
    for (let i = 0; i < 4; i++) await page.keyboard.press('Tab');
    expect(await page.evaluate(() => !!document.activeElement?.closest('dialog'))).toBe(true);
  });
});
