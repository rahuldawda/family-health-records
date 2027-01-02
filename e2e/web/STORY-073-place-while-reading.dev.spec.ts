// STORY-073 (WebKit, 2 January 2027): whoever scrolls while Trends, Reports or Home still shows its grey lines stays there when the results come. React takes the grey lines away before the results are in, and WebKit
// measured the short page just then and moved it up. "Measured at every change" makes the other engines as strict as WebKit. Made-up people only.
import { expect, test } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { signInAs } from './support/family.ts';
import { T, seedReviewWorld } from './support/review.ts';

const PAGES = [['trends', 'nav-trends'], ['reports', 'nav-reports'], ['home', 'nav-home']] as const;
const PHONE = { width: 360, height: 500 };

for (const [name, tab] of PAGES) for (const strict of [false, true]) {
  test(`STORY-073 ${name} on a phone${strict ? ', measured at every change' : ''}: the place reached while it reads is kept when the results come (web)`, async ({ page }) => {
    requireEnv();
    await seedReviewWorld(db(), {});
    await page.setViewportSize(PHONE);
    if (strict) await page.addInitScript(() => {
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
    // a little way down, as with one turn of the wheel: the results reach further than that
    const reached = await page.evaluate(() => { window.scrollTo(0, 200); return window.scrollY; });
    expect(reached, 'the page can be scrolled while it reads').toBeGreaterThan(100);
    answer();
    await expect(page.locator('.look-loading__row')).toHaveCount(0);
    await page.waitForLoadState('networkidle');
    expect(Math.abs((await page.evaluate(() => window.scrollY)) - reached), 'the person is where they were').toBeLessThanOrEqual(3);
  });
}

test('STORY-073 Back from Home that is scrolled further down than the kept place leads up to that place (web)', async ({ page }) => {
  requireEnv();
  await seedReviewWorld(db(), {});
  await page.setViewportSize(PHONE);
  await signInAs(page, 'owner');
  await T(page, 'nav-trends').click();
  await expect(T(page, 'trends-title')).toBeVisible();
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  const scrollTo = (y: number) => expect.poll(() => page.evaluate((to) => { window.scrollTo(0, to); return window.scrollY; }, y)).toBe(y);
  await page.waitForLoadState('networkidle');
  await scrollTo(200);
  await T(page, 'nav-home').click();
  await expect(T(page, 'home-title')).toBeVisible();
  await page.waitForLoadState('networkidle');
  await scrollTo(400);
  await page.goBack();
  await expect(T(page, 'trends-title')).toBeVisible();
  await page.waitForLoadState('networkidle');
  expect(Math.abs((await page.evaluate(() => window.scrollY)) - 200), 'the place on Trends').toBeLessThanOrEqual(3);
});
