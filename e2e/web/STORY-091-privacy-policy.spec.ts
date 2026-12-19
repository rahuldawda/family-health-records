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
});
