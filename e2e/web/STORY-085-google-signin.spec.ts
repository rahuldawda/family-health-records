// STORY-085 AC1, AC2, AC3, AC5 and STORY-086 AC1 (the invite-only screen) in the browser, against local Supabase with the
// stand-in provider (OD-019). The owner also checks real Google sign-in by hand each release; nothing here proves that.
// Contract: SLICE2_ACCEPTANCE.md section 7 (routes, test ids, build flag).
import { expect, test } from '@playwright/test';
import { counts, freshFamily, joinThroughFlow } from '../support/flow.ts';
import { IDENTITIES } from '../support/standin-oidc.ts';
import { db, expectNoAxeViolations, installStandIn, requireEnv, setIdentity } from './support/app.ts';
import { openSettingsByMore } from './support/settings.ts';

test.describe.configure({ mode: 'serial' });
test.beforeAll(async () => { requireEnv(); await freshFamily(db()); await joinThroughFlow(db(), 'sister'); });
test.beforeEach(async ({ page }) => {
  await setIdentity('sister');
  page.on('dialog', (d) => { throw new Error(`unexpected dialog: ${d.type()}`); });
});

test.describe('STORY-085 sign in with Google (web)', () => {
  test('STORY-085 AC1 a signed-out visitor sees one "Continue with Google" button and no other sign-in method, with no axe violations', async ({ page }) => {
    await installStandIn(page);
    await page.goto('/');
    await expect(page.getByTestId('signin-google')).toHaveCount(1);
    await expect(page.getByTestId('signin-google')).toHaveText(/Continue with Google/);
    await expect(page.locator('input[type=password], input[type=email]')).toHaveCount(0);
    await expect(page.getByText(/apple|facebook|passkey|password/i)).toHaveCount(0);
    await expectNoAxeViolations(page, 'sign-in screen');
  });

  test('STORY-085 AC2 a member who completes Google sign-in is signed in and the app opens Home', async ({ page }) => {
    await installStandIn(page);
    await page.goto('/');
    await page.getByTestId('signin-google').click();
    await expect(page.getByTestId('home-title')).toHaveAccessibleName(/^Showing: /); // the person Home shows is its title (STORY-133)
    await expect(page.getByTestId('signin-google')).toHaveCount(0);
    await page.reload();
    await expect(page.getByTestId('home-title'), 'the session survives a reload').toBeVisible();
  });

  test('STORY-085 AC3 cancelling the Google prompt returns to the sign-in screen with no error dialog and the button still works', async ({ page }) => {
    const google = await installStandIn(page);
    await setIdentity('cancel');
    await page.goto('/');
    await page.getByTestId('signin-google').click();
    await expect.poll(google.calls).toBe(1);
    await expect(page.getByTestId('signin-google')).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(page.getByTestId('home-title')).toHaveCount(0);
    await setIdentity('sister');
    await page.getByTestId('signin-google').click();
    await expect(page.getByTestId('home-title')).toBeVisible();
  });

  test('STORY-085 M11 after sign-out the refresh token the browser held is refused by the server (400): the session cannot be revived', async ({ page }) => {
    let refreshToken = '';
    page.on('response', async (res) => {
      if (res.url().includes('/auth/v1/token') && res.ok()) { try { refreshToken = ((await res.json()) as { refresh_token?: string }).refresh_token ?? refreshToken; } catch { /* not JSON */ } }
    });
    await installStandIn(page);
    await page.goto('/');
    await page.getByTestId('signin-google').click();
    await expect(page.getByTestId('home-title')).toBeVisible();
    await openSettingsByMore(page);
    await page.getByTestId('signout-button').click();
    await expect(page.getByTestId('signin-google')).toBeVisible();
    expect(refreshToken).not.toBe('');
    const again = await fetch(`${process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321'}/auth/v1/token?grant_type=refresh_token`, { method: 'POST', headers: { 'content-type': 'application/json', apikey: process.env.SUPABASE_PUBLISHABLE_KEY ?? '' }, body: JSON.stringify({ refresh_token: refreshToken }) });
    expect(again.status).toBe(400);
  });

  test('STORY-085 AC5 signing out clears the session, and Back does not show records again', async ({ page }) => {
    await installStandIn(page);
    await page.goto('/');
    await page.getByTestId('signin-google').click();
    await expect(page.getByTestId('home-title')).toBeVisible();
    await openSettingsByMore(page);
    await page.getByTestId('signout-button').click();
    await expect(page.getByTestId('signin-google')).toBeVisible();
    const stored = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
    expect(stored).not.toMatch(/access_token|refresh_token/);
    await page.goBack();
    await expect(page.getByTestId('signin-google')).toBeVisible();
    await expect(page.getByTestId('home-title')).toHaveCount(0);
    await expect(page.getByTestId('nav-more')).toHaveCount(0);
    await page.reload();
    await expect(page.getByTestId('signin-google')).toBeVisible();
    await expect(page.getByTestId('nav-more')).toHaveCount(0);
  });
});

test.describe('STORY-086 invite-only (web)', () => {
  test('STORY-086 AC1 a Google identity with no invite sees "This app is invite-only. Ask your family for an invite link" and nothing is created', async ({ page }) => {
    await installStandIn(page);
    await setIdentity('stranger');
    const before = await counts(db(), IDENTITIES.stranger!.email);
    await page.goto('/');
    await page.getByTestId('signin-google').click();
    await expect(page.getByTestId('invite-only-title')).toHaveText('This app is invite-only');
    await expect(page.getByText('Ask your family for an invite link')).toBeVisible();
    await expect(page.getByText('We did not make an account for you.')).toBeVisible();
    await expect(page.getByTestId('home-title')).toHaveCount(0);
    expect(await counts(db(), IDENTITIES.stranger!.email)).toEqual(before);
    expect(before[0]).toBe(0);
    await expectNoAxeViolations(page, 'invite-only screen');
  });
});
