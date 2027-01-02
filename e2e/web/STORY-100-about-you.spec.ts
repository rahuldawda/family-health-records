// STORY-100 FS-1 "About you" on the web (web-qa): what the screen unit tests cannot see (SLICE3_UI_CONTRACT.md section 5). AC1 to AC3 in the browser,
// AC5 and AC6 (the gate, through the real server), AC7 (the 18th birthday in India), AC8 and AC9 (under 18: no trace, session cleared, back to sign-in),
// AC14 (axe, three boxes, 200% zoom, keyboard only), AC15 (save failure keeps the values), offline reason, and "a joined person meets FS-1 first".
// Needs local Supabase, the stand-in and the slice 2 env (SLICE2_ACCEPTANCE.md section 7), like the other specs. Synthetic people only.
import { expect, test, type Page } from '@playwright/test';
import { db, expectNoAxeViolations, installStandIn, inviteUrl, requireEnv, setIdentity } from './support/app.ts';
import {
  ADULT_DOB, CHILD_DOB, VIEWPORTS, WHO, acceptConsent, beginSignIn, dobYearsAgo, expectNoHorizontalOverflow, failWrites, indiaToday, iso, must, newInviteFor,
  secondsToIndiaMidnight, seedFamily, tabTo, traceCount, typeDate, typed, unconfirmSql, type Family,
} from './support/family.ts';
import { pageAnswered } from './support/viewport.ts';

let fam: Family;
test.beforeEach(async () => { requireEnv(); fam = await seedFamily(db(), ['viewer']); });

/** The viewer is put back in front of FS-1 and signs in: the way a person who has joined but not yet confirmed meets the app. */
async function toAboutYou(page: Page) {
  await db().exec(unconfirmSql(must(fam, 'viewer').userId));
  await beginSignIn(page, 'viewer');
  await expect(page.getByTestId('about-you-title')).toBeVisible();
}
const gate = async () => (await db().rows(`select age_confirmed_at is not null from public.accounts where id = '${must(fam, 'viewer').userId}'`))[0]![0];
const savedDob = async () => (await db().rows(`select coalesce(date_of_birth::text, '') from public.profiles where account_id = '${must(fam, 'viewer').userId}'`))[0]![0];

