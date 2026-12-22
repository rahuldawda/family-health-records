// STORY-027 AC-1 and AC-2 on the web (S5-B7): total cholesterol, HDL and LDL, 2014 to 2026, on one chart with three series and a legend naming each; every year labelled; each series told apart by more than colour;
// the add sheet (adding HDL and LDL to the cholesterol chart, a different unit refused, the series limit); a preset with two units stacks two charts. Plan: docs/testing/s5/S5-B7.md (TC-4, TC-5).
// Ids and words: docs/design/contracts/S5-B7.md. Seeds: `mainTrendData` in e2e/support/seed-trends-data.ts. Synthetic people only. Needs local Supabase and the stand-in.
// The series limit is read from packages/core/src/insights/chart-config.json, never typed (the contract's "up to 8" is out of date: the team lead decided 4 on 21 Dec 2026).
import { expect, test } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { signInAs } from './support/family.ts';
import {
  T, chart, chartReady, expectTabState, focusedId, legendEntries, maxSeries, openPreset, openTest, openTrends, pageOverflowsX, pointIds, seedTrendsWorld, textOf, yearLabels, mainPoints,
} from './support/trends.ts';

test.beforeEach(async () => { requireEnv(); await seedTrendsWorld(db()); });

const NAMES = { CHOL_TOTAL: /total cholesterol/i, HDL_C: /HDL cholesterol/i, LDL_C: /LDL cholesterol/i };
const YEARS = Array.from({ length: 13 }, (_, i) => 2014 + i);

/** Opens the add sheet, adds the test and waits for the sheet to close and the chart to hold one more series. */
async function addTest(page: import('@playwright/test').Page, code: string, expectSeries: number): Promise<void> {
  await T(page, 'trend-add').click();
  await expect(T(page, 'trend-add-sheet')).toBeVisible();
  await T(page, `trend-add-row-${code}`).click();
  await expect(T(page, `trend-add-row-${code}`)).toHaveAttribute('aria-pressed', 'true');
  await T(page, 'trend-add-confirm').click();
  await expect(T(page, 'trend-add-sheet')).toHaveCount(0);
  expect(await focusedId(page), 'focus returns to "Add a test"').toBe('trend-add');
  await expect(legendEntries(page)).toHaveCount(expectSeries);
}

test('STORY-027 AC-2 the Cholesterol preset is one chart with three series, a legend naming each, and every year from 2014 to 2026 labelled once, left to right (web)', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await signInAs(page, 'owner');
  await openTrends(page); await expectTabState(page, 'content');
  await openPreset(page, 'cholesterol');
  await expect(page.locator('[data-testid^="trend-chart-"]')).toHaveCount(1); // one unit, one chart
  await expect(T(page, 'trend-title')).toHaveText('Cholesterol');
  await expect(legendEntries(page)).toHaveCount(3);
  const legend = await textOf(T(page, 'trend-legend-1'));
  for (const re of Object.values(NAMES)) expect(legend).toMatch(re);
  // three series: the points of each marker are on the chart (13 + 13 + 14)
  const ids = await pointIds(page);
  const want = [...mainPoints('CHOL_TOTAL'), ...mainPoints('HDL_C'), ...mainPoints('LDL_C')].map((p) => p.id).sort();
  expect([...ids].sort(), 'every confirmed and unverified value of the three tests, none other').toEqual(want);
  expect(await yearLabels(page), 'every year of the span, once, in order').toEqual(YEARS);
  // the series are still separate: three summaries' worth of facts in the one description
  expect(await textOf(T(page, 'trend-summary-1'))).toMatch(/Olive Owner, .*cholesterol/i);
  await expect(T(page, 'trend-axis-unit-1')).toHaveText('mg/dL');
  await expect(T(page, 'trend-scroll-1')).toHaveCount(0); // 2014 to 2026 fits at 1280
});

test('STORY-027 AC-2 at 360 px the same chart scrolls inside its own region, still labels every year, and opens at the latest results (web)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await signInAs(page, 'owner');
  await openTrends(page); await expectTabState(page, 'content');
  await openPreset(page, 'cholesterol');
  const years = await yearLabels(page);
  expect(years, 'every year is labelled even when the chart scrolls').toEqual(YEARS);
  await expect(T(page, 'trend-scroll-1')).toBeVisible();
  expect(await T(page, 'trend-scroll-1').evaluate((e) => Math.abs(e.scrollWidth - e.clientWidth - e.scrollLeft) <= 2)).toBe(true);
  expect(await pageOverflowsX(page)).toBe(false);
});

