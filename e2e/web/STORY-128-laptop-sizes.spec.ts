// STORY-128 on the web: the laptop sizes and the full width of the Standard look from 768 px, the sidebar's widths and its five destinations, and phones and Calm as they were. Made-up people only.
import { expect, test, type Page } from '@playwright/test';
import { db, expectNoAxeViolations, requireEnv } from './support/app.ts';
import { expectNoHorizontalOverflow, signInAs } from './support/family.ts';
import { seedSummaryWorld } from './support/summary.ts';

let w: Awaited<ReturnType<typeof seedSummaryWorld>>;
test.beforeEach(async () => { requireEnv(); w = await seedSummaryWorld(db()); });
test.setTimeout(240_000); // each opens many pages

const T = (page: Page, id: string) => page.getByTestId(id);
const PAGES = ['/', '/reports', '/trends', '/family', '/activity', '/values-to-check', '/emergency', '/settings', '/settings/look', '/settings/privacy', '/family/invite', '/family/add'];
async function open(page: Page, width: number, height = 800, look: 'standard' | 'calm' = 'standard'): Promise<void> {
  await page.setViewportSize({ width, height });
  await db().exec(`update public.accounts set ui_mode = '${look}', ui_mode_chosen_at = now() where id = '${w.fam.owner.userId}';`);
  await signInAs(page, 'owner');
  await expect(T(page, 'add-report')).toBeVisible(); await expect(T(page, 'summary-loading')).toHaveCount(0);
}
/** Goes to a page and waits until it stands: a title, and nothing that still loads. */
async function go(page: Page, path: string): Promise<void> { await page.goto(path); await expect(page.locator('main h1, .nav-content h1, .calm-page h1').first()).toBeVisible(); await page.waitForLoadState('networkidle'); }
const height = async (page: Page, css: string) => Math.round((await page.locator(css).first().boundingBox())!.height * 10) / 10;
/** The smallest text that is drawn, in px. */
const smallest = (page: Page) => page.evaluate(() => Math.min(...[...document.querySelectorAll('body *')].filter((e) => e.getClientRects().length && [...e.childNodes].some((c) => c.nodeType === 3 && c.textContent!.trim())).map((e) => parseFloat(getComputedStyle(e).fontSize))));
const compactOn = (page: Page) => page.evaluate(() => document.documentElement.hasAttribute('data-compact'));

test('STORY-128 AC1 the sizes at 1366 px: text 14 and never under 13, buttons 32, sidebar rows 36, report rows about 32, result rows about 28', async ({ page }) => {
  await open(page, 1366);
  expect(await page.evaluate(() => getComputedStyle(document.body).fontSize)).toBe('14px');
  for (const id of ['whose-button', 'add-report']) expect(await height(page, `[data-testid=${id}]`), id).toBe(32);
  for (const id of ['nav-home', 'nav-activity', 'sidebar-toggle']) expect(await height(page, `[data-testid=${id}]`), id).toBe(36);
  expect(await height(page, '[data-testid=account-open]')).toBe(44);
  for (const path of PAGES) { await go(page, path); expect(await smallest(page), path).toBeGreaterThanOrEqual(13); }
  await go(page, '/reports'); await expect(page.locator('.report-tr').first()).toBeVisible();
  expect(await height(page, '.report-tr')).toBeGreaterThanOrEqual(32); expect(await height(page, '.report-tr')).toBeLessThanOrEqual(34);
  await go(page, '/trends'); await expect(page.locator('.trends-row').first()).toBeVisible();
  expect(await height(page, '.trends-row')).toBeGreaterThanOrEqual(28); expect(await height(page, '.trends-row')).toBeLessThanOrEqual(30);
});

test.describe('with a finger', () => {
  test.use({ hasTouch: true, isMobile: true });
  test('STORY-128 AC1 AC5 a tablet has 40 px controls and rows; a phone held sideways keeps the bar, More and the large sizes', async ({ page, browserName }) => {
    test.skip(browserName === 'firefox', 'Playwright cannot make Firefox a touch device');
    await open(page, 1180, 820);
    for (const id of ['whose-button', 'add-report']) expect(await height(page, `[data-testid=${id}]`), id).toBe(40);
    expect(await height(page, '[data-testid=nav-home]')).toBe(44);
    await go(page, '/trends'); await expect(page.locator('.trends-row').first()).toBeVisible();
    expect(await height(page, '.trends-row')).toBeGreaterThanOrEqual(40);
    await page.setViewportSize({ width: 915, height: 412 });
    await expect(T(page, 'nav-more')).toBeVisible(); await expect(T(page, 'account-open')).toHaveCount(0);
    expect(await compactOn(page)).toBe(false);
    const bar = (await page.locator('.appnav').boundingBox())!; expect(Math.round(bar.y + bar.height)).toBe(412); expect(Math.round(bar.width)).toBe(915);
  });
});

