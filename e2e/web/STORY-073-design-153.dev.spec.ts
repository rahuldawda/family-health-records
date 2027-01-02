// STORY-073, STORY-026 and STORY-028 (developer test, design section 153): a narrow-place rule does not show at 100% text; Home has one column where two would split a name; the phone list view has no
// empty "Status:" or "Report range:" line; the Emergency title is whole at 200%. 200% text is the root font size at 200%. Synthetic people only.
import { expect, test, type Page } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { signInAs } from './support/family.ts';
import { chooseLookSql } from './support/look.ts';
import { openTest, pointLocs, seedTrendsWorld } from './support/trends.ts';
import { seedReviewWorld } from './support/review.ts';
import { ROWS } from '../support/seed-review-data.ts';
import { pageAnswered, resize } from './support/viewport.ts';

test.beforeEach(async () => { requireEnv(); });

const text = (page: Page, pct: number) => page.evaluate((t) => { document.documentElement.style.fontSize = `${t}%`; }, pct).then(() => pageAnswered(page));
const weight = (page: Page, sel: string) => page.locator(sel).first().evaluate((e) => getComputedStyle(e).fontWeight);
/** Words under `sel` drawn on two lines. */
const split = (page: Page, sel: string) => page.locator(sel).evaluateAll((tops) => tops.flatMap((top) => {
  const out: string[] = [];
  const walk = document.createTreeWalker(top, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const n = walk.currentNode as Text;
    for (const m of n.data.matchAll(/[^\s\-/]+/g)) {
      const r = document.createRange(); r.setStart(n, m.index!); r.setEnd(n, m.index! + m[0].length);
      const at = [...r.getClientRects()].filter((b) => b.width > 0).map((b) => b.top);
      if (at.length && Math.max(...at) - Math.min(...at) > 4) out.push(m[0]);
    }
  }
  return out;
}));
const columns = (page: Page) => page.locator('.summary-grid').first().evaluate((e) => getComputedStyle(e).gridTemplateColumns.split(' ').length);

