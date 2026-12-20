// STORY-065 handover on the web (web-qa): an owner makes an invite "for" a managed adult; the person who opens it takes over that profile. AC2 and AC3 (the same
// profile and agreement, no new profile), AC4 (the invite's role), AC7 (the handover entry, ids only), AC8 (FS-1 shows the saved name and date to confirm or
// fix), AC9 (under 18 at redeem), and STORY-100 AC11 with decision B (a handed-over person who types an under-18 date: the new account is deleted, the managed
// profile is detached and kept, nothing about the refusal is stored). Counterpart of e2e/mobile/STORY-065-handover.yaml. Synthetic people only.
import { expect, test, type Page } from '@playwright/test';
import { db, expectNoAxeViolations, installStandIn, inviteUrl, requireEnv, setIdentity } from './support/app.ts';
import {
  CHILD_DOB, OLD_DOB, VIEWPORTS, WHO, acceptConsent, chooseHandover, addManagedAdult, iso, newInviteFor, newSessionAs, openFamily, personRow, seedFamily, signInAs, tabTo, traceCount, typeDate, typed, userIdOf,
  type Family,
} from './support/family.ts';

let fam: Family;
let zed: string;
const ZED = 'Zed Elder';
test.beforeEach(async () => {
  requireEnv();
  fam = await seedFamily(db(), []);
  zed = await addManagedAdult(db(), fam, { name: ZED, dob: OLD_DOB, relationship: 'grandparent' });
});

/** Opens a handover link as "sister" and goes through preview and consent; stops where the app goes next (FS-1 when all is well). */
async function openAndJoin(page: Page, token: string) {
  await setIdentity('sister');
  await installStandIn(page);
  await page.goto(inviteUrl(token));
  await page.getByTestId('invite-join').click();
  await acceptConsent(page);
}
const profileRow = async () => (await db().rows(`select md5(p::text) from public.profiles p where id = '${zed}'`))[0]![0];
const consentIds = async () => (await db().rows(`select id from public.consent_records where subject_profile_id = '${zed}' order by id`)).map((r) => r[0]);