test('STORY-128 AC2 AC7 every page starts 20 px beside the sidebar and none scrolls sideways, at 768 to 1920 px; results fill the window and text does not', async ({ page }) => {
  await open(page, 1440, 900);
  for (const path of PAGES) {
    await go(page, path);
    for (const width of [768, 1024, 1025, 1280, 1366, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      await expectNoHorizontalOverflow(page, `${path} at ${width}`);
      const left = await page.evaluate(() => Math.round(document.querySelector('main h1, .nav-content h1')!.getBoundingClientRect().left - document.querySelector('.sidebar')!.getBoundingClientRect().right));
      expect(left, `${path} at ${width}`).toBe(20);
      const long = await page.evaluate(() => [...document.querySelectorAll('.nav-content p')].filter((p) => p.getBoundingClientRect().width > 38 * 16 + 1 && !p.closest('table')).length);
      expect(long, `${path} at ${width}: lines longer than 38rem`).toBe(0);
    }
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const [path, css] of [['/reports', '.reports-table'], ['/trends', '.trends-rows']] as const) {
    await go(page, path); await expect(page.locator(css).first()).toBeVisible();
    const b = (await page.locator(css).first().boundingBox())!;
    expect(Math.round(1440 - b.x - b.width), `${path}: the space at the right`).toBe(20);
  }
});

test('STORY-128 AC7 large text: nothing of a Trends row is left out and no page scrolls sideways', async ({ page }) => {
  await open(page, 1280);
  for (const path of ['/', '/reports', '/trends']) {
    await go(page, path);
    for (const size of [130, 200]) { await page.evaluate((s) => { document.documentElement.style.fontSize = `${s}%`; }, size); await expectNoHorizontalOverflow(page, `${path} at ${size}% text`); }
    await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
  }
  await expect(page.locator('.trends-row').first()).toBeVisible();
  await page.setViewportSize({ width: 768, height: 900 });
  for (const part of ['name', 'latest', 'range']) await expect(page.locator(`.trends-row-${part}`).first()).toBeVisible();
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  for (const part of ['name', 'latest', 'range', 'count', 'last']) await expect(page.locator(`.trends-row-${part}`).first()).toBeVisible();
});

test('STORY-128 AC3 the sidebar is 11rem or 3.25rem, and starts with icons up to 1024 px and with words above, until the person chooses', async ({ page }) => {
  await open(page, 1024);
  const side = async () => Math.round((await page.locator('.sidebar').boundingBox())!.width);
  expect(await side()).toBe(52);
  await page.setViewportSize({ width: 1025, height: 800 }); await expect.poll(side).toBe(176);
  await T(page, 'sidebar-toggle').click(); await expect.poll(side).toBe(52);
  await page.setViewportSize({ width: 1440, height: 800 }); await page.reload(); await expect(T(page, 'sidebar-toggle')).toBeVisible(); expect(await side()).toBe(52);
  await T(page, 'sidebar-toggle').click(); await page.setViewportSize({ width: 768, height: 800 }); await expect.poll(side).toBe(176);
});

test('STORY-128 AC4 the sidebar leads to Family and Activity, which have no "Back"; Settings is in the account and goes back to Home', async ({ page }) => {
  await open(page, 1280);
  await expect(page.locator('.appnav-item')).toHaveText(['Home', 'Reports', 'Trends', 'Family', 'Activity']);
  for (const [id, title] of [['nav-family', 'family-title'], ['nav-activity', 'activity-title']] as const) {
    await T(page, id).click(); await expect(T(page, title)).toBeVisible();
    await expect(T(page, id)).toHaveAttribute('aria-current', 'page');
    await expect(page.locator('.nav-content').getByRole('button', { name: /^(← )?Back$/ })).toHaveCount(0);
    await expectNoAxeViolations(page, title);
  }
  await T(page, 'account-open').click(); await T(page, 'account-settings').click();
  await T(page, 'settings-back').click(); await expect(T(page, 'home-title')).toBeVisible();
});

test('STORY-128 AC1 axe on the laptop pages, and the focus ring is inside the row', async ({ page }) => {
  await open(page, 1366);
  for (const path of ['/', '/reports', '/trends', '/settings']) { await go(page, path); await expectNoAxeViolations(page, path); }
  for (const [path, css] of [['/reports', '.report-row-link'], ['/trends', '.trends-row']] as const) {
    await go(page, path); await page.locator(css).first().focus(); await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Tab'); // the keyboard, so the ring shows
    await expect(page.locator(css).first()).toBeFocused();
    expect(await page.locator(css).first().evaluate((e) => { const c = getComputedStyle(e); return [c.outlineStyle, c.outlineWidth, c.outlineOffset]; }), path).toEqual(['solid', '3px', '-3px']);
  }
});

test('STORY-128 AC5 AC6 a phone and Calm are as before: no laptop sizes, text 18 px and 22 px or more, the bar with More', async ({ page }) => {
  await open(page, 767);
  expect(await compactOn(page)).toBe(false);
  expect(await page.evaluate(() => getComputedStyle(document.body).fontSize)).toBe('18px');
  await expect(page.locator('.appnav-item')).toHaveText(['Home', 'Reports', 'Trends', 'More']);
  await page.setViewportSize({ width: 768, height: 800 }); await expect(T(page, 'nav-family')).toBeVisible(); expect(await compactOn(page)).toBe(true);
  await db().exec(`update public.accounts set ui_mode = 'calm', ui_mode_chosen_at = now() where id = '${w.fam.owner.userId}';`);
  await page.setViewportSize({ width: 1440, height: 900 }); await page.goto('/');
  await expect(T(page, 'calm-tab-home')).toBeVisible();
  expect(await compactOn(page)).toBe(false);
  expect(await height(page, '[data-testid=calm-tab-home]')).toBeGreaterThanOrEqual(72);
});