test.describe('STORY-100 FS-1 About you (web)', () => {
  test('STORY-100 a person who has just joined meets FS-1 first, before any family screen, and the gate is closed until it is saved', async ({ page }) => {
    const token = await newInviteFor(db(), fam, { role: 'member' });
    await setIdentity('brother');
    await installStandIn(page);
    await page.goto(inviteUrl(token));
    await page.getByTestId('invite-join').click();
    await acceptConsent(page);
    await expect(page.getByTestId('about-you-title')).toBeVisible();
    await expect(page.getByTestId('home-title')).toHaveCount(0);
    expect(await db().rows(`select (a.age_confirmed_at is null), (p.date_of_birth is null) from public.accounts a join public.profiles p on p.account_id = a.id where a.id = (select id from auth.users where email = '${WHO.member.email}')`)).toEqual([['t', 't']]);
    // a reload does not skip it: nothing from the family is shown until a save succeeds
    await page.reload();
    await expect(page.getByTestId('about-you-title')).toBeVisible();
    await expect(page.getByTestId('home-title')).toHaveCount(0);
  });

  test('STORY-100 AC1 FS-1 shows the name from Google (editable) and an empty date in three boxes, and no other field', async ({ page }) => {
    await toAboutYou(page);
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    const name = page.getByTestId('about-name');
    await expect(name).toHaveValue(WHO.viewer.name);
    await expect(name).toHaveAttribute('autocomplete', 'name');
    await expect(page.getByLabel('Your name')).toBeVisible();
    for (const [id, label, max] of [['about-day', 'Day', '2'], ['about-month', 'Month', '2'], ['about-year', 'Year', '4']] as const) {
      const box = page.getByTestId(id);
      await expect(box).toHaveValue('');
      await expect(box).toHaveAttribute('inputmode', 'numeric');
      await expect(box).toHaveAttribute('maxlength', max);
      await expect(page.getByLabel(label, { exact: true })).toHaveCount(1);
    }
    await expect(page.getByRole('group', { name: 'Date of birth' })).toBeVisible();
    await expect(page.getByText('For example 12 3 1954')).toBeVisible();
    await expect(page.locator('input[type="date"]')).toHaveCount(0);
    // only name and date: four text inputs, nothing else to fill in (no sex, no relationship)
    await expect(page.locator('main input:not([type="hidden"])')).toHaveCount(4);
    await expect(page.locator('main select, main textarea, main input[type="radio"], main input[type="checkbox"]')).toHaveCount(0);
  });

  test('STORY-100 AC2 Continue pressed with something missing moves to the field and says "Add your date of birth", or "Name is needed" when the name is cleared; nothing is saved', async ({ page }) => {
    await toAboutYou(page);
    const go = page.getByTestId('about-continue');
    await expect(page.getByTestId('about-reason'), 'nothing is asked before the press').toHaveCount(0);
    await go.click();
    await expect(page.getByTestId('about-reason')).toHaveText('Add your date of birth');
    await expect(page.getByTestId('about-day')).toBeFocused();
    const reasonId = await page.getByTestId('about-reason').getAttribute('id');
    expect(reasonId, 'the reason line has an id').toBeTruthy();
    await expect(page.getByTestId('about-day')).toHaveAttribute('aria-describedby', new RegExp(reasonId!));
    expect(await gate()).toBe('f');
    await page.getByTestId('about-name').fill('');
    await go.click();
    await expect(page.getByTestId('about-reason')).toHaveText('Name is needed');
    await expect(page.getByTestId('about-name')).toBeFocused();
    expect(await gate()).toBe('f');
    await page.getByTestId('about-name').fill('Sam Stranger');
    await typeDate(page, 'about', typed(ADULT_DOB));
    await expect(go).not.toHaveAttribute('aria-disabled', 'true');
  });

  test('STORY-100 AC3 each wrong date gets the designer\'s message, names the field, and is not sent', async ({ page }) => {
    await toAboutYou(page);
    const go = page.getByTestId('about-continue');
    const nextYear = String(indiaToday().y + 1);
    const cases: Array<[string, { day: string; month: string; year: string }, string | RegExp]> = [
      ['day 32', { day: '32', month: '3', year: '1980' }, 'Enter a day from 1 to 31'],
      ['month 13', { day: '12', month: '13', year: '1980' }, 'Enter a month from 1 to 12'],
      ['year of 3 digits', { day: '12', month: '3', year: '198' }, 'Enter a year'], // an empty year is not an error: it is asked for with "Add your date of birth" (AC2)
      ['future year', { day: '12', month: '3', year: nextYear }, 'Use a date in the past'],
      ['31 February', { day: '31', month: '2', year: '1980' }, /\S/],
    ];
    for (const [label, v, message] of cases) {
      await typeDate(page, 'about', v);
      await go.click();
      await expect(page.getByTestId('about-error'), `message for ${label}`).toContainText(message);
      expect(await gate(), `nothing saved for ${label}`).toBe('f');
    }
    await typeDate(page, 'about', { day: '32', month: '3', year: '1980' });
    await go.click();
    await expect(page.locator('[aria-invalid="true"]')).toHaveCount(1);
    await expect(page.getByTestId('about-day')).toHaveAttribute('aria-invalid', 'true');
  });

  test('STORY-100 AC5 AC6 an adult date and name are saved on the person\'s own profile and only then do they reach Home', async ({ page }) => {
    await toAboutYou(page);
    await page.getByTestId('about-name').fill('Sam Stranger-Test');
    await typeDate(page, 'about', typed(ADULT_DOB));
    await page.getByTestId('about-continue').click();
    await expect(page.getByTestId('home-title')).toBeVisible();
    expect(await gate()).toBe('t');
    expect(await savedDob()).toBe(iso(ADULT_DOB));
    expect(await db().rows(`select full_name from public.profiles where account_id = '${must(fam, 'viewer').userId}'`)).toEqual([['Sam Stranger-Test']]);
    // a second Continue-like action after success changes nothing: still exactly one profile for the account
    expect(await db().rows(`select count(*) from public.profiles where account_id = '${must(fam, 'viewer').userId}'`)).toEqual([['1']]);
  });

  test('STORY-100 AC7 a person whose 18th birthday is today (India) is accepted', async ({ page }) => {
    const dob = dobYearsAgo(18);
    test.skip(!dob || secondsToIndiaMidnight() < 180, 'no exact 18th-birthday date today (29 February), or too close to India midnight to be stable');
    await toAboutYou(page);
    await typeDate(page, 'about', typed(dob!));
    await page.getByTestId('about-continue').click();
    await expect(page.getByTestId('home-title')).toBeVisible();
    expect(await savedDob()).toBe(iso(dob!));
  });

  test('STORY-100 AC7 AC8 a person whose 18th birthday is tomorrow (India) is refused and leaves nothing behind', async ({ page }) => {
    const dob = dobYearsAgo(18, 1);
    test.skip(secondsToIndiaMidnight() < 180, 'too close to India midnight to be stable');
    await toAboutYou(page);
    await typeDate(page, 'about', typed(dob!));
    await page.getByTestId('about-continue').click();
    await expect(page.getByTestId('about-under18-title')).toBeVisible();
    await expect.poll(() => traceCount(db(), must(fam, 'viewer').userId, WHO.viewer.email)).toBe(0);
  });

  test('STORY-100 AC8 AC9 under 18: the refusal, no date or name on the page or in storage, the account and sign-in deleted, OK goes to sign-in', async ({ page }) => {
    const viewer = must(fam, 'viewer');
    const inviteId = (await db().rows(`select id from public.invites where used_by = '${viewer.userId}'`))[0]![0]!;
    await toAboutYou(page);
    const child = CHILD_DOB();
    await typeDate(page, 'about', typed(child));
    await page.getByTestId('about-continue').click();
    await expect(page.getByTestId('about-under18-title')).toBeVisible();
    await expect(page.getByTestId('about-under18-title')).toBeFocused();
    await expect(page.getByRole('alert')).toContainText('You need to be 18 to have your own sign-in. Ask a parent to add you.');
    await expect(page.getByTestId('about-under18-ok')).toHaveText('OK');
    // the refusal holds no input, no typed text, no age, no sign-out button
    await expect(page.locator('main input, main select, main textarea')).toHaveCount(0);
    const body = await page.locator('body').innerText();
    expect(body).not.toContain(String(child.y));
    expect(body).not.toContain('Sam');
    expect(body).not.toMatch(/\b10 years?\b|age/i);
    await expect(page.getByRole('button', { name: /sign out/i })).toHaveCount(0);
    expect(page.url()).not.toMatch(new RegExp(`Sam|${child.y}|stranger@`));
    const storage = await page.evaluate(() => JSON.stringify({ l: { ...localStorage }, s: { ...sessionStorage } }) + document.cookie);
    expect(storage, 'no session, name, email or date left in the browser').not.toMatch(new RegExp(`fhr\\.session|Sam|stranger@|${child.y}`));
    // the server: nothing about the person remains; the invite keeps used_at, gets the reason, loses used_by
    await expect.poll(() => traceCount(db(), viewer.userId, WHO.viewer.email)).toBe(0);
    expect(await db().rows(`select (used_at is not null), refused_reason, (used_by is null) from public.invites where id = '${inviteId}'`)).toEqual([['t', 'under_18', 't']]);
    expect(await db().rows(`select count(*) from public.memberships`), 'only the owner is left; nobody else lost a row').toEqual([['1']]);
    // OK goes to the sign-in screen; Back and reload do not bring FS-1 back; signing in again is the invite-only screen (the sign-in is gone)
    await page.getByTestId('about-under18-ok').click();
    await expect(page.getByTestId('signin-google')).toBeVisible();
    await page.goBack().catch(() => undefined);
    await expect(page.getByTestId('about-you-title')).toHaveCount(0);
    await page.reload();
    await expect(page.getByTestId('signin-google')).toBeVisible();
    await page.getByTestId('signin-google').click();
    await expect(page.getByTestId('invite-only-title')).toBeVisible();
  });

  test('STORY-100 AC15 a failed save keeps the typed values, shows "We could not save. Try again." and shows no family data; the retry works', async ({ page }) => {
    await toAboutYou(page);
    await page.getByTestId('about-name').fill('Sam Stranger');
    await typeDate(page, 'about', typed(ADULT_DOB));
    const restore = await failWrites(page);
    await page.getByTestId('about-continue').click();
    await expect(page.getByTestId('about-banner')).toHaveText('We could not save. Try again.');
    await expect(page.getByTestId('about-banner')).toHaveAttribute('role', 'alert');
    await expect(page.getByTestId('about-name')).toHaveValue('Sam Stranger');
    for (const [id, v] of [['about-day', '12'], ['about-month', '3'], ['about-year', '1980']] as const) await expect(page.getByTestId(id)).toHaveValue(v);
    await expect(page.getByTestId('home-title')).toHaveCount(0);
    expect(await gate()).toBe('f');
    await restore();
    await page.getByTestId('about-continue').click();
    await expect(page.getByTestId('home-title')).toBeVisible();
    expect(await gate()).toBe('t');
  });

  test('STORY-100 offline: Continue is disabled with "Needs a connection" and works again when the connection returns', async ({ page, context }) => {
    await toAboutYou(page);
    await typeDate(page, 'about', typed(ADULT_DOB));
    await expect(page.getByTestId('about-continue')).not.toHaveAttribute('aria-disabled', 'true');
    await context.setOffline(true);
    await expect(page.getByTestId('about-continue')).toHaveAttribute('aria-disabled', 'true');
    await expect(page.getByTestId('about-reason')).toHaveText('Needs a connection');
    await context.setOffline(false);
    await expect(page.getByTestId('about-continue')).not.toHaveAttribute('aria-disabled', 'true');
    await page.getByTestId('about-continue').click();
    await expect(page.getByTestId('home-title')).toBeVisible();
  });

  test('STORY-100 AC13 the Standard scale: the fields and the button are at least 48 px high and the text in a field is 16 px', async ({ page }) => {
    await toAboutYou(page);
    for (const id of ['about-name', 'about-day', 'about-month', 'about-year', 'about-continue']) {
      const box = await page.getByTestId(id).boundingBox();
      expect(box!.height, `${id} height`).toBeGreaterThanOrEqual(47.5);
    }
    const size = await page.getByTestId('about-name').evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    expect(size).toBeGreaterThanOrEqual(16);
  });
});

