// STORY-088 on the web (web-qa): "Delete my account" (CN-7) through the browser, against the real functions and database. The delete row last in the privacy list, explain then confirm
// (Keep first, first focus on Keep), the request accepted and the person signed out, "Request received" with both dates from the server (Q6: +7 and +30 days), signing in again shows only the
// pending screen with +23 and +7 days and Keep cancels the request (and then a consent step, S4-10 decision), from day 8 no Keep, the owner who must transfer or who still looks after managed
// people (Q3 managed_profiles_remain), offline, the public /delete-account page unchanged, axe at 360/768/1280 and a keyboard-only run. Synthetic people only. Contract: docs/testing/s4/S4-10.md.
// Needs local Supabase, the stand-in and the functions (pnpm test:local web --grep STORY-088 starts them).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { fn, idToken, signIn } from '../support/flow.ts';
import { randomToken } from '../support/seed.ts';
import { db, expectNoAxeViolations, requireEnv } from './support/app.ts';
import { openSettingsByMore, tabToSettingsByMore } from './support/settings.ts';
import { WHO, addManagedAdult, beginSignIn, expectNoHorizontalOverflow, seedFamily, signInAs, tabTo, VIEWPORTS, must, type Family, type Role } from './support/family.ts';

let fam: Family;
test.beforeEach(async () => { requireEnv(); test.setTimeout(90_000); });

