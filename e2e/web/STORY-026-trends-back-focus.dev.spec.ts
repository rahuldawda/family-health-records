// STORY-026 and STORY-073 (developer test, design section 145): Back puts keyboard focus on what was pressed, and in the Calm shell at large text a page that is opened starts at its own top, not under the
// person button, Settings and the three tab rows, which stay reachable above it. Synthetic people only.
import { expect, test, type Page } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { signInAs } from './support/family.ts';
import { chooseLookSql } from './support/look.ts';
import { chartReady, expectTabState, focusedId, seedTrendsWorld } from './support/trends.ts';
import { pageAnswered } from './support/viewport.ts';

test.beforeEach(async () => { requireEnv(); });
const scrollY = (page: Page) => page.evaluate(() => Math.round(window.scrollY));

for (const look of ['standard', 'calm'] as const) {
  test(`STORY-026 ${look}: Back focuses the pressed row, the list stays where it was (web)`, async ({ page }) => {
    test.setTimeout(180_000);
    const w = await seedTrendsWorld(db());
    await db().exec(chooseLookSql(w.mainUserId, look));
    await signInAs(page, 'owner');
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/trends');
    await expectTabState(page, 'content');
    if (look === 'calm') await page.getByTestId('trends-more').click();
    const rows = page.locator('button[data-testid^="trends-row-"]');
    await expect(rows.first()).toBeVisible();
    const id = (await rows.last().getAttribute('data-testid'))!;
    await rows.last().evaluate((e) => e.scrollIntoView({ block: 'end' }));
    const before = await scrollY(page);
    for (const way of ['button', 'browser'] as const) {
      await page.getByTestId(id).press('Enter');
      await chartReady(page);
      if (way === 'button') await page.getByTestId('trend-back').press('Enter'); else await page.goBack();
      await expect.poll(() => focusedId(page), { message: way }).toBe(id);
      await expect.poll(async () => Math.abs((await scrollY(page)) - before), { message: `${way}: place` }).toBeLessThanOrEqual(1);
      await page.keyboard.press('Shift+Tab');
      await expect(page.locator(':focus'), `${way}: the next Tab stays by the row`).toBeInViewport();
      await page.keyboard.press('Tab');
    }
    if (look === 'calm') {
      await page.getByTestId('trends-back').press('Enter');
      await expect.poll(() => focusedId(page)).toBe('trends-more');
    }
  });
}

/** The page just opened: its title in the window, the shell's rows above it. */
async function atItsTop(page: Page, title: string, at: string) {
  await expect(page.getByTestId(title), `${at}: title`).toBeVisible();
  await expect(page.getByTestId(title), `${at}: title in the window`).toBeInViewport({ ratio: 1 });
  await expect.poll(() => page.evaluate(() => Math.round(document.querySelector('.calm-main')!.getBoundingClientRect().top)), { message: `${at}: the page's own top` }).toBe(0);
}

for (const size of [{ width: 360, height: 640 }, { width: 320, height: 568 }] as const) {
  test(`STORY-026 STORY-073 Calm at 200% on ${size.width}x${size.height}: every page opens at its own top; the shell stays reachable above (web)`, async ({ page }) => {
    test.setTimeout(240_000);
    const w = await seedTrendsWorld(db());
    await db().exec(chooseLookSql(w.mainUserId, 'calm'));
    await signInAs(page, 'owner');
    await page.setViewportSize(size);
    // CSSOM, not a style tag: the app's CSP blocks injected style elements
    const large = () => page.evaluate(() => { document.documentElement.style.fontSize = '200%'; }).then(() => pageAnswered(page));
    await page.goto('/'); await expect(page.getByTestId('home-title')).toBeVisible(); await large();
    expect(await scrollY(page), 'a page that is loaded, not opened, stays at the shell\'s top').toBe(0);
    for (const [tab, title] of [['reports', 'reports-title'], ['trends', 'trends-title'], ['home', 'home-title']] as const) {
      await page.getByTestId(`calm-tab-${tab}`).click();
      await atItsTop(page, title, `${tab} tab`);
    }
    await page.getByTestId('calm-tab-trends').click();
    await expectTabState(page, 'content');
    await page.getByTestId('trends-more').click();
    await atItsTop(page, 'trends-all-title', 'More tests');
    await page.getByTestId('trends-row-LDL_C').click();
    await chartReady(page);
    await atItsTop(page, 'trend-title', 'a trend');
    // by keyboard: backwards from the title to Back, the tabs, Settings and the person button, each brought into view
    await page.getByTestId('trend-title').focus();
    const seen: string[] = [];
    for (let i = 0; i < 12 && !seen.includes('settings-open'); i++) {
      await page.keyboard.press('Shift+Tab');
      await expect(page.locator(':focus'), 'what has the focus is in view').toBeInViewport();
      seen.push(await focusedId(page));
    }
    expect(seen).toEqual(expect.arrayContaining(['calm-tab-trends', 'calm-tab-reports', 'calm-tab-home', 'settings-open']));
    // by scrolling
    await page.mouse.wheel(0, -5000);
    await expect.poll(() => scrollY(page)).toBe(0);
    await expect(page.getByTestId('settings-open')).toBeInViewport();
    await expect(page.getByTestId('whose-button')).toBeInViewport();
  });
}
