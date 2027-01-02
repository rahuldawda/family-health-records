// STORY-072 on the web (web-qa): CM-1 after FS-1, saving the choice, switching in Settings without a reload, the saved look on a second browser, and
// the offline edge case. Contract and test ids: docs/testing/SLICE4_ACCEPTANCE.md section S4-1.
// Needs local Supabase, the stand-in and the slice 2 env, like the other specs. Synthetic people only.
// With the harness amendment (docs/testing/s4-protected-amendments/amend-look-harness.mjs) every seeded or joined account starts as "chosen", so the older flows pass; these specs reset that.
import { least } from './support/new-look.ts';
import { expect, test } from '@playwright/test';
import { db, expectNoAxeViolations, requireEnv } from './support/app.ts';
import { beginSignIn, must, newSessionAs, seedFamily, signInAs, type Family } from './support/family.ts';
import { chooseLook, chooseLookSql, lookRow, pageMode, unchooseLookSql } from './support/look.ts';
import { openSettingsByMore } from './support/settings.ts';

let fam: Family;
test.beforeEach(async () => {
  requireEnv();
  fam = await seedFamily(db(), ['member', 'viewer']);
  // the harness trigger (amend-look-harness.mjs) makes every new account "chosen"; these specs start from the real first-time state
  for (const r of ['owner', 'member', 'viewer'] as const) await db().exec(unchooseLookSql(must(fam, r).userId));
});
const uid = (role: 'owner' | 'member' | 'viewer') => must(fam, role).userId;

