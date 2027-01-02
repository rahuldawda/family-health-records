// STORY-073 (design review of PR #105, "Would NOT ship v1 with" item 4): at 200% text a word is broken only when it cannot fit a line, and buttons and tabs never break one.
// Before the fix the page-wide `overflow-wrap: anywhere` split "Trends", "Home", "Close" and "reports?" although they had room. 200% text is the root font size at 200%. Synthetic people only.
import { expect, test, type Page } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { signInAs } from './support/family.ts';
import { chooseLookSql } from './support/look.ts';
import { seedTrendsWorld, type World } from './support/trends.ts';
import { pageAnswered } from './support/viewport.ts';

let w: World;
test.beforeEach(async () => { requireEnv(); w = await seedTrendsWorld(db()); });

/** The words drawn on two lines that should not be: any in a button or tab, and elsewhere any that is narrower than the element it is in. */
const badSplits = (page: Page) => page.evaluate(() => {
  const out: string[] = [];
  const ctx = document.createElement('canvas').getContext('2d')!;
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const n = walk.currentNode as Text; const el = n.parentElement!;
    if (!el.checkVisibility() || el.closest('svg, thead, .visually-hidden')) continue;
    for (const m of n.data.matchAll(/[^\s-]+/g)) {
      const r = document.createRange(); r.setStart(n, m.index!); r.setEnd(n, m.index! + m[0].length);
      const tops = [...r.getClientRects()].filter((b) => b.width > 0).map((b) => b.top);
      if (!tops.length || Math.max(...tops) - Math.min(...tops) <= 4) continue;
      const cs = getComputedStyle(el);
      ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      if (el.closest('.btn, .appnav-item, .calm-tab-link') || ctx.measureText(m[0]).width <= el.clientWidth) out.push(`${m[0]} <${el.tagName.toLowerCase()} class="${el.className}">`);
    }
  }
  return out;
});
const go = async (page: Page, path: string) => {
  await page.evaluate((p) => { history.pushState(null, '', p); dispatchEvent(new PopStateEvent('popstate')); }, path);
};
const PATHS = ['/', '/reports', '/trends', '/settings', '/settings/privacy', '/family', '/family/invite', '/activity', '/emergency'];

for (const look of ['standard', 'calm'] as const) for (const width of [360, 320]) {
  test(`STORY-073 AC3 at ${width} px and 200% text (${look}): no word is split that had room, and no button or tab splits one (web)`, async ({ page }) => {
    if (look === 'calm') await db().exec(chooseLookSql(w.mainUserId, 'calm'));
    await page.setViewportSize({ width, height: 740 });
    await signInAs(page, 'owner');
    await expect(page.getByTestId('whose-button')).toBeVisible();
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; }); await pageAnswered(page);
    for (const path of PATHS) {
      await go(page, path);
      await expect(page.locator('h1').first()).toBeVisible();
      // the owner's second button is drawn once the role is read: wait for it, or there is nothing to measure
      if (path === '/settings/privacy') await expect(page.getByTestId('export-family')).toBeVisible();
      await expect.poll(() => badSplits(page), { message: path }).toEqual([]);
    }
    await go(page, '/');
    await page.getByTestId('whose-button').click();
    await expect(page.getByTestId('whose-sheet')).toBeVisible();
    await expect.poll(() => badSplits(page), { message: 'the "Whose reports?" sheet' }).toEqual([]);
  });
}

test('STORY-073 AC3 at 320 px and 200% text the bottom bar keeps at least 8 px between its words and does not cover the end of the page (web)', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await signInAs(page, 'owner');
  await expect(page.getByTestId('nav-home')).toBeVisible();
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; }); await pageAnswered(page);
  const words = await page.locator('.appnav-item').evaluateAll((els) => els.map((e) => { const r = document.createRange(); r.selectNodeContents(e); const b = r.getBoundingClientRect(); return { left: b.left, right: b.right, top: b.top, bottom: b.bottom }; }));
  for (const [i, a] of words.entries()) for (const b of words.slice(i + 1)) {
    const sameRow = a.top < b.bottom && b.top < a.bottom;
    if (sameRow) expect(Math.max(b.left - a.right, a.left - b.right), 'space between two words on one row').toBeGreaterThanOrEqual(8);
  }
  await go(page, '/more');
  await expect(page.locator('h1').first()).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const bar = (await page.locator('.appnav').boundingBox())!;
  const end = await page.locator('.has-nav > :not(nav)').evaluateAll((els) => Math.max(...els.map((e) => e.getBoundingClientRect().bottom)));
  expect(end, 'the page ends above the bar').toBeLessThanOrEqual(bar.y + 0.5);
});