test('STORY-027 AC-2 each series differs by line pattern and colour, not colour alone, and its name is written beside it (web)', async ({ page }) => {
  await signInAs(page, 'owner');
  await openTrends(page); await expectTabState(page, 'content');
  await openPreset(page, 'cholesterol');
  const entries = await legendEntries(page).all();
  expect(entries).toHaveLength(3);
  const sig = await Promise.all(entries.map((e) => e.evaluate((el) => {
    const parts = Array.from(el.querySelectorAll('line, path, polyline, rect')).map((n) => { const cs = getComputedStyle(n); return { dash: cs.strokeDasharray, stroke: cs.stroke, fill: cs.fill }; });
    const lines = parts.filter((p) => p.stroke !== 'none' && p.stroke !== 'rgba(0, 0, 0, 0)');
    return { dash: (lines[0]?.dash ?? 'none').replace(/\s+/g, ''), colour: lines[0]?.stroke ?? parts[0]?.fill ?? '' };
  })));
  expect(new Set(sig.map((s) => s.dash)).size, `three different line patterns: ${JSON.stringify(sig.map((s) => s.dash))}`).toBe(3);
  expect(new Set(sig.map((s) => s.colour)).size, 'three different colours').toBe(3);
  // the drawn lines carry the patterns too (at least two of the three are not solid)
  const dashed = await chart(page).evaluate((root) => Array.from(root.querySelectorAll('path, polyline, line')).map((n) => getComputedStyle(n).strokeDasharray).filter((d) => d && d !== 'none').length);
  expect(dashed).toBeGreaterThanOrEqual(2);
  // direct labels: each name is written inside the chart, at the end of its line
  const inside = (await chart(page).evaluate((el) => el.textContent ?? '')).replace(/\s+/g, ' ');
  for (const re of Object.values(NAMES)) expect(inside).toMatch(re);
});

test('STORY-027 AC-2 the legend selects the series that owns the band: exactly one entry is pressed, pressing it again changes nothing, pressing another moves the band and its label (web)', async ({ page }) => {
  await signInAs(page, 'owner');
  await openTrends(page); await expectTabState(page, 'content');
  await openPreset(page, 'cholesterol');
  const pressed = async () => legendEntries(page).evaluateAll((els) => els.map((e) => e.getAttribute('aria-pressed')));
  expect((await pressed()).filter((p) => p === 'true'), 'one pressed from the start').toHaveLength(1);
  const entries = await legendEntries(page).all();
  const firstBand = await textOf(T(page, 'trend-band-1'));
  const startIdx = (await pressed()).indexOf('true');
  await entries[startIdx]!.click();
  expect(await pressed(), 'pressing the pressed one changes nothing').toEqual((await pressed()));
  expect((await pressed()).filter((p) => p === 'true')).toHaveLength(1);
  expect(await textOf(T(page, 'trend-band-1'))).toBe(firstBand);
  const other = startIdx === 0 ? 1 : 0;
  await entries[other]!.click();
  await expect.poll(async () => (await pressed()).indexOf('true')).toBe(other);
  expect((await pressed()).filter((p) => p === 'true')).toHaveLength(1);
  const band = await textOf(T(page, 'trend-band-1'));
  expect(band).not.toBe(firstBand);
  const name = (await textOf(entries[other]!)).replace(/\s+/g, ' ');
  expect(band.toLowerCase(), 'the band label names the series it belongs to').toContain(name.toLowerCase().split(' ')[0]!);
});

test('STORY-027 AC-1 AC-2 open total cholesterol, add HDL and LDL: one chart, three series, a legend naming each, every year labelled; focus comes back to "Add a test" each time (web)', async ({ page }) => {
  await signInAs(page, 'owner');
  await openTrends(page); await expectTabState(page, 'content');
  await openTest(page, 'CHOL_TOTAL');
  await expect(legendEntries(page)).toHaveCount(1);
  await T(page, 'trend-add').click();
  await expect(T(page, 'trend-add-sheet')).toBeVisible();
  await expect(T(page, 'trend-add-title')).toHaveText('Add a test');
  // only tests with results for this person are offered
  await expect(T(page, 'trend-add-row-HDL_C')).toBeVisible();
  await expect(T(page, 'trend-add-row-LDL_C')).toBeVisible();
  for (const absent of ['TG', 'VITD_25OH']) await expect(T(page, `trend-add-row-${absent}`), `${absent}: no checked value for this person`).toHaveCount(0);
  await T(page, 'trend-add-close').click();
  await expect(T(page, 'trend-add-sheet')).toHaveCount(0);
  expect(await focusedId(page)).toBe('trend-add');
  await addTest(page, 'HDL_C', 2);
  await addTest(page, 'LDL_C', 3);
  const legend = await textOf(T(page, 'trend-legend-1'));
  for (const re of Object.values(NAMES)) expect(legend).toMatch(re);
  expect(await yearLabels(page)).toEqual(YEARS);
  expect(await pointIds(page)).toHaveLength(mainPoints('CHOL_TOTAL').length + mainPoints('HDL_C').length + mainPoints('LDL_C').length);
  // a test already on the chart cannot be added twice
  await T(page, 'trend-add').click();
  await expect(T(page, 'trend-add-row-LDL_C')).toHaveAttribute('aria-pressed', 'true');
  await T(page, 'trend-add-close').click();
});