// ---------------------------------------------------------------------------------------------------------------------------- helpers
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY = 86_400_000;
/** "20 Dec 2026" for a moment, in India and in UTC (the two places the app's formatter may use), so the check holds whichever it is. en-IN may write "Sept". */
const forms = (ms: number) => new Set([0, 5.5 * 3600_000].map((shift) => { const d = new Date(ms + shift); return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`; }));
const dateIn = (text: string, after: string): string => {
  const m = new RegExp(`${after}[^0-9]*(\\d{1,2}) ([A-Z][a-z]{2,4}) (\\d{4})`).exec(text);
  if (!m) throw new Error(`no date after "${after}"`);
  return `${Number(m[1])} ${m[2]!.slice(0, 3)} ${m[3]}`;
};
const requestedAtMs = async (userId: string) => Math.round(Number((await db().rows(`select extract(epoch from requested_at) from public.deletion_requests where account_id = '${userId}'`))[0]![0]) * 1000);
const requests = async (userId: string) => (await db().rows(`select count(*), count(cancelled_at) from public.deletion_requests where account_id = '${userId}'`))[0]!.map(Number);

async function tokenFor(role: Role): Promise<string> {
  const nonce = randomToken();
  const r = await signIn(await idToken(WHO[role].identity as 'owner', nonce), nonce);
  if (r.status !== 200) throw new Error(`sign-in answered ${r.status}`);
  return ((await r.json()) as { access_token: string }).access_token;
}
/** The request made through the real function, as the app would, for the tests that start from "a request is under way". */
async function requestDeletionApi(role: Role) {
  const r = await fn('request-account-deletion', { channel: 'web' }, { authorization: `Bearer ${await tokenFor(role)}` });
  if (r.status !== 200) throw new Error(`request-account-deletion answered ${r.status}`);
}
async function openPrivacy(page: Page) {
  await openSettingsByMore(page);
  await page.getByTestId('settings-your-privacy').click();
  await expect(page.getByTestId('consent-agreed')).toBeVisible();
}
async function openDelete(page: Page) {
  await openPrivacy(page);
  await page.getByTestId('consent-delete-account').click();
  await expect(page.getByTestId('delete-start')).toBeVisible();
}
async function confirmDelete(page: Page) {
  await page.getByTestId('delete-start').click();
  await expect(page.getByTestId('delete-confirm')).toBeVisible();
  await page.getByTestId('delete-confirm').click();
}

// ----------------------------------------------------------------------------------------------------------------- the row and the steps
test.describe('STORY-088 the delete row and the two steps (AC1)', () => {
  for (const role of ['owner', 'caregiver', 'member', 'viewer'] as const) {
    test(`STORY-088 AC1 the ${role} finds "Delete my account" as the last row of "Your privacy", and Keep my account comes before Delete`, async ({ page }) => {
      fam = await seedFamily(db(), ['caregiver', 'member', 'viewer']);
      await signInAs(page, role);
      await openPrivacy(page);
      const rows = page.locator('ul.rows > li');
      await expect(rows.last().getByTestId('consent-delete-account')).toBeVisible();
      await rows.last().getByTestId('consent-delete-account').click();
      await expect(page.getByTestId('delete-start')).toBeVisible();
      const order = await page.locator('[data-testid="delete-download-first"], [data-testid="delete-keep"], [data-testid="delete-start"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')));
      expect(order, 'the safe choices come first in the page').toEqual(['delete-download-first', 'delete-keep', 'delete-start']);
      const text = await page.locator('main').innerText();
      for (const s of ['Delete your account', 'Reports you added for other people stay with them.', 'within 23 days', 'within 30 days', 'You can change your mind for 7 days.',
        'Consent you recorded for someone else stays with that person, without your name.']) expect(text).toContain(s);
      expect(text).not.toMatch(/papers/i); expect(text).not.toContain('Your own reports are removed.');
      // Keep my account goes back and nothing was requested
      await page.getByTestId('delete-keep').click();
      await expect(page.getByTestId('consent-agreed')).toBeVisible();
      expect(await requests(must(fam, role).userId)).toEqual([0, 0]);
    });
  }

  test('STORY-088 AC1 the confirm dialog asks "Delete your account? After 7 days this cannot be undone.", the first focus is "Keep my account", and Keep leaves nothing requested', async ({ page }) => {
    fam = await seedFamily(db(), ['caregiver']);
    await signInAs(page, 'caregiver');
    await openDelete(page);
    await page.getByTestId('delete-start').click();
    await expect(page.getByText('Delete your account? After 7 days this cannot be undone.')).toBeVisible();
    await expect(page.getByTestId('delete-cancel')).toHaveText('Keep my account');
    await expect(page.getByTestId('delete-cancel'), 'first focus is the safe button').toBeFocused();
    await expect(page.getByTestId('delete-confirm')).toHaveText('Delete my account');
    await page.getByTestId('delete-cancel').click();
    await expect(page.getByTestId('delete-start')).toBeVisible();
    expect(await requests(must(fam, 'caregiver').userId)).toEqual([0, 0]);
  });
});

// ------------------------------------------------------------------------------------------------------------------------ the request
test.describe('STORY-088 the request (AC1, AC9, AC11)', () => {
  test('STORY-088 AC9 AC11 confirming sends one request, signs the person out, and "Request received" shows "change your mind until" (+7 days) and "fully deleted by" (+30 days) from the server', async ({ page }) => {
    fam = await seedFamily(db(), ['caregiver', 'member']);
    const sita = must(fam, 'caregiver');
    await signInAs(page, 'caregiver');
    await openDelete(page);
    await confirmDelete(page);
    await expect(page.getByTestId('delete-done-dates')).toBeVisible();
    await expect(page.locator('main h1')).toHaveText('Request received.');
    expect(await requests(sita.userId), 'one request, not cancelled').toEqual([1, 0]);
    const t = await requestedAtMs(sita.userId);
    const text = await page.locator('main').innerText();
    expect(forms(t + 7 * DAY).has(dateIn(text, 'You can change your mind until')), 'until = request + 7 days').toBe(true);
    expect(forms(t + 30 * DAY).has(dateIn(text, 'fully deleted by')), 'fully deleted by = request + 30 days').toBe(true);
    expect(text).not.toMatch(/\d{4}-\d{2}-\d{2}T|e-?mail/i);
    // consent is withdrawn and every session is gone on the server
    expect(await db().rows(`select count(*) from public.consent_records where account_id = '${sita.userId}' and subject_profile_id is null and withdrawn_at is null and kind <> 'disclaimer'`)).toEqual([['0']]);
    expect(await db().rows(`select count(*) from auth.sessions where user_id = '${sita.userId}'`)).toEqual([['0']]);
    // OK ends on the sign-in screen: the person is signed out, and a new tab at "/" does not open the family
    await page.getByTestId('delete-done-ok').click();
    await expect(page.getByTestId('signin-google')).toBeVisible();
    await expect(page.getByTestId('home-title')).toHaveCount(0);
    const other = await page.context().newPage();
    await other.goto('/');
    await expect(other.getByTestId('signin-google')).toBeVisible();
    // nothing is purged at request time (the 7 days to change one's mind): all three memberships are still there
    expect(await db().rows(`select count(*) from public.memberships`)).toEqual([['3']]);
  });

  test('STORY-088 the request goes out once: no second request from a double tap on "Delete my account"', async ({ page }) => {
    fam = await seedFamily(db(), ['caregiver']);
    await signInAs(page, 'caregiver');
    await openDelete(page);
    let sent = 0;
    page.on('request', (r) => { if (r.url().includes('/functions/v1/request-account-deletion') && r.method() === 'POST') sent++; });
    await page.getByTestId('delete-start').click();
    await page.getByTestId('delete-confirm').dblclick();
    await expect(page.getByTestId('delete-done-dates')).toBeVisible();
    expect(sent).toBe(1);
    expect(await requests(must(fam, 'caregiver').userId)).toEqual([1, 0]);
  });
});

// ------------------------------------------------------------------------------------------------------------------------ signing in again
test.describe('STORY-088 signing in again with a request under way (AC12, Q6)', () => {
  test('STORY-088 AC12 the person sees only "deleted by <+23 days>" and "keep it until <+7 days>" with Keep my account, and no family data', async ({ page }) => {
    fam = await seedFamily(db(), ['caregiver']);
    const sita = must(fam, 'caregiver');
    await requestDeletionApi('caregiver');
    await beginSignIn(page, 'caregiver');
    await expect(page.getByTestId('pending-by')).toBeVisible();
    const t = await requestedAtMs(sita.userId);
    expect(forms(t + 23 * DAY).has(dateIn(await page.getByTestId('pending-by').innerText(), 'deleted by')), 'deleted by = +23 days').toBe(true);
    expect(forms(t + 7 * DAY).has(dateIn(await page.getByTestId('pending-until').innerText(), 'keep it until')), 'keep it until = +7 days').toBe(true);
    await expect(page.getByTestId('pending-keep')).toHaveText('Keep my account');
    await expect(page.getByTestId('pending-signout')).toHaveText('Sign out');
    await expect(page.getByTestId('home-title')).toHaveCount(0);
    await expect(page.getByTestId('settings-open')).toHaveCount(0);
    await expect(page.getByTestId('nav-more')).toHaveCount(0);
    expect(await page.locator('main').innerText()).not.toContain(WHO.owner.name);
    // Sign out returns to the sign-in screen and the request stays
    await page.getByTestId('pending-signout').click();
    await expect(page.getByTestId('signin-google')).toBeVisible();
    expect(await requests(sita.userId)).toEqual([1, 0]);
  });

  test('STORY-088 AC12 Keep my account cancels the request, and the person then meets a consent step, not the family', async ({ page }) => {
    fam = await seedFamily(db(), ['caregiver']);
    const sita = must(fam, 'caregiver');
    await requestDeletionApi('caregiver');
    await beginSignIn(page, 'caregiver');
    await page.getByTestId('pending-keep').click();
    await expect.poll(() => requests(sita.userId), { message: 'the request is cancelled' }).toEqual([1, 1]);
    // consent was withdrawn by the request and is not restored (append-only): the person agrees again before anything of the family is drawn
    await expect(page.getByTestId('consent-step'), 'a consent step follows Keep').toBeVisible();
    await expect(page.getByTestId('home-title')).toHaveCount(0);
    expect(await db().rows(`select count(*) from public.consent_records where account_id = '${sita.userId}' and subject_profile_id is null and withdrawn_at is null and kind <> 'disclaimer'`), 'consent is not restored by Keep').toEqual([['0']]);
  });

  test('STORY-088 AC12 from day 8 there is no "Keep my account" and no date to change your mind: "deleted by" and "fully deleted by" and the way out', async ({ page }) => {
    fam = await seedFamily(db(), ['caregiver']);
    const sita = must(fam, 'caregiver');
    await requestDeletionApi('caregiver');
    await db().exec(`update public.deletion_requests set requested_at = requested_at - interval '8 days' where account_id = '${sita.userId}'`);
    await beginSignIn(page, 'caregiver');
    await expect(page.getByTestId('pending-by')).toBeVisible();
    await expect(page.getByTestId('pending-keep')).toHaveCount(0);
    await expect(page.getByTestId('pending-until')).toHaveCount(0);
    const t = await requestedAtMs(sita.userId);
    const text = await page.locator('main').innerText();
    expect(forms(t + 23 * DAY).has(dateIn(text, 'deleted by'))).toBe(true);
    expect(forms(t + 30 * DAY).has(dateIn(text, 'fully deleted by'))).toBe(true);
    expect(text).not.toContain('Keep my account');
    await expect(page.getByTestId('pending-signout')).toBeVisible();
    expect(await requests(sita.userId)).toEqual([1, 0]);
  });
});

// ------------------------------------------------------------------------------------------------------------------------ owners
test.describe('STORY-088 the owner (AC10, Q3)', () => {
  test('STORY-088 AC10 an owner with other members is told to transfer ownership first, nothing is requested, and they stay signed in', async ({ page }) => {
    fam = await seedFamily(db(), ['member']);
    await signInAs(page, 'owner');
    await openDelete(page);
    await confirmDelete(page);
    await expect(page.getByText('You are the owner. Transfer ownership first.')).toBeVisible();
    await expect(page.getByTestId('delete-transfer')).toHaveText('Transfer ownership');
    await expect(page.getByTestId('delete-start')).toHaveCount(0);
    await expect(page.getByTestId('delete-confirm')).toHaveCount(0);
    expect(await requests(fam.owner.userId)).toEqual([0, 0]);
    await page.getByTestId('delete-transfer').click();
    await expect(page.getByTestId('transfer-cta'), 'the transfer screen opens').toBeVisible();
  });

  test('STORY-088 Q3 a sole owner who still looks after managed people sees managed_profiles_remain in words with the count, nothing is requested, and "Go to People" opens the family', async ({ page }) => {
    fam = await seedFamily(db(), []);
    await addManagedAdult(db(), fam, { name: 'Nani Synthetic', dob: { y: 1950, m: 3, d: 12 }, relationship: 'parent' });
    await addManagedAdult(db(), fam, { name: 'Dadu Synthetic', dob: { y: 1948, m: 7, d: 2 }, relationship: 'parent' });
    await signInAs(page, 'owner');
    await openDelete(page);
    await confirmDelete(page);
    await expect(page.getByTestId('delete-managed')).toHaveText((JSON.parse(readFileSync(resolve(import.meta.dirname, '../../packages/i18n/locales/en/delete.json'), 'utf8')) as { del: { managed_other: string } }).del.managed_other.replace('{{count}}', '2'));
    await expect(page.getByTestId('delete-start')).toHaveCount(0);
    await expect(page.getByTestId('delete-confirm')).toHaveCount(0);
    expect(await requests(fam.owner.userId), 'nothing was requested').toEqual([0, 0]);
    expect(await db().rows(`select count(*) from public.consent_records where account_id = '${fam.owner.userId}' and subject_profile_id is null and withdrawn_at is null and kind <> 'disclaimer'`), 'own consent untouched').toEqual([['2']]);
    await page.getByTestId('delete-managed-open').click();
    await expect(page.getByTestId('family-title')).toBeVisible();
  });
});

// ------------------------------------------------------------------------------------------------------------------------ offline
test.describe('STORY-088 offline (edge case)', () => {
  test('STORY-088 offline: confirming says "Needs a connection" with a way to try again, nothing is requested, and the person stays signed in', async ({ page, context }) => {
    fam = await seedFamily(db(), ['caregiver']);
    await signInAs(page, 'caregiver');
    await openDelete(page); // fully loaded first; only then does the network go away
    await context.setOffline(true);
    await confirmDelete(page);
    await expect(page.getByTestId('delete-offline')).toHaveText('Needs a connection');
    await expect(page.getByTestId('delete-done-dates')).toHaveCount(0);
    await context.setOffline(false);
    expect(await requests(must(fam, 'caregiver').userId)).toEqual([0, 0]);
    await page.getByTestId('delete-retry').click();
    await expect(page.getByTestId('delete-start')).toBeVisible();
    await expect(page.getByTestId('signin-google'), 'still signed in').toHaveCount(0);
  });
});

// ------------------------------------------------------------------------------------------------------------------------ the public page
test.describe('STORY-088 the public /delete-account page is unchanged', () => {
  test('STORY-088 /delete-account (no sign-in) still shows the public explanation from the catalogue, with no delete button and no request form', async ({ page }) => {
    const policy = JSON.parse(readFileSync(resolve(import.meta.dirname, '../../packages/i18n/locales/en/policy.json'), 'utf8')) as { deleteAccount: Record<string, string> };
    const d = policy.deleteAccount;
    await page.goto('/delete-account');
    await expect(page.locator('main h1')).toHaveText(d.title!);
    const text = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
    for (const k of ['body', 'b1', 'b2', 'b3', 'b4', 'told', 'keptTitle', 'kept', 'askTitle', 'ask']) expect(text, `deleteAccount.${k}`).toContain(d[k]!.replace(/\s+/g, ' '));
    await expect(page.getByTestId('delete-start')).toHaveCount(0);
    await expect(page.getByTestId('delete-confirm')).toHaveCount(0);
    await expect(page.locator('main form, main input')).toHaveCount(0);
    expect(new URL(page.url()).pathname).toBe('/delete-account');
    await expectNoAxeViolations(page, 'public /delete-account');
  });

  test('STORY-088 the signed-in delete screen has its own address, so /delete-account stays the public page for a signed-in person too', async ({ page }) => {
    fam = await seedFamily(db(), ['caregiver']);
    await signInAs(page, 'caregiver');
    await page.goto('/delete-account');
    await expect(page.locator('main h1')).toHaveText('Delete your account');
    await expect(page.getByTestId('delete-start')).toHaveCount(0);
    await expect(page.getByTestId('delete-confirm')).toHaveCount(0);
  });
});

// ------------------------------------------------------------------------------------------------------------------------ axe, reflow, keyboard
test.describe('STORY-088 axe, reflow and keyboard', () => {
  const boxes = [...VIEWPORTS.map((v) => ({ name: `${v.name} px`, width: v.width, height: v.height })), { name: '200% zoom (640x370)', width: 640, height: 370 }];
  for (const vp of boxes) {
    test.describe(`STORY-088 at ${vp.name}`, () => {
      test.use({ viewport: { width: vp.width, height: vp.height } });
      test(`STORY-088 axe is clean and nothing scrolls sideways on the explain step, the dialog, "Request received" and the pending screen at ${vp.name}`, async ({ page }) => {
        fam = await seedFamily(db(), ['caregiver']);
        await signInAs(page, 'caregiver');
        await openDelete(page);
        await expectNoHorizontalOverflow(page, `explain at ${vp.name}`);
        await expectNoAxeViolations(page, `explain at ${vp.name}`);
        await page.getByTestId('delete-start').click();
        await expect(page.getByTestId('delete-confirm')).toBeVisible();
        await expectNoAxeViolations(page, `confirm at ${vp.name}`);
        await page.getByTestId('delete-confirm').click();
        await expect(page.getByTestId('delete-done-dates')).toBeVisible();
        await expectNoHorizontalOverflow(page, `done at ${vp.name}`);
        await expectNoAxeViolations(page, `done at ${vp.name}`);
        await page.getByTestId('delete-done-ok').click();
        await page.getByTestId('signin-google').click();
        await expect(page.getByTestId('pending-by')).toBeVisible();
        await expectNoHorizontalOverflow(page, `pending at ${vp.name}`);
        await expectNoAxeViolations(page, `pending at ${vp.name}`);
      });
    });
  }

  test('STORY-088 keyboard only: Tab and Enter reach "Delete my account", the first focus is Keep, and the request goes through to "Request received"', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'keyboard-only run is chromium only (Safari and Firefox tab differently by platform setting)');
    fam = await seedFamily(db(), ['caregiver']);
    await signInAs(page, 'caregiver');
    await tabToSettingsByMore(page);
    await tabTo(page, 'settings-your-privacy');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('consent-agreed')).toBeVisible();
    await tabTo(page, 'consent-delete-account');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('delete-start')).toBeVisible();
    await tabTo(page, 'delete-start');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('delete-cancel')).toBeFocused();
    await tabTo(page, 'delete-confirm');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('delete-done-dates')).toBeVisible();
    await tabTo(page, 'delete-done-ok');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('signin-google')).toBeVisible();
    expect(await requests(must(fam, 'caregiver').userId)).toEqual([1, 0]);
  });
});