for (const calm of [false, true]) {
  const look = calm ? 'calm' : 'standard';
  const open = async (page: Page) => {
    const w = await seedTrendsWorld(db());
    if (calm) await db().exec(chooseLookSql(w.mainUserId, 'calm'));
    await page.setViewportSize({ width: 320, height: 740 });
    await signInAs(page, 'owner');
    await page.goto('/trends');
    if (calm) await page.getByTestId('trends-more').click();
    await openTest(page, 'LDL_C');
    await expect(page.getByTestId('trend-latest')).toBeVisible();
  };

  test(`STORY-026 STORY-073 ${look} 320 px: legend and point details are bold at 100% text, medium at 200% (web)`, async ({ page }) => {
    await open(page);
    const legend = '.trend-legend-entry[aria-pressed="true"] span';
    for (const t of [100, 200, 100]) {
      await text(page, t);
      await expect.poll(() => weight(page, legend), { message: `legend ${t}%` }).toBe(t === 200 ? '500' : '700');
    }
    await pointLocs(page).last().press('Enter'); // not a click: in Firefox, Playwright does not scroll to a shape inside an svg
    for (const t of [100, 200, 100]) {
      await text(page, t);
      await expect.poll(() => weight(page, '.trend-card-name strong'), { message: `point details ${t}%` }).toBe(t === 200 ? '500' : '700');
    }
  });

  test(`STORY-026 STORY-073 ${look} 1280 px: the chart legend stays inside its column at 100% text (web)`, async ({ page }) => {
    await open(page);
    await resize(page, { width: 1280, height: 800 });
    await expect.poll(() => page.locator('.trend-legend-entry').first().evaluate((e) => { const a = e.getBoundingClientRect(); const b = e.parentElement!.getBoundingClientRect(); return Math.round(Math.max(b.left - a.left, a.right - b.right)); })).toBeLessThanOrEqual(0);
  });

  test(`STORY-057 STORY-073 ${look} 320 px: the name on a report value card is bold at 100% text, medium at 200% (web)`, async ({ page }) => {
    const w = await seedReviewWorld(db(), { calm });
    await page.setViewportSize({ width: 320, height: 740 });
    await signInAs(page, 'owner');
    await page.goto(`/reports/${w.data.docs.A.id}`);
    if (!calm) { await expect(page.getByTestId('report-values')).toBeVisible(); for (const t of [100, 200, 100]) { await text(page, t); await expect.poll(() => split(page, '[data-testid^="report-value-name-"]'), { message: `${t}%` }).toEqual([]); } return; }
    await expect(page.locator('.report-value-head strong').first()).toBeVisible();
    for (const t of [100, 200, 100]) {
      await text(page, t);
      await expect.poll(() => weight(page, '.report-value-head strong'), { message: `${t}%` }).toBe(t === 200 ? '500' : '700');
    }
  });

  test(`STORY-028 STORY-073 ${look} Home: one column of cards where two would split a name (web)`, async ({ page }) => {
    const w = await seedTrendsWorld(db());
    if (calm) await db().exec(chooseLookSql(w.mainUserId, 'calm'));
    await page.setViewportSize({ width: calm ? 1024 : 768, height: 800 });
    await signInAs(page, 'owner');
    if (!calm) { await expect(page.locator('[data-testid^="summary-name-"]').first()).toBeVisible(); for (const width of [768, 360, 320]) for (const t of [100, 200, 100]) { await resize(page, { width, height: 800 }); await text(page, t); await expect.poll(() => split(page, '[data-testid^="summary-name-"]'), { message: `${width} ${t}%` }).toEqual([]); } return; }
    await expect(page.locator('.summary-name').first()).toBeVisible();
    for (const t of [100, 200, 100]) {
      await text(page, t);
      // two columns at most, and none narrower than 15rem of the text; the Standard page at 768 and 200% therefore has one
      await expect.poll(() => page.locator('.summary-grid').first().evaluate((e) => { const cols = getComputedStyle(e).gridTemplateColumns.split(' ').map(parseFloat); return cols.length <= 2 && (cols.length === 1 || Math.min(...cols) >= 15 * parseFloat(getComputedStyle(document.documentElement).fontSize) - 1); }), { message: `${t}%` }).toBe(true);
      if (t === 100) expect(await columns(page)).toBe(2);
      else if (!calm) expect(await columns(page)).toBe(1);
      expect(await split(page, '.summary-name'), `${t}%`).toEqual([]);
    }
  });

  for (const width of [320, 360]) {
    test(`STORY-051 STORY-073 ${look} ${width} px: the Emergency title is whole at 200% text (web)`, async ({ page }) => {
      const w = await seedTrendsWorld(db());
      if (calm) await db().exec(chooseLookSql(w.mainUserId, 'calm'));
      await page.setViewportSize({ width, height: 740 });
      await signInAs(page, 'owner');
      await page.getByTestId('home-emergency').click();
      const title = calm ? 'ec-whose-title' : 'ec-page-title'; // STORY-133: in Standard the card opens at once
      await expect(page.getByTestId(title)).toBeVisible();
      await text(page, 200);
      await expect.poll(() => split(page, `[data-testid="${title}"]`)).toEqual([]);
    });
  }

  test(`STORY-026 ${look} 320 px: the list view leaves out a line that has nothing in it (web)`, async ({ page }) => {
    const w = await seedReviewWorld(db(), { calm, rows: ROWS.map((r) => (r.key === 'HDL' ? { ...r, refText: 'Desirable above 40', low: null, high: null, status: 'confirmed' as const } : r)) });
    await page.setViewportSize({ width: 320, height: 740 });
    await signInAs(page, 'owner');
    await expect(page.getByTestId('whose-button')).toBeVisible();
    await page.goto('/trends');
    if (calm) await page.getByTestId('trends-more').click();
    await openTest(page, 'HDL_C');
    await page.locator('[data-testid^="trend-list-toggle-"]').first().click();
    const row = page.getByTestId(`trend-row-${w.data.ids.HDL!}`);
    await expect(row).toContainText('Desirable above 40');
    // every cell is still there for a screen reader; one with nothing in it draws no label and takes no room
    await expect(row.locator('td[data-label="Status"]')).toHaveCount(1);
    const status = await row.locator('td[data-label="Status"]').evaluate((e) => ({ label: getComputedStyle(e, '::before').content, height: e.getBoundingClientRect().height }));
    expect(status).toEqual({ label: 'none', height: 1 });
  });
}
