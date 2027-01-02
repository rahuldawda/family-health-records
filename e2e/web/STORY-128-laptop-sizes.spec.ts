// STORY-128 on the web, with the sizes of the new look (STORY-133; docs/design/look/components.md sections 2 and 3): the laptop sizes and the full width of the Standard look from 768 px, the sidebar's widths and its five
// destinations, and a phone and Calm with sizes of their own. Made-up people only.
import { expect, test, type Page } from '@playwright/test';
import { db, expectNoAxeViolations, requireEnv } from './support/app.ts';
import { expectNoHorizontalOverflow, signInAs } from './support/family.ts';
import { seedSummaryWorld } from './support/summary.ts';
import { pageAnswered, resize } from './support/viewport.ts';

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

test('STORY-128 AC1 the sizes at 1366 px: text 15 and never under 13, buttons 40, sidebar rows 40, report rows about 36, result rows 44 and 28', async ({ page }) => {
  await open(page, 1366);
  expect(await page.evaluate(() => getComputedStyle(document.body).fontSize)).toBe('15px');
  expect(await height(page, '[data-testid=add-report]')).toBe(40); expect(await height(page, '[data-testid=home-emergency]')).toBe(40);
  for (const id of ['nav-home', 'nav-activity', 'sidebar-toggle']) expect(await height(page, `[data-testid=${id}]`), id).toBe(40);
  expect(await height(page, '[data-testid=account-open]')).toBe(44);
  expect(await height(page, '.look-out')).toBeGreaterThanOrEqual(44); expect(await height(page, '.look-out')).toBeLessThanOrEqual(52);
  expect(await height(page, '.look-small')).toBeGreaterThanOrEqual(28); expect(await height(page, '.look-small')).toBeLessThanOrEqual(30);
  for (const path of PAGES) { await go(page, path); expect(await smallest(page), path).toBeGreaterThanOrEqual(13); }
  await go(page, '/reports'); await expect(page.locator('.report-tr').first()).toBeVisible();
  expect(await height(page, '.report-tr')).toBeGreaterThanOrEqual(36); expect(await height(page, '.report-tr')).toBeLessThanOrEqual(38);
});

test.describe('with a finger', () => {
  test.use({ hasTouch: true, isMobile: true });
  test('STORY-128 AC1 AC5 a tablet has 48 px controls and rows; a phone held sideways keeps the bar and the sizes of a phone', async ({ page, browserName }) => {
    test.skip(browserName === 'firefox', 'Playwright cannot make Firefox a touch device');
    await open(page, 1180, 820);
    for (const id of ['add-report', 'home-emergency', 'nav-home']) expect(await height(page, `[data-testid=${id}]`), id).toBe(48);
    expect(await height(page, '.look-out')).toBeGreaterThanOrEqual(48); expect(await height(page, '.look-small')).toBeGreaterThanOrEqual(48);
    await resize(page, { width: 915, height: 412 });
    await expect(page.locator('.appnav-item')).toHaveText(['Home', 'Reports', 'Add', 'Trends', 'Family']); await expect(T(page, 'account-open')).toHaveCount(0);
    expect(await compactOn(page)).toBe(false);
    const bar = (await page.locator('.appnav').boundingBox())!; expect(Math.round(bar.y + bar.height)).toBe(412); expect(Math.round(bar.width)).toBe(915);
  });
});

test('STORY-128 AC2 AC7 every page starts 24 px beside the sidebar and none scrolls sideways, at 768 to 1920 px; results fill the window and text does not', async ({ page }) => {
  await open(page, 1440, 900);
  for (const path of PAGES) {
    await go(page, path);
    for (const width of [768, 1024, 1025, 1280, 1366, 1440, 1920]) {
      await resize(page, { width, height: 900 });
      await expectNoHorizontalOverflow(page, `${path} at ${width}`);
      const left = await page.evaluate(() => {
        const arrow = document.querySelector('.look-top > .look-back, .btn-back:has(+ h1)'); // its picture stands 8 px inside its button
        const at = arrow ? arrow.getBoundingClientRect().left + 8 : document.querySelector('main h1, .nav-content h1')!.getBoundingClientRect().left;
        return Math.round(at - document.querySelector('.sidebar')!.getBoundingClientRect().right);
      });
      expect(left, `${path} at ${width}`).toBe(24);
      const long = await page.evaluate(() => [...document.querySelectorAll('.nav-content p')].filter((p) => p.getBoundingClientRect().width > 38 * 16 + 1 && !p.closest('table') && !p.matches('.look-disclaimer, .look-panel__line')).length);
      expect(long, `${path} at ${width}: lines longer than 38rem`).toBe(0);
    }
  }
  await resize(page, { width: 1440, height: 900 });
  for (const [path, css] of [['/', '.look-results'], ['/reports', '.reports-table'], ['/trends', '.look-trends']] as const) {
    await go(page, path); await expect(page.locator(css).first()).toBeVisible();
    const b = (await page.locator(css).first().boundingBox())!;
    expect(Math.round(1440 - b.x - b.width), `${path}: the space at the right`).toBeLessThanOrEqual(48);
  }
});

