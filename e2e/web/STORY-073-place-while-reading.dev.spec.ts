// STORY-073 (WebKit, 2 January 2027): whoever scrolls while Trends, Reports or Home still shows its grey lines stays there when the results come. React takes the grey lines away before the results are in, and WebKit
// measured the short page just then and moved it up. Here every change of the page is measured at once, so the other engines are as strict as WebKit. Made-up people only.
import { expect, test } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { signInAs } from './support/family.ts';
import { T, seedReviewWorld } from './support/review.ts';

const PAGES = [['trends', 'nav-trends', '[data-testid^="trends-row-"]'], ['reports', 'nav-reports', '[data-testid="reports-list"]'], ['home', 'nav-home', '[data-testid^="summary-card-"]']] as const;
const SIZES = [{ width: 360, height: 500 }, { width: 1280, height: 420 }];

for (const [name, tab, results] of PAGES) for (const size of SIZES) {
  test(`STORY-073 ${name} at ${size.width} px: the place reached while it reads is kept when the results come (web)`, async ({ page }) => {
    requireEnv();
    await seedReviewWorld(db(), {});
    await page.setViewportSize(size);
    await page.addInitScript(() => {
      for (const way of ['removeChild', 'insertBefore', 'appendChild'] as const) {
        const plain = Node.prototype[way] as (...a: unknown[]) => unknown;
        (Node.prototype as unknown as Record<string, unknown>)[way] = function (this: Node, ...a: unknown[]) { const r = plain.apply(this, a); void document.documentElement?.scrollHeight; return r; };
      }
    });
    await signInAs(page, 'owner');
    await expect(T(page, 'home-title')).toBeVisible();
    await page.waitForLoadState('networkidle');
    if (name === 'home') { await T(page, 'nav-reports').click(); await expect(T(page, 'reports-title')).toBeVisible(); await page.waitForLoadState('networkidle'); }
    // the page keeps no place by itself from here on: what is seen is ours
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; document.documentElement.style.setProperty('overflow-anchor', 'none'); });
    let answer = () => {};
    const answered = new Promise<void>((done) => { answer = done; });
    await page.route('**/rest/v1/**', async (route) => { await answered; await route.continue().catch(() => {}); });
    await T(page, tab).click();
    await expect(page.locator('.look-loading__row').first()).toBeVisible();
    const reached = await page.evaluate(() => { window.scrollTo(0, document.documentElement.scrollHeight); return window.scrollY; });
    expect(reached, 'the page can be scrolled while it reads').toBeGreaterThan(100);
    answer();
    await expect(page.locator(results).first()).toBeVisible();
    await expect(page.locator('.look-loading__row')).toHaveCount(0);
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThanOrEqual(reached - 1);
    expect(await page.evaluate(() => document.body.style.minHeight), 'nothing is left on the page').toBe('');
  });
}