test('STORY-027 AC-6 a test in another unit is refused: "Different unit" on its row, the message and "Open its chart", the chart unchanged, and the link opens that test on its own (web)', async ({ page }) => {
  await signInAs(page, 'owner');
  await openTrends(page); await expectTabState(page, 'content');
  await openTest(page, 'LDL_C');
  const before = await pointIds(page);
  await T(page, 'trend-add').click();
  await expect(T(page, 'trend-add-sheet')).toBeVisible();
  await expect(T(page, 'trend-add-reason-HBA1C')).toHaveText('Different unit');
  await expect(T(page, 'trend-add-row-HBA1C')).toHaveAttribute('aria-disabled', 'true');
  await expect(T(page, 'trend-add-row-HDL_C'), 'a test in the same unit has no reason line').toBeVisible();
  await expect(T(page, 'trend-add-reason-HDL_C')).toHaveCount(0);
  await T(page, 'trend-add-row-HBA1C').click({ force: true });
  await expect(T(page, 'trend-unit-refused')).toBeVisible();
  expect(await textOf(T(page, 'trend-unit-refused'))).toMatch(/uses a different unit and cannot be drawn on this chart\. Open it on its own\.$/);
  await expect(T(page, 'trend-open-own')).toHaveText('Open its chart');
  await expect(T(page, 'trend-add-row-HBA1C')).not.toHaveAttribute('aria-pressed', 'true');
  expect(await pointIds(page), 'the chart is unchanged').toEqual(before);
  await T(page, 'trend-open-own').click();
  await expect(T(page, 'trend-add-sheet')).toHaveCount(0);
  await chartReady(page, 1);
  await expect(T(page, 'trend-axis-unit-1')).toHaveText('%');
  await expect(legendEntries(page)).toHaveCount(1);
  expect(await pointIds(page)).toEqual(mainPoints('HBA1C').map((p) => p.id));
});

test('STORY-027 AC-7 at the configured limit the next test is refused with the number from the configuration, and the set does not change (web)', async ({ page }) => {
  const max = maxSeries();
  expect(max, 'the seed has five tests in mg/dL (CHOL_TOTAL, HDL_C, LDL_C, GLU_FASTING, CREAT): a higher limit needs more seed').toBeLessThan(5);
  expect(max).toBeGreaterThanOrEqual(2);
  await signInAs(page, 'owner');
  await openTrends(page); await expectTabState(page, 'content');
  await openTest(page, 'CHOL_TOTAL');
  const candidates = ['HDL_C', 'LDL_C', 'GLU_FASTING', 'CREAT'];
  for (let n = 2; n <= max; n++) await addTest(page, candidates[n - 2]!, n);
  await expect(legendEntries(page)).toHaveCount(max);
  const message = `You can show up to ${max} tests on one chart`;
  // shown at the last one that fits, and again when one more is tried
  await T(page, 'trend-add').click();
  await expect(T(page, 'trend-add-sheet')).toBeVisible();
  await expect(T(page, 'trend-limit')).toHaveText(message);
  const next = candidates[max - 1]!;
  await T(page, `trend-add-row-${next}`).click({ force: true });
  await expect(T(page, 'trend-limit')).toHaveText(message);
  await expect(T(page, `trend-add-row-${next}`)).not.toHaveAttribute('aria-pressed', 'true');
  await T(page, 'trend-add-close').click();
  await expect(legendEntries(page)).toHaveCount(max);
  expect(await textOf(T(page, 'trend-legend-1'))).not.toMatch(/glucose|creatinine/i);
});

test('STORY-027 AC-6 a preset with two units stacks one chart per unit; a test added to it goes to the first chart, and one in a different unit is refused (web)', async ({ page }) => {
  await signInAs(page, 'owner');
  await openTrends(page); await expectTabState(page, 'content');
  await openPreset(page, 'sugar');
  await chartReady(page, 2);
  await expect(T(page, 'trend-heading-1')).toBeVisible(); await expect(T(page, 'trend-heading-2')).toBeVisible();
  await expect(T(page, 'trend-axis-unit-1')).toHaveText('mg/dL');
  await expect(T(page, 'trend-axis-unit-2')).toHaveText('%');
  expect(await pointIds(page, 1)).toEqual(mainPoints('GLU_FASTING').map((p) => p.id));
  expect(await pointIds(page, 2)).toEqual(mainPoints('HBA1C').map((p) => p.id));
  await T(page, 'trend-add').click();
  await expect(T(page, 'trend-add-sheet')).toBeVisible();
  await T(page, 'trend-add-row-TSH').click({ force: true });
  await expect(T(page, 'trend-unit-refused')).toBeVisible();
  await T(page, 'trend-add-row-LDL_C').click();
  await T(page, 'trend-add-confirm').click();
  await expect(T(page, 'trend-add-sheet')).toHaveCount(0);
  await expect(legendEntries(page, 1)).toHaveCount(2);
  await expect(legendEntries(page, 2)).toHaveCount(1);
});