test.describe('STORY-072 choose Calm or Standard (web)', () => {
  test('STORY-072 AC1 after FS-1 the first screen is CM-1, not Home: nothing chosen, Continue asks for a choice, no way to skip, Standard scale', async ({ page }) => {
    await beginSignIn(page, 'member');
    await expect(page.getByTestId('look-screen')).toBeVisible();
    await expect(page.getByTestId('home-title')).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Choose a look');
    await expect(page.getByRole('radio')).toHaveCount(2);
    await expect(page.getByRole('radio', { checked: true })).toHaveCount(0);
    const go = page.getByTestId('look-submit');
    await expect(page.getByTestId('look-reason')).toHaveCount(0);
    await go.click();
    await expect(page.getByTestId('look-reason')).toHaveText('Choose one to continue');
    await expect(page.getByRole('radio', { checked: true }), 'the press chooses nothing').toHaveCount(0);
    await expect(page.getByTestId('look-screen'), 'and does not go on').toBeVisible();
    await expect(page.getByTestId('look-screen')).toHaveAttribute('data-ui-scale', 'standard');
    const h = (await go.boundingBox())!.height;
    expect(h, 'Continue is at least 36 px for a mouse (Standard), not 64 (Calm)').toBeGreaterThanOrEqual(least(page.viewportSize()!.width));
    expect(h).toBeLessThan(64);
    expect(await pageMode(page)).toBe('standard');
    await expect(page.getByRole('link')).toHaveCount(0);
    await expect(page.getByText(/skip/i)).toHaveCount(0);
    // nothing was saved by looking at it, and a reload asks again (the browser keeps nothing)
    expect(await db().rows(lookRow(uid('member')))).toEqual([['standard', 'f']]);
    await page.reload();
    await expect(page.getByTestId('look-screen')).toBeVisible();
    // the browser's Back button does not get out of it
    await page.goBack().catch(() => {});
    await expect(page.getByTestId('look-screen')).toBeVisible();
    await expect(page.getByTestId('home-title')).toHaveCount(0);
  });

  test('STORY-072 AC1 AC2 choosing Calm enables Continue, applies Calm at once, saves it on the account, and setup is not shown again', async ({ page }) => {
    await beginSignIn(page, 'member');
    await page.getByTestId('look-choice-calm').check();
    await expect(page.getByTestId('look-selected-calm')).toHaveText('Selected');
    await expect(page.getByTestId('look-submit')).not.toHaveAttribute('aria-disabled', 'true');
    await expect(page.getByTestId('look-reason')).toHaveCount(0);
    await page.getByTestId('look-submit').click();
    await expect(page.getByTestId('home-title')).toBeVisible();
    expect(await pageMode(page)).toBe('calm');
    await expect.poll(async () => db().rows(lookRow(uid('member')))).toEqual([['calm', 't']]);
    // others are untouched: the owner cannot be forced into a look, nor anyone else
    expect(await db().rows(lookRow(uid('owner')))).toEqual([['standard', 'f']]);
    expect(await db().rows(lookRow(uid('viewer')))).toEqual([['standard', 'f']]);
    await page.reload();
    await expect(page.getByTestId('home-title')).toBeVisible();
    await expect(page.getByTestId('look-screen')).toHaveCount(0);
    expect(await pageMode(page)).toBe('calm');
  });

  test('STORY-072 AC2 choosing Standard is saved too, as a choice made (not the same as never having chosen)', async ({ page }) => {
    await beginSignIn(page, 'viewer');
    await chooseLook(page, 'standard');
    await expect(page.getByTestId('home-title')).toBeVisible();
    expect(await pageMode(page)).toBe('standard');
    await expect.poll(async () => db().rows(lookRow(uid('viewer')))).toEqual([['standard', 't']]);
    await page.reload();
    await expect(page.getByTestId('home-title')).toBeVisible();
  });

  test('STORY-072 AC4 the same account in a second browser gets the saved look and is not asked again', async ({ page, browser, baseURL }) => {
    await beginSignIn(page, 'member');
    await chooseLook(page, 'calm');
    await expect(page.getByTestId('home-title')).toBeVisible();
    await expect.poll(async () => db().rows(lookRow(uid('member')))).toEqual([['calm', 't']]);
    const other = await newSessionAs(browser, baseURL, 'member');
    await expect(other.getByTestId('home-title')).toBeVisible();
    await expect(other.getByTestId('look-screen')).toHaveCount(0);
    expect(await pageMode(other)).toBe('calm');
    await other.context().close();
  });

  test('STORY-072 AC3 AC5 in Settings the look switches without a reload or sign-out, and switching back restores the earlier layout', async ({ page }) => {
    await db().exec(chooseLookSql(uid('member'), 'calm'));
    await signInAs(page, 'member');
    await page.evaluate(() => { (window as unknown as { __boot: number }).__boot = 1; });
    expect(await pageMode(page)).toBe('calm');
    await page.getByTestId('settings-open').click();
    const row = page.getByTestId('settings-look');
    await expect(row).toContainText('Appearance');
    await expect(page.getByTestId('settings-look-current')).toHaveText('Calm');
    await row.click();
    await expect(page.getByTestId('look-choice-calm')).toBeChecked();
    await expect(page.getByTestId('look-submit')).toHaveText('Save');
    await page.getByTestId('look-choice-standard').check();
    await page.getByTestId('look-submit').click();
    await expect(page.getByTestId('home-title')).toBeVisible();
    expect(await pageMode(page), 'the layout changed in place').toBe('standard');
    expect(await page.evaluate(() => (window as unknown as { __boot?: number }).__boot), 'no reload happened').toBe(1);
    await expect(page.getByTestId('signin-google'), 'still signed in').toHaveCount(0);
    await expect.poll(async () => db().rows(lookRow(uid('member')))).toEqual([['standard', 't']]);
    // and back
    await openSettingsByMore(page);
    await expect(page.getByTestId('look-choice-standard')).toBeChecked();
    await page.getByTestId('look-choice-calm').click();
    await expect.poll(() => pageMode(page)).toBe('calm');
    await expect(page.getByTestId('settings-look')).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { __boot?: number }).__boot)).toBe(1);
  });

  test('STORY-072 edge: offline, the choice still applies in this tab, no error is shown, and it is saved when the connection returns', async ({ page, context }) => {
    await beginSignIn(page, 'member');
    await page.getByTestId('look-choice-calm').check();
    await context.setOffline(true);
    await page.getByTestId('look-submit').click();
    await expect(page.getByTestId('home-title')).toBeVisible();
    expect(await pageMode(page)).toBe('calm');
    await expect(page.getByText(/error|failed|try again/i)).toHaveCount(0);
    expect(await db().rows(lookRow(uid('member')))).toEqual([['standard', 'f']]);
    await context.setOffline(false);
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await expect.poll(async () => db().rows(lookRow(uid('member'))), { timeout: 30_000 }).toEqual([['calm', 't']]);
  });

  test('STORY-072 AC1 CM-1 passes axe in both radio states and is one radio group moved with the arrow keys', async ({ page }) => {
    await beginSignIn(page, 'member');
    await expectNoAxeViolations(page, 'CM-1 nothing chosen');
    await page.getByTestId('look-choice-standard').check();
    await expectNoAxeViolations(page, 'CM-1 Standard chosen');
    await page.getByTestId('look-choice-standard').focus();
    await page.keyboard.press('ArrowUp');
    await expect(page.getByTestId('look-choice-calm')).toBeChecked();
  });
});