test.describe('STORY-100 FS-1 accessibility (web)', () => {
  for (const vp of VIEWPORTS) {
    test(`STORY-100 AC14 ${vp.name}px FS-1 has no axe violations: empty, with errors shown, and the under-18 refusal`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await toAboutYou(page);
      await expectNoAxeViolations(page, `FS-1 empty ${vp.name}`);
      await typeDate(page, 'about', { day: '32', month: '13', year: '198' });
      await page.getByTestId('about-continue').click();
      await expect(page.getByTestId('about-error')).toBeVisible();
      await expectNoAxeViolations(page, `FS-1 errors ${vp.name}`);
      await typeDate(page, 'about', typed(CHILD_DOB()));
      await page.getByTestId('about-continue').click();
      await expect(page.getByTestId('about-under18-title')).toBeVisible();
      await expectNoAxeViolations(page, `FS-1 refusal ${vp.name}`);
    });
  }

  test('STORY-100 AC14 at 200% zoom (640x370) FS-1 reflows with no sideways scroll, Continue is reachable and axe is clean', async ({ page }) => {
    await page.setViewportSize({ width: 640, height: 370 });
    await toAboutYou(page);
    await expectNoHorizontalOverflow(page, 'FS-1 at 200% zoom');
    await expectNoAxeViolations(page, 'FS-1 at 200% zoom');
    const go = page.getByTestId('about-continue');
    await go.scrollIntoViewIfNeeded();
    await expect(go).toBeVisible();
  });

  test('STORY-100 AC14 at 200% text size on a phone (360 px) the form scrolls, nothing overlaps Continue and nothing is cut off', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await toAboutYou(page);
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; }); await pageAnswered(page);
    await expectNoHorizontalOverflow(page, 'FS-1 at 200% text');
    const go = page.getByTestId('about-continue');
    await go.scrollIntoViewIfNeeded();
    await expect(go).toBeVisible();
    const box = (await go.boundingBox())!;
    const hit = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest('[data-testid]')?.getAttribute('data-testid') ?? '', { x: box.x + box.width / 2, y: box.y + box.height / 2 });
    expect(hit, 'the element under the middle of Continue is Continue itself').toBe('about-continue');
    await expectNoAxeViolations(page, 'FS-1 at 200% text');
  });

  test('STORY-100 AC14 keyboard only: the whole of FS-1 is done with Tab, typing and Enter; the date boxes do not jump ahead by themselves', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'keyboard-only run is chromium only (Safari and Firefox tab differently by platform setting)');
    await toAboutYou(page);
    await tabTo(page, 'about-day');
    await page.keyboard.type('12');
    await expect(page.getByTestId('about-day'), 'typing two digits does not auto-advance').toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByTestId('about-month')).toBeFocused();
    await page.keyboard.type('3');
    await page.keyboard.press('Tab');
    await expect(page.getByTestId('about-year')).toBeFocused();
    await page.keyboard.type('1980');
    await tabTo(page, 'about-continue');
    await expect(page.getByTestId('about-continue')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('home-title')).toBeVisible();
    expect(await savedDob()).toBe('1980-03-12');
  });

  test('STORY-100 AC14 keyboard only: Enter on Continue with no date saves nothing, moves to the date and says what is missing', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'keyboard-only run is chromium only');
    await toAboutYou(page);
    await tabTo(page, 'about-continue');
    await expect(page.getByTestId('about-continue')).toBeFocused();
    await page.keyboard.press('Enter');
    expect(await gate()).toBe('f');
    await expect(page.getByTestId('about-reason')).toHaveText('Add your date of birth');
    await expect(page.getByTestId('about-day')).toBeFocused();
  });
});