test.describe('STORY-065 handover (web)', () => {
  test('STORY-065 AC1 AC2 AC3 AC4 AC7 AC8 the owner makes the invite for the person, the new account takes over that profile: FS-1 shows the saved name and date, then nothing else changes id', async ({ page, browser, baseURL }) => {
    // the owner makes the invite in the app
    await signInAs(page, 'owner');
    await openFamily(page);
    await page.getByTestId('family-invite').click();
    await chooseHandover(page, ZED, WHO.caregiver.email); // R13: a handover invite is bound to the Google email of the person who will open it ("sister")
    await page.getByTestId('invite-role-caregiver').click();
    await page.getByTestId('invite-adult').check();
    await page.getByTestId('invite-create').click();
    const link = (await page.getByTestId('invite-link').innerText()).trim();
    const u = new URL(link);
    const consentBefore = await consentIds();
    const logBefore = await db().rows(`select id from public.activity_log order by id`);
    const profileCountBefore = (await db().rows(`select count(*) from public.profiles`))[0]![0];
    // the new person joins
    const fresh = await (await browser.newContext(baseURL ? { baseURL } : {})).newPage();
    await setIdentity('sister');
    await installStandIn(fresh);
    await fresh.goto(u.pathname + u.hash);
    await fresh.getByTestId('invite-join').click();
    await acceptConsent(fresh);
    // FS-1 shows what the family saved, with the hint, not the Google name
    await expect(fresh.getByTestId('about-you-title')).toBeVisible();
    await expect(fresh.getByTestId('about-handover-hint')).toHaveText('These are the details your family saved. Check them and fix anything that is wrong.');
    await expect(fresh.getByTestId('about-name')).toHaveValue(ZED);
    await expect(fresh.getByTestId('about-day')).toHaveValue(/^0?8$/);
    await expect(fresh.getByTestId('about-month')).toHaveValue(/^0?5$/);
    await expect(fresh.getByTestId('about-year')).toHaveValue('1952');
    await expect(fresh.getByTestId('about-continue')).not.toHaveAttribute('aria-disabled', 'true');
    await fresh.getByTestId('about-continue').click();
    await expect(fresh.getByTestId('home-title')).toBeVisible();
    // the same profile now has the account; no new profile; the agreement is the same row; the role is the invite's; manager grants nothing more
    const sister = await userIdOf(db(), WHO.caregiver.email);
    expect(await db().rows(`select account_id = '${sister}', full_name, date_of_birth::text from public.profiles where id = '${zed}'`)).toEqual([['t', ZED, iso(OLD_DOB)]]);
    expect((await db().rows(`select count(*) from public.profiles`))[0]![0]).toBe(profileCountBefore);
    expect(await db().rows(`select own_profile_id = '${zed}', role from public.memberships where account_id = '${sister}'`)).toEqual([['t', 'caregiver']]);
    expect(await consentIds(), 'the agreement row is the same row').toEqual(consentBefore);
    expect(await db().rows(`select count(*) from public.activity_log where action = 'handover' and profile_id = '${zed}' and actor_account_id = '${sister}'`)).toEqual([['1']]);
    expect(await db().rows(`select count(*) from public.activity_log where action = 'join' and actor_account_id = '${sister}'`)).toEqual([['1']]);
    for (const e of logBefore) expect(await db().rows(`select count(*) from public.activity_log where id = '${e[0]}'`)).toEqual([['1']]);
    // the new person's own row is first, marked "(you)", and it is the same Zed
    await openFamily(fresh);
    await expect(fresh.locator('[data-testid^="family-person-"]').first()).toContainText(`${ZED}`);
    await expect(fresh.locator('[data-testid^="family-person-"]').first()).toContainText('(you)');
    await expect(personRow(fresh, ZED)).toHaveCount(1);
    await fresh.context().close();
  });

  test('STORY-065 AC8 STORY-100 AC11 the person fixes the name and the date at FS-1: the corrections are saved on the same profile', async ({ page }) => {
    const token = await newInviteFor(db(), fam, { role: 'member', claim: zed });
    await openAndJoin(page, token);
    await expect(page.getByTestId('about-handover-hint')).toBeVisible();
    await page.getByTestId('about-name').fill('Zed R. Elder');
    await typeDate(page, 'about', typed({ y: 1951, m: 2, d: 3 }));
    await page.getByTestId('about-continue').click();
    await expect(page.getByTestId('home-title')).toBeVisible();
    expect(await db().rows(`select full_name, date_of_birth::text, account_id is not null from public.profiles where id = '${zed}'`)).toEqual([['Zed R. Elder', '1951-02-03', 't']]);
    expect(await db().rows(`select count(*) from public.profiles where full_name like 'Zed%'`)).toEqual([['1']]);
  });

  test('STORY-100 AC11 decision B a handed-over person who types a date under 18 is refused: the new account is gone, the managed profile is detached and kept exactly as it was, nothing about the refusal is stored', async ({ page, browser, baseURL }) => {
    const token = await newInviteFor(db(), fam, { role: 'member', claim: zed });
    const before = await profileRow();
    const agreements = await consentIds();
    await openAndJoin(page, token);
    await expect(page.getByTestId('about-handover-hint')).toBeVisible();
    const sister = await userIdOf(db(), WHO.caregiver.email);
    const child = CHILD_DOB();
    await typeDate(page, 'about', typed(child));
    await page.getByTestId('about-continue').click();
    await expect(page.getByTestId('about-under18-title')).toBeVisible();
    await expect(page.getByRole('alert')).toContainText('You need to be 18 to have your own sign-in. Ask a parent to add you.');
    await expect.poll(() => traceCount(db(), sister, WHO.caregiver.email)).toBe(0);
    expect(await db().rows(`select account_id is null, full_name, date_of_birth::text, relationship, managed_by = '${fam.owner.userId}' from public.profiles where id = '${zed}'`))
      .toEqual([['t', ZED, iso(OLD_DOB), 'grandparent', 't']]);
    expect(await profileRow(), 'the profile row is byte for byte what it was').toBe(before);
    expect(await consentIds(), 'the agreement is untouched').toEqual(agreements);
    expect(await db().rows(`select count(*) from public.profiles where date_of_birth = '${iso(child)}'`), 'the typed date is stored nowhere').toEqual([['0']]);
    // decision B as pinned in STORY-100_handover_refusal.test.sql: the invite stays used with the reason, loses used_by, still names the profile, and holds no email, name or date
    expect(await db().rows(`select (used_at is not null), (used_by is null), refused_reason, (claim_profile_id = '${zed}') from public.invites where claim_profile_id = '${zed}'`)).toEqual([['t', 't', 'under_18', 't']]);
    expect(await db().rows(`select count(*) from public.invites i where i::text ~* '(sister@|Sita|${iso(child)})'`), 'the invite row holds no email, name or date').toEqual([['0']]);
    await page.getByTestId('about-under18-ok').click();
    await expect(page.getByTestId('signin-google')).toBeVisible();
    // the owner still sees Zed, still without a phone
    const ownerPage = await newSessionAs(browser, baseURL, 'owner');
    await openFamily(ownerPage);
    await expect(personRow(ownerPage, ZED)).toContainText('No phone');
    await ownerPage.context().close();
  });

  test('STORY-065 AC9 a handover invite for a profile that is under 18 at redeem is refused: no account is created and the profile stays managed', async ({ page }) => {
    const token = await newInviteFor(db(), fam, { role: 'member', claim: zed });
    await db().exec(`update public.profiles set date_of_birth = '${iso(CHILD_DOB())}' where id = '${zed}'`);
    await openAndJoin(page, token);
    await expect(page.locator('h1').first()).toBeVisible();
    await expect(page.getByTestId('home-title')).toHaveCount(0);
    await expect(page.getByTestId('about-you-title')).toHaveCount(0);
    expect(await db().rows(`select count(*) from public.accounts a join auth.users u on u.id = a.id where u.email = '${WHO.caregiver.email}'`)).toEqual([['0']]);
    expect(await db().rows(`select account_id is null, managed_by = '${fam.owner.userId}' from public.profiles where id = '${zed}'`)).toEqual([['t', 't']]);
    expect(await db().rows(`select count(*) from public.memberships`)).toEqual([['1']]);
  });

  test('STORY-065 AC8 keyboard only: the person checks the saved details and confirms with Tab and Enter', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'keyboard-only run is chromium only (Safari and Firefox tab differently by platform setting)');
    const token = await newInviteFor(db(), fam, { role: 'viewer', claim: zed });
    await openAndJoin(page, token);
    await expect(page.getByTestId('about-handover-hint')).toBeVisible();
    await tabTo(page, 'about-continue');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('home-title')).toBeVisible();
    expect(await db().rows(`select role from public.memberships where own_profile_id = '${zed}'`)).toEqual([['viewer']]);
  });
});

test.describe('STORY-065 FS-1 after a handover: accessibility (web)', () => {
  for (const vp of VIEWPORTS) {
    test(`STORY-065 AC8 ${vp.name}px FS-1 with the saved details and the hint has no axe violations`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      const token = await newInviteFor(db(), fam, { role: 'member', claim: zed });
      await openAndJoin(page, token);
      await expect(page.getByTestId('about-handover-hint')).toBeVisible();
      await expectNoAxeViolations(page, `FS-1 handover ${vp.name}`);
    });
  }
});