test('STORY-128 AC7 large text: nothing of a result is left out and no page scrolls sideways', async ({ page }) => {
  await open(page, 1280);
  for (const path of ['/', '/reports', '/trends', '/family', '/settings']) {
    await go(page, path);
    for (const size of [130, 200]) { await page.evaluate((s) => { document.documentElement.style.fontSize = `${s}%`; }, size); await pageAnswered(page); await expectNoHorizontalOverflow(page, `${path} at ${size}% text`); }
    await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
  }
  await go(page, '/'); await resize(page, { width: 768, height: 900 });
  for (const size of ['100%', '200%']) {
    await page.evaluate((s) => { document.documentElement.style.fontSize = s; }, size); await pageAnswered(page);
    for (const part of ['name', 'value', 'bar', 'range', 'status']) await expect(page.locator(`.look-out__${part}`).first(), `${part} at ${size}`).toBeVisible();
  }
});

test('STORY-128 AC3 the sidebar is 13rem or 5.25rem, and starts with icons under 1200 px and with words above, until the person chooses', async ({ page }) => {
  await open(page, 1024);
  const side = async () => Math.round((await page.locator('.sidebar').boundingBox())!.width);
  expect(await side()).toBe(84);
  await page.setViewportSize({ width: 1200, height: 800 }); await expect.poll(side).toBe(208);
  await T(page, 'sidebar-toggle').click(); await expect.poll(side).toBe(84);
  await page.setViewportSize({ width: 1440, height: 800 }); await page.reload(); await expect(T(page, 'sidebar-toggle')).toBeVisible(); expect(await side()).toBe(84);
  await T(page, 'sidebar-toggle').click(); await page.setViewportSize({ width: 768, height: 800 }); await expect.poll(side).toBe(208);
});

test('STORY-128 AC4 the sidebar leads to Family and Activity, which have no "Back"; Settings is in the account', async ({ page }) => {
  await open(page, 1280);
  await expect(page.locator('.appnav-item')).toHaveText(['Home', 'Reports', 'Trends', 'Family', 'Activity']);
  for (const [id, title] of [['nav-family', 'family-title'], ['nav-activity', 'activity-title']] as const) {
    await T(page, id).click(); await expect(T(page, title)).toBeVisible();
    await expect(T(page, id)).toHaveAttribute('aria-current', 'page');
    await expect(page.locator('.nav-content').getByRole('button', { name: /^(← )?Back$/ })).toHaveCount(0);
    await expectNoAxeViolations(page, title);
  }
  await T(page, 'account-open').click(); await T(page, 'account-settings').click(); await expect(T(page, 'settings-title')).toBeVisible();
});

test('STORY-128 AC1 axe on the laptop pages, and the focus ring is inside the row', async ({ page }) => {
  await open(page, 1366);
  for (const path of ['/', '/reports', '/trends', '/settings']) { await go(page, path); await expectNoAxeViolations(page, path); }
  for (const [path, css] of [['/reports', '.report-row-link']] as const) {
    await go(page, path); await page.locator(css).first().focus(); await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Tab'); // the keyboard, so the ring shows
    await expect(page.locator(css).first()).toBeFocused();
    expect(await page.locator(css).first().evaluate((e) => { const c = getComputedStyle(e); return [c.outlineStyle, c.outlineWidth, c.outlineOffset]; }), path).toEqual(['solid', '2px', '-2px']);
  }
});

test('STORY-128 AC5 AC6 a phone and Calm have sizes of their own: no laptop sizes, every control 48 px and 72 px', async ({ page }) => {
  await open(page, 767);
  expect(await compactOn(page)).toBe(false);
  expect(await page.evaluate(() => getComputedStyle(document.body).fontSize)).toBe('15px');
  for (const id of ['add-report', 'home-emergency', 'nav-home', 'whose-button']) expect(await height(page, `[data-testid=${id}]`), id).toBeGreaterThanOrEqual(48);
  await expect(page.locator('.appnav-item')).toHaveText(['Home', 'Reports', 'Add', 'Trends', 'Family']);
  await resize(page, { width: 768, height: 800 }); await expect(T(page, 'nav-activity')).toBeVisible(); expect(await compactOn(page)).toBe(true);
  await db().exec(`update public.accounts set ui_mode = 'calm', ui_mode_chosen_at = now() where id = '${w.fam.owner.userId}';`);
  await page.setViewportSize({ width: 1440, height: 900 }); await page.goto('/');
  await expect(T(page, 'calm-tab-home')).toBeVisible();
  expect(await compactOn(page)).toBe(false);
  expect(await height(page, '[data-testid=calm-tab-home]')).toBeGreaterThanOrEqual(72);
});
