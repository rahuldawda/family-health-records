// STORY-073 and STORY-026 (developer test, design section 148): at 200% text a marker name stays whole wherever it is drawn large.
// A dictionary word wider than the place at the body size still breaks ("aminotransferase"): each run prints which, as EVERY lines.
// Every measurement waits for what the page draws late. 200% text is the root font size at 200%. Synthetic people only.
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { signInAs } from './support/family.ts';
import { chooseLookSql } from './support/look.ts';
import { openTest, pointLocs, seedTrendsWorld } from './support/trends.ts';
import { seedReviewWorld } from './support/review.ts';
import { pageAnswered } from './support/viewport.ts';

test.beforeEach(async () => { requireEnv(); });

const NAMES: string[] = (JSON.parse(readFileSync(new URL('../../packages/core/src/markers/dictionary-v0.json', import.meta.url), 'utf8')) as { entries: { name: string }[] }).entries.map((e) => e.name);
/** Puts every name of the dictionary into the first element of `sel` and lists the words that are cut although they are no wider than the widest word the place must hold. */
const everyName = async (page: Page, sel: string, place: string) => {
  const cut = await page.locator(sel).first().evaluate((el, names) => {
    const was = el.textContent!; const out = new Map<string, number>(); const ctx = document.createElement('canvas').getContext('2d')!;
    for (const name of names) {
      el.textContent = name;
      const n = el.firstChild as Text;
      for (const m of name.matchAll(/[^\s\-/]+/g)) {
        const r = document.createRange(); r.setStart(n, m.index!); r.setEnd(n, m.index! + m[0].length);
        const at = [...r.getClientRects()].filter((b) => b.width > 0).map((b) => b.top);
        if (at.length && Math.max(...at) - Math.min(...at) > 4) { const cs = getComputedStyle(el); ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`; out.set(m[0], Math.round(ctx.measureText(m[0]).width)); }
      }
    }
    el.textContent = was;
    return [...out].map(([w, px]) => `${w} ${px}`);
  }, NAMES);
  if (place !== 'chart legend') for (const word of ['cholesterol', 'Triglycerides', 'Hemoglobin', 'hemoglobin', 'Creatinine']) expect.soft(cut.filter((c) => c.startsWith(`${word} `)), `${place}: ${word} from the dictionary`).toEqual([]);
  console.log(`EVERY ${test.info().title.replace(/^.*?: /, '')} | ${place} | ${NAMES.length} names, cut: ${cut.join(', ') || 'none'}`);
};

/** Every word under `sel` that is drawn on two lines, with its element and that element's content width. A break at a hyphen or slash of its own is not one. */
const split = (page: Page, sel: string) => page.evaluate((s) => {
  const out: string[] = [];
  const tops = [...document.querySelectorAll(s)];
  if (!tops.length) return [`nothing matches ${s}`];
  const ctx = document.createElement('canvas').getContext('2d')!;
  for (const top of tops) {
    const walk = document.createTreeWalker(top, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const n = walk.currentNode as Text; const el = n.parentElement!;
      if (!el.checkVisibility() || el.closest('svg, thead, .visually-hidden, option')) continue;
      for (const m of n.data.matchAll(/[^\s\-/]+/g)) {
        const r = document.createRange(); r.setStart(n, m.index!); r.setEnd(n, m.index! + m[0].length);
        const at = [...r.getClientRects()].filter((b) => b.width > 0).map((b) => b.top);
        if (!at.length || Math.max(...at) - Math.min(...at) <= 4) continue;
        const cs = getComputedStyle(el);
        ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
        let b: Element = el; while (getComputedStyle(b).display === 'inline') b = b.parentElement!;
        const bs = getComputedStyle(b);
        const box = b.clientWidth - parseFloat(bs.paddingLeft) - parseFloat(bs.paddingRight);
        const chain: string[] = []; for (let a: Element | null = el; a && a !== document.body && chain.length < 4; a = a.parentElement) chain.push(a.tagName.toLowerCase() + (a.className ? '.' + String(a.className).split(' ')[0] : ''));
        out.push(`${m[0]} <${chain.join(' < ')} needs ${Math.round(ctx.measureText(m[0]).width)} of ${box}, ${cs.fontSize} ${cs.fontWeight}`);
      }
    }
  }
  return [...new Set(out)];
}, sel);
const large = (page: Page) => page.evaluate(() => { document.documentElement.style.fontSize = '200%'; }).then(() => pageAnswered(page));
const go = (page: Page, path: string) => page.evaluate((p) => { history.pushState(null, '', p); dispatchEvent(new PopStateEvent('popstate')); }, path);
/** One line per place measured, printed for the report. */
const whole = async (page: Page, sel: string, place: string) => {
  const found = await split(page, sel);
  console.log(`MEASURED ${test.info().title.replace(/^.*?: /, '')} | ${place} | ${found.length ? found.join('; ') : 'whole'}`);
  expect.soft(found, place).toEqual([]);
  expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${place}: nothing sideways`).toBeLessThanOrEqual(1);
};

for (const calm of [false, true]) for (const width of [320, 360]) {
  const look = calm ? 'calm' : 'standard';
  test(`STORY-026 STORY-073 trends at 200%: ${look} ${width}`, async ({ page }) => {
    test.setTimeout(180_000);
    const w = await seedTrendsWorld(db());
    if (calm) await db().exec(chooseLookSql(w.mainUserId, 'calm'));
    await page.setViewportSize({ width, height: 740 });
    await signInAs(page, 'owner');
    await expect(page.getByTestId('whose-button')).toBeVisible();
    await page.goto('/trends');
    if (calm) await page.getByTestId('trends-more').click();
    await expect(page.getByTestId('trends-row-LDL_C')).toBeVisible();
    await large(page);
    await whole(page, '[data-testid="trends-list"]', 'Trends list');
    await everyName(page, calm ? '.trends-row-name' : '.look-cell__name', 'Trends list'); // STORY-133
    for (const code of ['LDL_C', 'CHOL_TOTAL', 'HBA1C']) {
      await page.goto('/trends');
      if (calm) await page.getByTestId('trends-more').click();
      await openTest(page, code);
      await large(page);
      await expect(page.getByTestId('trend-latest')).toBeVisible();
      await whole(page, '[data-testid="trend-title"]', `${code} title`);
      await whole(page, 'main, .calm-main', `${code} trend page`);
      if (code === 'LDL_C') await everyName(page, '[data-testid="trend-title"]', 'trend title');
      if (code === 'LDL_C' && await page.locator('.trend-legend-entry span').count()) await everyName(page, '.trend-legend-entry span', 'chart legend');
      const points = pointLocs(page);
      await expect(points.first()).toBeVisible();
      await points.last().press('Enter'); // not a click: in Firefox, Playwright does not scroll to a shape inside an svg
      await expect(page.locator('[data-testid^="trend-detail-"]').first()).toBeVisible();
      await whole(page, '.trend-card', `${code} point details`);
      if (code === 'LDL_C') await everyName(page, '.trend-card-name strong', 'point details');
    }
  });

  test(`STORY-014 STORY-057 STORY-073 values and report at 200%: ${look} ${width}`, async ({ page }) => {
    test.setTimeout(180_000);
    const w = await seedReviewWorld(db(), { calm });
    await page.setViewportSize({ width, height: 740 });
    await signInAs(page, 'owner');
    await expect(page.getByTestId('whose-button')).toBeVisible();
    await large(page);
    await page.waitForLoadState('networkidle');
    await whole(page, 'main, .calm-main', 'Home with "Values to check"');
    await go(page, '/review');
    await expect(page.locator('h1').first()).toBeVisible();
    await page.waitForLoadState('networkidle');
    await whole(page, 'main, .calm-main', 'Values to check');
    await page.goto(`/reports/${w.data.docs.A.id}`);
    await expect(page.locator('[data-testid^="report-value-name-"]').first()).toBeVisible();
    await large(page);
    await whole(page, calm ? '.report-values-section' : '[data-testid="report-values"]', 'report value cards');
    await everyName(page, calm ? '.report-value-head strong' : '[data-testid^="report-value-name-"]', 'report value cards');
  });
}
