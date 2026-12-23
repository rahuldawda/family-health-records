// STORY-026 AC-8 and STORY-084 (design review of PR #105, findings 2 to 5): the list, the point details and the tab at the sizes the design review failed them, in Standard and Calm, also at 200% text.
// 200% text is the root font size at 200% (the method of STORY-073-large-text). Seeds and helpers as STORY-026-trend-chart.spec.ts; synthetic people only.
import { expect, test, type Page } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { signInAs } from './support/family.ts';
import { chooseLookSql } from './support/look.ts';
import { T, expectTabState, mainPoints, openDetails, openTest, openTrends, pageOverflowsX, seedTrendsWorld, type World } from './support/trends.ts';

let w: World;
test.beforeEach(async () => { requireEnv(); w = await seedTrendsWorld(db()); });

const bigText = (page: Page) => page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
/** The words (split at spaces and hyphens) drawn on more than one line inside the matched elements. */
const splitWords = (page: Page, selector: string): Promise<string[]> => page.evaluate((sel) => {
  const out: string[] = [];
  for (const root of document.querySelectorAll(sel)) {
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const n = walk.currentNode as Text;
      if (!n.parentElement!.checkVisibility() || n.parentElement!.closest('svg, thead, .visually-hidden')) continue;
      for (const m of n.data.matchAll(/[^\s-]+/g)) {
        const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length);
        const tops = [...r.getClientRects()].filter((b) => b.width > 0).map((b) => b.top);
        if (tops.length && Math.max(...tops) - Math.min(...tops) > 4) out.push(m[0]);
      }
    }
  }
  return out;
}, selector);

for (const look of ['standard', 'calm'] as const) {
  test(`STORY-026 AC-8 "Show as list" (${look}): a status word is never split, nothing scrolls sideways, and the rows become cards when the table does not fit, also at 200% text (web)`, async ({ page }) => {
    if (look === 'calm') await db().exec(chooseLookSql(w.mainUserId, 'calm'));
    await signInAs(page, 'owner');
    await openTrends(page); await expectTabState(page, 'content');
    await openTest(page, 'HDL_C');
    await T(page, 'trend-list-toggle-1').click();
    await expect(T(page, 'trend-table-1')).toBeVisible();
    const tableSpills = () => T(page, 'trend-table-1').evaluate((e) => e.parentElement!.scrollWidth - e.parentElement!.clientWidth);
    for (const big of [false, true]) {
      if (big) await bigText(page);
      for (const width of [360, 768, 1280]) {
        await page.setViewportSize({ width, height: 800 });
        const at = `${look} ${width} ${big ? '200%' : '100%'}`;
        await expect.poll(tableSpills, `${at}: the table fits its box`).toBeLessThanOrEqual(0);
        expect(await splitWords(page, '.range-status, .range-chip'), `${at}: split status words`).toEqual([]);
        expect(await pageOverflowsX(page), `${at}: the page scrolls sideways`).toBe(false);
      }
    }
  });
}

for (const [width, height] of [[1280, 800], [1440, 900]] as const) {
  test(`STORY-026 AC-8 at ${width} by ${height} a clicked point's details are where the person is looking, and the title and "Close" do not squeeze each other (web)`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await signInAs(page, 'owner');
    await openTrends(page); await expectTabState(page, 'content');
    await openTest(page, 'LDL_C');
    const p = mainPoints('LDL_C').find((x) => x.date.startsWith('2019'))!;
    await openDetails(page, p.id);
    for (const id of [`trend-detail-value-${p.id}`, `trend-detail-status-${p.id}`, 'trend-details-title', 'trend-details-close']) {
      await expect(T(page, id), `${id} is on screen`).toBeInViewport({ ratio: 1 });
    }
    expect(await splitWords(page, '.trend-details-head'), 'the title and "Close" keep their words whole').toEqual([]);
  });
}

test('STORY-026 AC-8 Calm at 768 px and 200% text the Trends tab is no wider than the screen (web)', async ({ page }) => {
  await db().exec(chooseLookSql(w.mainUserId, 'calm'));
  await page.setViewportSize({ width: 768, height: 800 });
  await signInAs(page, 'owner');
  await openTrends(page); await expectTabState(page, 'content');
  await bigText(page);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});

test('STORY-026 AC-8 at 360 px the chart text grows with the text size, no year label is cut, and the tooltip does not cover the chart (web)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await signInAs(page, 'owner');
  await openTrends(page); await expectTabState(page, 'content');
  await openTest(page, 'LDL_C');
  const measure = () => page.getByTestId('trend-scroll-1').evaluate((box) => {
    const edge = box.getBoundingClientRect();
    const years = [...box.querySelectorAll('text')].filter((t) => /^20\d\d$/.test(t.textContent ?? ''));
    return {
      size: Number(years[0]!.getAttribute('font-size')),
      cut: years.filter((t) => { const r = t.getBoundingClientRect(); return (r.left < edge.left - 0.5 && r.right > edge.left + 0.5) || (r.right > edge.right + 0.5 && r.left < edge.right); }).map((t) => t.textContent),
    };
  });
  for (const [big, size] of [[false, 16], [true, 32]] as const) {
    if (big) await bigText(page);
    await expect.poll(async () => (await measure()).size, 'chart text size').toBe(size);
    await expect.poll(async () => (await measure()).cut, `${size} px: year labels cut at the edge`).toEqual([]);
    await page.locator('[data-testid^="trend-point-"]').last().focus();
    const tip = (await T(page, 'trend-tooltip').boundingBox())!;
    const plot = (await page.locator('.trend-plot').boundingBox())!;
    expect(tip.y, 'the tooltip is under the plot').toBeGreaterThanOrEqual(plot.y + plot.height - 0.5);
    expect(tip.x).toBeGreaterThanOrEqual(0);
    expect(tip.x + tip.width).toBeLessThanOrEqual(360.5);
    await page.locator('[data-testid^="trend-point-"]').last().blur();
    await expect(T(page, 'trend-tooltip')).toHaveCount(0);
  }
});

for (const look of ['standard', 'calm'] as const) for (const width of [768, 1280]) {
  test(`STORY-026 AC-6 (${look}) at ${width} px and 200% text a click on the newest point opens its details: the line's name does not take the click (web)`, async ({ page }) => {
    if (look === 'calm') await db().exec(chooseLookSql(w.mainUserId, 'calm'));
    await page.setViewportSize({ width, height: 800 });
    await signInAs(page, 'owner');
    await openTrends(page); await expectTabState(page, 'content');
    await bigText(page);
    await openTest(page, 'LDL_C');
    const newest = mainPoints('LDL_C').at(-1)!;
    await T(page, `trend-point-${newest.id}`).click({ timeout: 5000 });
    await expect(T(page, `trend-detail-value-${newest.id}`)).toBeVisible();
  });
}
