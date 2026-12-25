// STORY-091 AC1: the privacy policy is a public page at a stable URL, reachable without signing in, linked from the sign-in screen
// and from the settings, and it does not load Google's script (docs/design/web/public-pages.md: a privacy page should not tell
// Google it was opened). Contract: route /privacy, h1, SLICE2_ACCEPTANCE.md section 7.
import { expect, test } from '@playwright/test';
import { expectNoAxeViolations } from './support/app.ts';

test.describe('STORY-091 privacy policy page (web)', () => {
  test('STORY-091 AC1 /privacy loads without signing in, has one h1 and no axe violations', async ({ page }) => {
    const res = await page.goto('/privacy');
    expect(res?.status()).toBe(200);
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect(page.getByTestId('signin-google')).toHaveCount(0);
    await expectNoAxeViolations(page, 'privacy policy');
  });

  test('STORY-091 AC1 the sign-in screen links to the policy at /privacy', async ({ page }) => {
    await page.goto('/');
    const link = page.getByRole('link', { name: /how your data is used/i });
    await expect(link).toHaveAttribute('href', '/privacy');
    await link.click();
    await expect(page).toHaveURL(/\/privacy$/);
  });

  test('STORY-091 AC1 the policy page makes no request to Google or any other third party', async ({ page }) => {
    const external: string[] = [];
    page.on('request', (r) => { const u = new URL(r.url()); if (!['127.0.0.1', 'localhost'].includes(u.hostname) && u.protocol.startsWith('http')) external.push(u.hostname); });
    await page.goto('/privacy');
    await page.waitForLoadState('networkidle');
    expect(external).toEqual([]);
  });

  test('STORY-091 AC1 the policy text states the whole-family visibility rule in plain words', async ({ page }) => {
    await page.goto('/privacy');
    await expect(page.getByText(/everyone in your (family|group)/i).first()).toBeVisible();
  });

  test('STORY-091 compliance the policy lists what is kept and why, the retention and deletion dates, and links to account deletion', async ({ page }) => {
    await page.goto('/privacy');
    const text = await page.locator('main').innerText();
    expect(text).toMatch(/name and email/i);
    expect(text).toMatch(/why|purpose/i);
    expect(text).toMatch(/\b7 days\b/);
    expect(text).toMatch(/\b30 days\b/);
    expect(text).toMatch(/within 3 days/i); // sign-ins that never joined are removed by the daily job
    await expect(page.getByRole('link', { name: /delete/i }).first()).toHaveAttribute('href', '/delete-account');
  });

  test('STORY-091 compliance the policy explains how to complain and names the Data Protection Board route (DPDP Rule 3)', async ({ page }) => {
    await page.goto('/privacy');
    const text = await page.locator('main').innerText();
    expect(text).toMatch(/grievance|complain/i);
    expect(text).toMatch(/Data Protection Board/i);
  });

  // The grievance contact is the owner's to supply, so until then the page holds a placeholder on purpose. Like the other placeholder gates
  // (ops/test/STORY-091.release-texts.test.ts) this runs only when FHR_RELEASE_GATES=1, which the release workflow sets (RELEASE_GATES.md G9).
  test('STORY-091 compliance [release only] the policy gives a real grievance contact email, not a placeholder', async ({ page }) => {
    test.skip(process.env.FHR_RELEASE_GATES !== '1', 'release-only: set FHR_RELEASE_GATES=1; the owner has not supplied the grievance contact yet, so PR CI does not wait on it');
    await page.goto('/privacy');
    const text = await page.locator('main').innerText();
    expect(text).toMatch(/[\w.+-]+@[\w-]+\.[\w.]+/);
    expect(text).not.toMatch(/\[OPEN|owner to fill in/i);
  });

  test('STORY-091 compliance /delete-account loads without signing in and has one h1', async ({ page }) => {
    const res = await page.goto('/delete-account');
    expect(res?.status()).toBe(200);
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect(page.getByTestId('signin-google')).toHaveCount(0);
    await expectNoAxeViolations(page, 'delete account page');
  });
});
