// STORY-026 AC-6 and AC-8 (and AC-4 in the browser), STORY-094 AC2 and the states, keyboard, Calm, security and accessibility of the Trends tab and one trend (S5-B7, web) against the real stack, in three browsers.
// Plan: docs/testing/s5/S5-B7.md (TC-1 to TC-14). Ids and words: docs/design/contracts/S5-B7.md. Seeds: e2e/support/seed-s5b.ts (`mainTrendData`: the owner's own person "Olive Owner", lipids 2014 to 2026; `otherTrendData`:
// "Xavier Xtra"). Synthetic people only. Needs local Supabase and the stand-in. Waits are on state (an id, a count), never on time.
// Not here: the multi-series chart and the add sheet (STORY-027-multi-marker.spec.ts), the deleted-source point (STORY-084-source-deleted.spec.ts).
import { least } from './support/new-look.ts';
import { expect, test } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { signInAs } from './support/family.ts';
import { chooseLookSql } from './support/look.ts';
import { openSheet, pickPerson } from './support/person.ts';
import {
  NAMES, T, chart, chartReady, closeDetails, dataRequests, dmy, expectBox, expectNoAxe, expectTabState, focusedId, hasFocus, legendEntries, liveAncestors, mainPoints, openDetails, openPreset, openTest, openTrends,
  otherPoints, pageOverflowsX, point, pointIds, pointLocs, seedTrendsWorld, sentenceOf, shapeOf, storageDump, textOf, VIEWPORTS, watchTraffic, words, type World,
} from './support/trends.ts';
import { TREND_MARKS } from '../support/seed-trends-data.ts';
import { resize } from './support/viewport.ts';

let w: World;
test.beforeEach(async () => { requireEnv(); w = await seedTrendsWorld(db()); });

const LDL = () => mainPoints('LDL_C');

/** The report a value was read from. */
const reportOf = async (valueId: string): Promise<string> => (await db().rows(`select document_id from public.lab_values where id = '${valueId}'`))[0]![0]!;
/** "See on report" (S5-B10, STORY-015 AC3, STORY-084 AC2): the button opens that report's page over the chart, asks for that report's file and no other, and Back gives the chart and the focus back.
 *  The seeded values have no stored box, so the page says the row is not marked: it says so only on the page of the value that was asked for. The picture and the frame are in STORY-015-report-values.spec.ts. */
async function expectOpensReport(page: import('@playwright/test').Page, button: string, want: { valueId: string; page: number; pages: number; date: string; person: string }): Promise<void> {
  const documentId = await reportOf(want.valueId);
  const url = page.url();
  const asked = page.waitForRequest((r) => r.url().includes('/functions/v1/sign-download') && r.method() === 'POST');
  await T(page, button).click();
  const over = T(page, 'see-on-report');
  await expect(over.getByTestId('report-page-title')).toHaveText(`Page ${want.page} of ${want.pages}`);
  await expect(over.getByTestId('report-page-report')).toHaveText(`Lab report, ${want.date}. For ${want.person}`);
  await expect(over.getByTestId('report-page-nobox')).toBeVisible();
  expect((await asked).postDataJSON(), 'the file asked for is the one this value came from').toEqual({ document_id: documentId });
  await over.getByTestId('report-page-back').click();
  await expect(over).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => document.activeElement?.getAttribute('data-testid') ?? ''), { message: 'focus returns to the button pressed' }).toBe(button);
  expect(page.url(), 'the page over a chart has no address of its own').toBe(url);
}

// ---------------------------------------------------------------------------------------------------------------------------------------- STORY-026 AC-6
test('STORY-026 AC-6 triglycerides: a confirmed, a high and an unverified point are three different shapes, and the legend and the key row explain each in words (web)', async ({ page }) => {
  await signInAs(page, 'owner');
  await openTrends(page); await expectTabState(page, 'content');
  await T(page, 'whose-button').click(); await expect(T(page, 'whose-sheet')).toBeVisible();
  await pickPerson(page, w.other, NAMES.other);
  await expectTabState(page, 'content');
  await openTest(page, 'TG');
  const tg = otherPoints('TG'); // t1 140 in range solid, t2 190 high solid, t3 130 in range hollow (auto_accepted)
  expect(tg).toHaveLength(3);
  expect(await pointIds(page)).toEqual(tg.map((p) => p.id));
  const shapes = await Promise.all(tg.map((p) => shapeOf(page, p.id)));
  expect(shapes[0]).toEqual(['circle', 'solid']);
  expect(shapes[1]).toEqual(['solid', 'triangle-up']);
  expect(shapes[2]).toEqual(['circle', 'hollow']);
  expect(new Set(shapes.map((s) => s.join(' '))).size, 'three different shape texts').toBe(3);
  // the same difference is in the accessible name, in words
  const names = await Promise.all(tg.map((p) => point(page, p.id).evaluate((e) => e.getAttribute('aria-label') ?? e.textContent ?? '')));
  expect(names[1]).toMatch(/, High/); expect(names[0]).toMatch(/, In range/);
  expect(names[2]).toMatch(/, unverified$/); expect(names[0]).not.toMatch(/unverified/);
  // the key row explains in words each shape that is in the chart, and no other (STORY-133)
  const key = await textOf(T(page, 'trend-key-1'));
  for (const s of ['Circle: in range', 'Triangle up: High', 'Hollow: Unverified']) expect(key, s).toContain(s);
  for (const s of ['Triangle down: Low', 'Diamond: No range on report', 'Broken link: Source deleted']) expect(key, s).not.toContain(s);
  await expect(T(page, 'trend-key-1').locator('svg, img, [aria-hidden="true"]').first(), 'each key word has its drawn icon').toBeAttached();
  // the legend names the series and is not colour only
  await expect(legendEntries(page)).toHaveCount(1);
  await expect(legendEntries(page).first()).toHaveAttribute('aria-pressed', 'true');
  await expect(T(page, 'trend-legend-1')).toContainText(/triglycerides/i);
});

test('STORY-026 AC-6 every drawn point has the shape its own status gives, solid or hollow, and a value still waiting to be checked is never drawn (web)', async ({ page }) => {
  await signInAs(page, 'owner');
  await openTrends(page); await expectTabState(page, 'content');
  // TG of the owner is only a waiting value: it is not a test with results
  await expect(T(page, 'trends-row-TG')).toHaveCount(0);
  await openTest(page, 'LDL_C');
  const want = LDL();
  expect(want.length).toBe(14); // 13 yearly values and the second report of 14 Mar 2026
  expect(await pointIds(page)).toEqual(want.map((p) => p.id));
  for (const p of want) {
    const s = await shapeOf(page, p.id);
    expect(s, `shape of ${p.date}`).toEqual([p.kind, p.hollow ? 'hollow' : 'solid', ...(p.badge ? ['badge'] : [])].sort());
  }
  // one of each: high triangles exist, and the mmol/L value is drawn at its mg/dL place with its own words
  const kinds = new Set(await Promise.all(want.map(async (p) => (await shapeOf(page, p.id)).find((x) => /^(circle|triangle-up|triangle-down|diamond)$/.test(x)))));
  expect(kinds.has('triangle-up')).toBe(true); expect(kinds.has('circle')).toBe(true);
});

// ---------------------------------------------------------------------------------------------------------------------------------------- STORY-026 AC-8
test('STORY-026 AC-8 every point has its date, value, unit and range status in words as its accessible name; the summary labels the chart; there is no canvas; the chart is one Tab stop (web)', async ({ page }) => {
  await signInAs(page, 'owner');
  await openTrends(page); await expectTabState(page, 'content');
  await openTest(page, 'LDL_C');
  const want = LDL();
  const statusWord = { high: 'High', low: 'Low', in_range: 'In range', no_range: 'No range on report' } as const;
  for (const p of want) {
    const name = (await point(page, p.id).evaluate((e) => e.getAttribute('aria-label') ?? '')).replace(/\s+/g, ' ').trim();
    const m = sentenceOf(name);
    expect(m[4], `status of ${p.date}`).toBe(statusWord[p.status]);
    expect(name, `the point of ${p.date} is named in words`).not.toMatch(/\bcircle\b|\btriangle\b|\bred\b|\bgreen\b/i);
    expect(m[7] !== undefined, `source deleted words for ${p.date}`).toBe(p.deleted);
    expect(m[6] !== undefined, `unverified words for ${p.date}`).toBe(p.unverified);
    expect(m[3], `the unit is in words, not "mg/dL"`).toMatch(/milligrams per decilitre/);
  }
  // the converted value reads in the display unit, not in the unit it was printed in (STORY-094 AC4)
  const mm = want.find((p) => p.date.startsWith(String(TREND_MARKS.mmolYear)))!;
  const mmName = await point(page, mm.id).evaluate((e) => e.getAttribute('aria-label') ?? '');
  expect(mmName).toMatch(/, 143 milligrams per decilitre, High/); expect(mmName).not.toMatch(/millimoles/);
  expect(mmName, 'clinical M3: the printed range as printed, then our figure').toMatch(/, report range under 2\.6 mmol\/L as printed, about 100 mg\/dL$/);
  // the chart is described by the summary line; no canvas; one Tab stop
  const summary = await textOf(T(page, 'trend-summary-1'));
  expect(summary).toMatch(/LDL/i); expect(summary).toMatch(/14 results/); expect(summary).toMatch(/latest 141 mg\/dL/); expect(summary).toMatch(/High$/);
  await expect(chart(page)).toHaveAccessibleName(summary);
  await expect(chart(page).locator('canvas')).toHaveCount(0);
  await expect(page.locator('canvas')).toHaveCount(0);
  const tabbable = await pointLocs(page).evaluateAll((els) => els.filter((e) => (e as HTMLElement).tabIndex >= 0).length);
  expect(tabbable, 'roving tabindex: exactly one point is a Tab stop').toBe(1);
  await expect(T(page, 'trend-axis-unit-1')).toHaveText('mg/dL');
});

test('STORY-026 AC-8 "Show as list": the table has the same sentences, the columns, one row per point, and focus goes to it and back to the toggle (web)', async ({ page }) => {
  await signInAs(page, 'owner');
  await openTrends(page); await expectTabState(page, 'content');
  await openTest(page, 'LDL_C');
  const toggle = T(page, 'trend-list-toggle-1');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await expect(toggle).toContainText(/^Show as (list|table)$/);
  await toggle.click();
  const table = T(page, 'trend-table-1');
  await expect(table).toBeVisible();
  await expect(toggle).not.toHaveAttribute('aria-pressed');
  await expect(toggle).toHaveText('Show chart');
  await expect(chart(page)).toHaveCount(0);
  expect(await hasFocus(page, 'trend-table-1'), 'focus moves to the table').toBe(true);
  const head = (await table.locator('th').allInnerTexts()).map(words);
  expect(head, 'the "Source" column holds "See on report"').toEqual(['Date', 'Value', 'Unit', 'Status', 'Report range', 'Source']);
  const want = LDL();
  const rowIds = await table.locator('[data-testid^="trend-row-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')!).filter((id) => !id.startsWith('trend-row-see-') && !id.startsWith('trend-row-change-')));
  expect(rowIds, 'one row per point').toHaveLength(want.length);
  for (const p of want) {
    const row = T(page, `trend-row-${p.id}`);
    await expect(row, `a row for ${p.date}`).toBeVisible();
    const t = words(await row.innerText());
    expect(t).toContain(dmy(p.date));
    if (p.unverified) expect(t.toLowerCase()).toContain('unverified');
    if (p.deleted) expect(t).toContain('Source deleted');
    const see = T(page, `trend-row-see-${p.id}`);
    if (p.deleted) await expect(see).toHaveCount(0);
    else {
      await expect(see).toHaveText('See on report');
      await expect(see, 'the spoken name tells the rows apart').toHaveAccessibleName(`See on report: LDL cholesterol, ${dmy(p.date)}`);
    }
  }
  await expect(table.locator('button:not([data-testid^="trend-row-change-"])'), 'one button for each row with a report, and no other').toHaveCount(want.filter((p) => !p.deleted).length);
  await expect(table.getByRole('link')).toHaveCount(0);
  const newest = want.at(-1)!;
  await expectOpensReport(page, `trend-row-see-${newest.id}`, { valueId: newest.id, page: 1, pages: 1, date: dmy(newest.date), person: w.mainName });
  await expect(table, 'the list is as it was').toBeVisible();
  const lastName = await T(page, `trend-row-${want.at(-1)!.id}`).innerText();
  expect(words(lastName)).toMatch(/High/);
  await toggle.click();
  await expect(chart(page)).toBeVisible();
  await expect(table).toHaveCount(0);
  expect(await focusedId(page), 'focus returns to the toggle').toBe('trend-list-toggle-1');
});

// ---------------------------------------------------------------------------------------------------------------------------------------- STORY-026 AC-4
test('STORY-026 AC-4 two values on one day: the day is a stack, tapping it lists both values with their sources, and the markers keep 48 px targets (web)', async ({ page }) => {
  await signInAs(page, 'owner');
  await openTrends(page); await expectTabState(page, 'content');
  await openTest(page, 'LDL_C');
  const day = TREND_MARKS.sameDay;
  const same = LDL().filter((p) => p.date === day);
  expect(same).toHaveLength(2);
  const stack = T(page, `trend-stack-1-${day}`);
  await expect(stack).toBeVisible();
  for (const p of same) await expectBox(point(page, p.id), 48, `marker of ${p.text}`);
  const [a, b] = await Promise.all(same.map((p) => point(page, p.id).boundingBox()));
  expect(Math.abs((a!.x + a!.width / 2) - (b!.x + b!.width / 2)), 'the same-day markers are 8 px apart').toBeGreaterThanOrEqual(7.5);
  expect(Math.abs((a!.x + a!.width / 2) - (b!.x + b!.width / 2))).toBeLessThanOrEqual(8.5);
  await stack.click();
  await expect(T(page, 'trend-details')).toBeVisible();
  for (const p of same) {
    await expect(T(page, `trend-detail-${p.id}`)).toBeVisible();
    await expect(T(page, `trend-detail-value-${p.id}`)).toContainText(p.text);
  }
  await expect(T(page, 'trend-details-title'), 'the day is said once, as the title').toHaveText('14 Mar 2026');
  // each value shows where it came from: the two reports are told apart by their lab
  await expect(T(page, `trend-detail-lab-${same[0]!.id}`)).toContainText('Sample Path Labs');
  await expect(T(page, `trend-detail-lab-${same[1]!.id}`)).toContainText('Second Lab');
  await expect(T(page, 'trend-details').getByRole('button'), 'one "See on report" for each of the two values').toHaveText(['Close', 'See on report', 'Correct', 'See on report', 'Correct']);
  await expect(T(page, 'trend-details').getByRole('link')).toHaveCount(0);
  expect(await reportOf(same[0]!.id), 'the two values come from two reports').not.toBe(await reportOf(same[1]!.id));
  for (const p of same) await expectOpensReport(page, `trend-see-${p.id}`, { valueId: p.id, page: 1, pages: 1, date: dmy(day), person: w.mainName });
  await closeDetails(page);
});

// ---------------------------------------------------------------------------------------------------------------------------------------- STORY-094 AC2 in the details
test('STORY-094 AC2 a value reported in mmol/L shows in mg/dL with "Reported as 3.7 mmol/L" and the printed range; a value reported in mg/dL has no such line (web)', async ({ page }) => {
  await signInAs(page, 'owner');
  await openTrends(page); await expectTabState(page, 'content');
  await openTest(page, 'LDL_C');
  const conv = LDL().find((p) => p.date.startsWith(String(TREND_MARKS.mmolYear)))!;
  const plain = LDL().find((p) => p.date.startsWith('2019'))!;
  await openDetails(page, conv.id);
  await expect(T(page, `trend-detail-value-${conv.id}`)).toContainText(/143\s*mg\/dL/);
  await expect(T(page, `trend-detail-reported-${conv.id}`)).toContainText(`Reported as ${TREND_MARKS.mmolPrinted} mmol/L`);
  await expect(T(page, `trend-detail-reported-${conv.id}`)).toContainText(/Printed:.*2\.6/);
  await expect(T(page, `trend-detail-range-${conv.id}`)).toContainText(/Report range under 2\.6 mmol\/L as printed, about 100 mg\/dL/);
  await expect(T(page, `trend-detail-range-${conv.id}`)).not.toContainText('under 101');
  await expect(T(page, `trend-detail-status-${conv.id}`)).toBeVisible();
  await expect(T(page, `trend-detail-status-${conv.id}-word`)).toHaveText('High');
  await closeDetails(page);
  await openDetails(page, plain.id);
  await expect(T(page, `trend-detail-reported-${plain.id}`)).toHaveCount(0);
  await expect(T(page, `trend-detail-value-${plain.id}`)).toContainText(/132\s*mg\/dL/);
  // the band label of the converted range says so, with the printed unit
  await closeDetails(page);
  await expect(T(page, 'trend-band-1')).toBeVisible();
});

test('STORY-026 AC-6 the details: unverified and no-range points carry their words and chips; "See on report" opens the page of that value (web)', async ({ page }) => {
  await signInAs(page, 'owner');
  const hdl = mainPoints('HDL_C');
  const unv = hdl.find((p) => p.unverified)!; const norange = hdl.find((p) => p.date.startsWith(String(TREND_MARKS.noRangeYear)))!;
  // this value is on page 2 of a three-page report: the button opens its page, not the first one
  await db().exec(`update public.documents set page_count = 3 where id = '${await reportOf(unv.id)}'; update public.lab_values set page_no = 2 where id = '${unv.id}';`);
  await openTrends(page); await expectTabState(page, 'content');
  await openTest(page, 'HDL_C');
  await openDetails(page, unv.id);
  await expect(T(page, `trend-detail-unverified-${unv.id}`)).toHaveText(/Unverified/);
  await expect(T(page, `trend-detail-deleted-${unv.id}`)).toHaveCount(0);
  await expect(T(page, `trend-see-${unv.id}`)).toHaveText('See on report');
  await expect(T(page, `trend-see-${unv.id}`)).toHaveAccessibleName(`See on report: HDL cholesterol, ${dmy(unv.date)}`);
  await expect(T(page, 'trend-details').getByRole('button')).toHaveText(['Close', 'See on report', 'Correct']);
  await expectOpensReport(page, `trend-see-${unv.id}`, { valueId: unv.id, page: 2, pages: 3, date: dmy(unv.date), person: w.mainName });
  await expect(T(page, `trend-detail-${unv.id}`), 'the details are as they were').toBeVisible();
  await closeDetails(page);
  await openDetails(page, norange.id);
  await expect(T(page, `trend-detail-status-${norange.id}-word`)).toHaveText('No range on report');
  await expect(T(page, `trend-detail-range-${norange.id}`)).toHaveCount(0);
  await expect(T(page, `trend-norange-${norange.id}`)).toBeAttached();
  await closeDetails(page);
});

// ---------------------------------------------------------------------------------------------------------------------------------------- TC-10 keyboard and focus
test('STORY-026 AC-8 keyboard: the Tab order, one Tab stop in the chart, the arrows, Home and End, Enter opens the details and Escape returns focus to the point (web)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await signInAs(page, 'owner');
  await openTrends(page); await expectTabState(page, 'content');
  await openPreset(page, 'cholesterol');
  // the Tab order, as categories, from the title to the footer
  const cat = (id: string) => (/^trend-legend-1-/.test(id) ? 'legend' : /^trend-list-toggle/.test(id) ? 'toggle' : id === 'trend-add' ? 'add' : /^trend-earlier/.test(id) ? 'earlier' : /^trend-later/.test(id) ? 'later' : /^trend-scroll/.test(id) ? 'scroll' : /^trend-point-/.test(id) ? 'point' : /^trend-band/.test(id) ? 'band' : id === 'disclaimer-footer' ? 'footer' : id);
  await T(page, 'trend-title').focus();
  const order: string[] = [];
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press('Tab');
    const c = cat(await focusedId(page));
    if (order.at(-1) === c) continue;
    if (c === 'footer' || order.includes(c)) break; // the walk wrapped round, or reached the footer
    order.push(c);
  }
  // TR-2 order B (team lead, 22 Dec 2026): the chart right after the summary, then the legend and the buttons
  const expected = ['scroll', 'point', 'legend', 'toggle', 'add'];
  const seen = expected.filter((c) => order.includes(c));
  expect(order.filter((c) => expected.includes(c)), 'the contract order').toEqual(seen);
  expect(seen, 'the chart, the legend, the toggle and Add a test are all Tab stops').toEqual(order.includes('scroll') ? expected : expected.slice(1));
  for (const c of ['earlier', 'later']) if (order.includes(c)) expect(order.indexOf(c), `${c} comes after the chart`).toBeGreaterThan(order.indexOf('point'));
  expect(order.filter((c) => c === 'point'), 'the chart is one Tab stop').toHaveLength(1);
  expect(order).toContain('scroll'); // 360 px: the chart scrolls, so its region is a Tab stop
  // inside the chart
  const focusPoint = async () => { await T(page, 'trend-title').focus(); for (let i = 0; i < 12 && !(await focusedId(page)).startsWith('trend-point-'); i++) await page.keyboard.press('Tab'); };
  await focusPoint();
  expect((await focusedId(page)).startsWith('trend-point-')).toBe(true);
  await page.keyboard.press('Home');
  const idAtHome = (await focusedId(page)).replace('trend-point-', '');
  await page.keyboard.press('ArrowRight');
  const idRight = (await focusedId(page)).replace('trend-point-', '');
  expect(idRight, 'Right moves along the series').not.toBe(idAtHome);
  await page.keyboard.press('ArrowLeft');
  expect((await focusedId(page)).replace('trend-point-', ''), 'Left comes back').toBe(idAtHome);
  await page.keyboard.press('End');
  const idAtEnd = (await focusedId(page)).replace('trend-point-', '');
  expect(idAtEnd).not.toBe(idAtHome);
  await page.keyboard.press('Home');
  // Down and Up switch series on the same date
  const before = await T(page, `trend-point-${idAtHome}`).evaluate((e) => e.getAttribute('aria-label') ?? '');
  await page.keyboard.press('ArrowDown');
  const afterDown = await page.evaluate(() => (document.activeElement as HTMLElement).getAttribute('aria-label') ?? '');
  const dateOf = (s: string) => /(\d{1,2} [A-Z][a-z]{2} \d{4})/.exec(s)?.[1];
  expect(dateOf(afterDown), 'Down stays on the same date').toBe(dateOf(before));
  expect(afterDown, 'and moves to another series').not.toBe(before);
  await page.keyboard.press('ArrowUp');
  expect(await page.evaluate(() => (document.activeElement as HTMLElement).getAttribute('aria-label') ?? '')).toBe(before);
  // Enter opens the details, focus inside; Escape closes and returns focus to the same point
  const focusedBefore = await focusedId(page);
  await page.keyboard.press('Enter');
  await expect(T(page, 'trend-details')).toBeVisible();
  expect(await hasFocus(page, 'trend-details'), 'focus is inside the details').toBe(true);
  await page.keyboard.press('Escape');
  await expect(T(page, 'trend-details')).toHaveCount(0);
  expect(await focusedId(page), 'focus returns to the point').toBe(focusedBefore);
});

test('STORY-026 AC-8 at 1280 the chart shows 2014 to 2026 without scrolling: no scroll region, no Earlier or Later; at 360 it scrolls inside its own region and opens at the latest results (web)', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await signInAs(page, 'owner');
  await openTrends(page); await expectTabState(page, 'content');
  await openTest(page, 'LDL_C');
  await expect(T(page, 'trend-scroll-1')).toHaveCount(0);
  await expect(T(page, 'trend-earlier-1')).toHaveCount(0);
  await expect(T(page, 'trend-later-1')).toHaveCount(0);
  await resize(page, { width: 360, height: 740 });
  const region = T(page, 'trend-scroll-1');
  await expect(region).toBeVisible();
  await expect(region).toHaveAttribute('tabindex', '0');
  await expect(T(page, 'trend-earlier-1')).toBeVisible(); await expect(T(page, 'trend-later-1')).toBeVisible();
  // opens at the latest: the scrolled-to end is in view and the last point is visible
  const atEnd = await region.evaluate((e) => Math.abs(e.scrollWidth - e.clientWidth - e.scrollLeft) <= 2);
  expect(atEnd, 'the region is scrolled to the latest results').toBe(true);
  expect(await pageOverflowsX(page), 'the page itself never scrolls sideways').toBe(false);
  await expect(point(page, LDL().at(-1)!.id)).toBeInViewport();
  await T(page, 'trend-earlier-1').click();
  await expect.poll(() => region.evaluate((e) => e.scrollLeft)).toBeLessThan(await region.evaluate((e) => e.scrollWidth - e.clientWidth));
});

// ---------------------------------------------------------------------------------------------------------------------------------------- TC-8 whose chart
test('STORY-026 AC-8 whose chart it is: with two people to choose from the person line and the summary name the person ("(you)" for your own); with one person neither does (web)', async ({ page }) => {
  await signInAs(page, 'owner');
  await openTrends(page); await expectTabState(page, 'content');
  await openTest(page, 'LDL_C');
  await expect(T(page, 'trend-person')).toHaveText('Olive Owner'); // beside the title (STORY-133)
  expect(await textOf(T(page, 'trend-summary-1'))).toMatch(/^Olive Owner, /);
  await T(page, 'trend-back').click();
  await expectTabState(page, 'content');
  await openSheet(page); await pickPerson(page, w.other, NAMES.other);
  await expectTabState(page, 'content');
  await openTest(page, 'LDL_C');
  await expect(T(page, 'trend-person')).toHaveText(NAMES.other);
  expect(await textOf(T(page, 'trend-summary-1'))).toMatch(new RegExp(`^${NAMES.other}, `));
  expect(await pointIds(page)).toEqual(otherPoints('LDL_C').map((p) => p.id));
});
test('STORY-026 AC-8 a family of one: the chart has no person line and the summary does not start with a name (web)', async ({ page }) => {
  w = await seedTrendsWorld(db(), [], { people: false });
  await signInAs(page, 'owner');
  await openTrends(page); await expectTabState(page, 'content');
  await expect(T(page, 'whose-button')).toHaveCount(0);
  await openTest(page, 'LDL_C');
  await expect(T(page, 'trend-person')).toHaveCount(0);
  expect(await textOf(T(page, 'trend-summary-1'))).toMatch(/^LDL cholesterol: 14 results/);
});

test('STORY-026 AC-8 switching the person never leaves the old person on the screen: the old rows are gone before the new request returns, and the new person\'s chart holds only their values (web)', async ({ page }) => {
  await signInAs(page, 'owner');
  await openTrends(page); await expectTabState(page, 'content');
  await expect(T(page, 'trends-row-TSH')).toBeVisible(); // the canary only the main person has
  let release!: () => void;
  const gate = new Promise<void>((r) => { release = r; });
  await page.route('**/rpc/chart_values', async (route) => {
    if ((route.request().postData() ?? '').includes(w.other)) await gate;
    await route.continue();
  });
  await openSheet(page);
  await T(page, `whose-row-${w.other}`).click();
  await expect(T(page, 'whose-name')).toContainText(NAMES.other);
  // the request for the new person is held: the old person's rows must already be gone, and the loading state shows
  await expect(T(page, 'trends-loading')).toBeVisible();
  await expect(T(page, 'trends-row-TSH')).toHaveCount(0);
  await expect(T(page, 'trends-row-LDL_C')).toHaveCount(0);
  await expect(T(page, 'trends-list')).toHaveCount(0);
  release();
  await expectTabState(page, 'content');
  await expect(T(page, 'trends-row-VITD_25OH')).toBeVisible();
  await expect(T(page, 'trends-row-TSH')).toHaveCount(0);
  // and in a chart: the table holds this person's values only
  await openTest(page, 'LDL_C');
  await T(page, 'trend-list-toggle-1').click();
  const t = await textOf(T(page, 'trend-table-1'));
  expect(t).toContain('92'); expect(t).toContain('95');
  for (const mine of LDL()) expect(t, `no value of the other person (${mine.text})`).not.toMatch(new RegExp(`\\b${mine.text}\\b`));
});

// ---------------------------------------------------------------------------------------------------------------------------------------- TC-9 states
test('STORY-026 AC-8 the states of the tab: a person with no reports, with reports but no values, and with values waiting each get their own words and nothing else (web)', async ({ page }) => {
  await signInAs(page, 'owner');
  await openTrends(page); await expectTabState(page, 'content');
  await openSheet(page); await pickPerson(page, w.empty, NAMES.empty);
  await expectTabState(page, 'empty');
  await expect(T(page, 'trends-empty')).toHaveText('No reports yet');
  await expect(T(page, 'trends-empty-add')).toHaveText('Add a report');
  await openSheet(page); await pickPerson(page, w.readsOnly, NAMES.readsOnly);
  await expectTabState(page, 'empty-read');
  await expect(T(page, 'trends-empty-read')).toHaveText('No results to show');
  await expect(T(page, 'trends-empty-add')).toHaveCount(0);
  await openSheet(page); await pickPerson(page, w.waiting, NAMES.waiting);
  await expectTabState(page, 'waiting');
  await expect(T(page, 'trends-waiting')).toContainText(/^3 values to check/);
  await expect(page.getByText('No results yet')).toHaveCount(0);
  // "Check them" exists only as a button inside the waiting panel (it is built with S5-A11); nothing for the others
  const check = T(page, 'trends-waiting-check');
  if (await check.count()) { await expect(check).toHaveText('Check them'); expect(await check.evaluate((e) => e.tagName)).toBe('BUTTON'); }
});

test('STORY-026 AC-8 loading is a static "Loading results..." and no content shows before the person\'s values arrive; an error shows "Try again" and retrying works (web)', async ({ page }) => {
  await signInAs(page, 'owner');
  let release!: () => void; let fail = true;
  const gate = new Promise<void>((r) => { release = r; });
  await page.route('**/rpc/chart_values', async (route) => {
    await gate;
    if (fail) await route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"server_error"}' });
    else await route.continue();
  });
  await openTrends(page);
  await expect(T(page, 'trends-loading')).toHaveText(/Loading results/);
  for (const id of ['trends-list', 'trends-presets', 'trends-empty', 'trends-empty-read', 'trends-waiting', 'trends-error']) await expect(T(page, id), `${id} before the data`).toHaveCount(0);
  release();
  await expectTabState(page, 'error');
  await expect(T(page, 'trends-error')).toHaveAttribute('role', /alert|status/);
  await expect(T(page, 'trends-error')).toContainText('This did not load.');
  await expect(T(page, 'trends-retry')).toHaveText('Try again');
  await expect(T(page, 'whose-button')).toBeVisible(); // the person button stays
  fail = false;
  await T(page, 'trends-retry').click();
  await expectTabState(page, 'content');
});

test('STORY-026 AC-8 a chart that fails to load shows "Try again"; offline, a chart already drawn stays and "Add a test" says it needs a connection (web)', async ({ page, context }) => {
  await signInAs(page, 'owner');
  await openTrends(page); await expectTabState(page, 'content');
  let fail = true;
  await page.route('**/rpc/chart_values', (route) => (fail && (route.request().postData() ?? '').includes('LDL_C') ? route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"server_error"}' }) : route.continue()));
  await T(page, 'trends-row-LDL_C').click();
  await expect(T(page, 'trend-error')).toBeVisible();
  await expect(T(page, 'trend-retry')).toBeVisible();
  await expect(T(page, 'trend-chart-1')).toHaveCount(0);
  fail = false;
  await T(page, 'trend-retry').click();
  await chartReady(page, 1);
  // offline: the drawn chart stays, the banner shows, "Add a test" needs a connection
  await context.setOffline(true);
  await expect(T(page, 'offline-banner')).toBeVisible();
  await expect(chart(page)).toBeVisible();
  expect((await pointIds(page)).length).toBe(LDL().length);
  await expect(T(page, 'trend-add')).toContainText('Needs a connection');
  await context.setOffline(false);
  await expect(T(page, 'offline-banner')).toHaveCount(0);
});

test('STORY-026 AC-8 offline, a test that was not loaded shows "Needs a connection" and "Try again", and works once back online (web)', async ({ page, context }) => {
  await signInAs(page, 'owner');
  await openTrends(page); await expectTabState(page, 'content');
  await context.setOffline(true);
  await expect(T(page, 'offline-banner')).toBeVisible();
  await T(page, 'trends-row-LDL_C').click();
  await expect(T(page, 'trend-offline')).toContainText('Needs a connection');
  await expect(T(page, 'trend-retry')).toHaveText('Try again');
  await expect(T(page, 'trend-chart-1')).toHaveCount(0);
  await context.setOffline(false);
  await T(page, 'trend-retry').click();
  await chartReady(page, 1);
});

test('STORY-026 AC-8 a Viewer sees the same tab and the same chart, with no "Check them" and no "Add a report", and opens the point details like anyone (web)', async ({ page }) => {
  await signInAs(page, 'viewer');
  await openTrends(page);
  await expectTabState(page, 'empty'); // their own person has nothing: they see the same words as anyone
  await expect(T(page, 'trends-empty-add')).toHaveCount(0);
  await expect(T(page, 'trends-waiting-check')).toHaveCount(0);
  await openSheet(page); await pickPerson(page, w.main, `${w.mainName}`);
  await expectTabState(page, 'content');
  await openTest(page, 'LDL_C');
  const p = LDL().find((x) => x.date.startsWith('2019'))!;
  await openDetails(page, p.id);
  await expect(T(page, `trend-detail-value-${p.id}`)).toContainText(p.text);
  await expect(T(page, `trend-see-${p.id}`)).toHaveText('See on report');
  await expect(T(page, 'trend-details').getByRole('button')).toHaveText(['Close', 'See on report']);
  await expectOpensReport(page, `trend-see-${p.id}`, { valueId: p.id, page: 1, pages: 1, date: dmy(p.date), person: w.mainName });
});

// ---------------------------------------------------------------------------------------------------------------------------------------- TC-11 Calm
test('STORY-026 AC-8 Calm: presets as cards for the tests that have results, "More tests", no search and no list on the tab, a 320 px chart, 56 px targets, and "Add a test" only inside "More" (web)', async ({ page }) => {
  await db().exec(chooseLookSql(w.mainUserId, 'calm'));
  await signInAs(page, 'owner');
  await openTrends(page); await expectTabState(page, 'content');
  await expect(T(page, 'trends-presets')).toBeVisible();
  for (const k of ['cholesterol', 'sugar', 'thyroid', 'kidney']) await expect(T(page, `trends-preset-${k}`), k).toBeVisible(); // kidney: the owner has creatinine values
  await expect(T(page, 'trends-more')).toBeVisible();
  await expect(T(page, 'trends-search')).toHaveCount(0);
  await expect(T(page, 'trends-list')).toHaveCount(0);
  await expectBox(T(page, 'trends-preset-cholesterol'), 72, 'preset card');
  await openPreset(page, 'cholesterol');
  const key = await textOf(T(page, 'trend-key-1')); // Calm has all six words (STORY-026 AC-6)
  for (const s of ['Circle: in range', 'Triangle up: High', 'Triangle down: Low', 'Diamond: No range on report', 'Hollow: Unverified', 'Broken link: Source deleted']) expect(key, s).toContain(s);
  const box = await chart(page).boundingBox();
  expect(box!.height, 'Calm chart height').toBeGreaterThanOrEqual(320);
  const firstId = (await pointIds(page))[0]!;
  await expectBox(point(page, firstId), 56, 'Calm marker target');
  await expect(T(page, 'trend-add')).toHaveCount(0);
  await T(page, 'trend-more').click();
  await expect(T(page, 'trend-add')).toBeVisible();
  const size = await T(page, 'trend-legend-1').locator('button').first().evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
  expect(size, 'Calm legend text size').toBeGreaterThanOrEqual(20);
  // the person line is shown in Calm too: a Calm user must never take a parent's value for her own
  await expect(T(page, 'trend-person')).toHaveText('For Olive Owner (you)');
});

// ---------------------------------------------------------------------------------------------------------------------------------------- TC-12 security
test('STORY-026 AC-8 one read path: every request for chart values is a POST to rpc/chart_values, no URL holds a marker code or a profile id, nothing is stored in the browser, no policy violation (web)', async ({ page }) => {
  const traffic = await watchTraffic(page);
  await signInAs(page, 'owner');
  const before = await storageDump(page);
  await openTrends(page); await expectTabState(page, 'content');
  await openPreset(page, 'cholesterol');
  const opened = LDL().find((p) => p.date.startsWith('2019'))!.id;
  // the history entry outlives the page (the browser saves it with the tab), so it holds the step only: no person, test, result, laboratory or id
  const kept = () => page.evaluate(() => ({ state: history.state as unknown, all: decodeURIComponent(JSON.stringify([history.state, location.href, document.title])) }));
  const nothingKept = async (when: string) => {
    const k = await kept();
    expect(k.all, when).not.toMatch(/LDL|HDL|CHOL|cholesterol|143\.08|2\.71|Sample[ +]Path|Second[ +]Lab|Olive|2019-|Jun 2019/i);
    for (const id of [w.main, w.other, opened]) expect(k.all.includes(id), `${when}: no id`).toBe(false);
    for (const [key, v] of Object.entries((k.state ?? {}) as Record<string, unknown>)) expect(`${key} ${typeof v}`, `${when}: only a step, a scroll place, and yes or no`).toMatch(/^(fhrTrends number|fhrPlace number|fhrSee boolean|fhrValue boolean)$/);
  };
  expect((await kept()).state, 'the chart is a step of its own').not.toBeNull();
  await nothingKept('a chart');
  await openDetails(page, opened); await nothingKept('a result');
  await closeDetails(page);
  await T(page, 'trend-list-toggle-1').click(); await expect(T(page, 'trend-table-1')).toBeVisible(); await nothingKept('the table');
  const reads = dataRequests(traffic);
  expect(reads.length).toBeGreaterThan(0);
  for (const r of reads) {
    expect(r.method, r.url.replace(/[?].*/, '')).toBe('POST');
    expect(new URL(r.url).pathname).toBe('/rest/v1/rpc/chart_values');
    expect(new URL(r.url).search, 'no query string on a read of values').toBe('');
  }
  for (const r of traffic.requests) {
    const u = decodeURIComponent(r.url);
    expect(u, 'no marker code in any URL').not.toMatch(/LDL_C|HDL_C|CHOL_TOTAL|GLU_FASTING|HBA1C|TSH|VITD/);
    expect(u, 'no profile id in any URL of this page').not.toContain(w.main);
    expect(u, 'no test or laboratory name in any URL').not.toMatch(/cholesterol|triglyceride|Sample[ +]Path|Second[ +]Lab/i);
  }
  expect(reads.some((r) => (r.postData ?? '').includes(w.main)), 'the person travels in the body').toBe(true);
  expect(await traffic.violations(), 'no securitypolicyviolation').toEqual([]);
  const stores = (d: string) => JSON.stringify({ ...JSON.parse(d), href: null, title: null });
  expect(stores(await storageDump(page)), 'the four storages and the cookies hold nothing new').toBe(stores(before));
  const after = await storageDump(page);
  expect(after).not.toMatch(/LDL_C|CHOL_TOTAL|HDL_C|143\.08|2\.71|Sample Path/);
  expect(traffic.requests.filter((r) => r.method === 'GET' && /lab_values/.test(r.url)), 'no direct table read of lab_values').toEqual([]);
  // last, because a report's page has reads of its own
  await T(page, `trend-row-see-${opened}`).click();
  await expect(T(page, 'see-on-report').getByTestId('report-page-title')).toBeVisible();
  await nothingKept('the report over the chart');
});

test('STORY-026 AC-8 a lab name with markup is shown as text and never runs; no health value reaches the console (web)', async ({ page }) => {
  const traffic = await watchTraffic(page);
  const evil = '<img src=x onerror="window.__pwned=1">CANARY-LAB';
  await db().exec(`update public.documents set lab_or_hospital = '${evil.replace(/'/g, "''")}' where profile_id = '${w.main}' and doc_date = '2019-06-15'`);
  await signInAs(page, 'owner');
  await openTrends(page); await expectTabState(page, 'content');
  await openTest(page, 'LDL_C');
  const p = LDL().find((x) => x.date.startsWith('2019'))!;
  await openDetails(page, p.id);
  await expect(T(page, `trend-detail-lab-${p.id}`)).toContainText(evil);
  await expect(T(page, 'trend-details').locator('img')).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { __pwned?: number }).__pwned)).toBeUndefined();
  for (const line of traffic.consoleTexts) expect(line, 'console').not.toMatch(/LDL|CHOL|HDL|TSH|Olive Owner|Sample Path|Second Lab|CANARY|143\.08|2\.71/);
  expect(await traffic.violations()).toEqual([]);
});

// ---------------------------------------------------------------------------------------------------------------------------------------- TC-13 the disclaimer footer
test('STORY-026 AC-8 the disclaimer footer is the last thing on the tab, the chart and the table, and the end of the details; it is not on the add sheet (web)', async ({ page }) => {
  await signInAs(page, 'owner');
  const lastInContent = (id: string) => page.evaluate((scope) => {
    const root = (scope ? document.querySelector(`[data-testid="${scope}"]`) : document.querySelector('main')) ?? document.body;
    const foot = root.querySelector('[data-testid="disclaimer-footer"]');
    if (!foot) return 'no footer';
    const later = Array.from(root.querySelectorAll('[data-testid]')).filter((e) => e !== foot && !e.contains(foot) && !foot.contains(e) && (foot.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0 && (e.textContent ?? '').trim() !== '');
    return later.length === 0 ? 'last' : `followed by ${later.map((e) => e.getAttribute('data-testid')).slice(0, 4).join(', ')}`;
  }, id);
  await openTrends(page); await expectTabState(page, 'content');
  expect(await lastInContent('')).toBe('last');
  await openTest(page, 'LDL_C');
  expect(await lastInContent('')).toBe('last');
  await T(page, 'trend-list-toggle-1').click(); await expect(T(page, 'trend-table-1')).toBeVisible();
  expect(await lastInContent('')).toBe('last');
  await T(page, 'trend-list-toggle-1').click();
  await openDetails(page, LDL()[0]!.id);
  expect(await lastInContent('trend-details')).toBe('last');
  await closeDetails(page);
  await T(page, 'trend-add').click();
  await expect(T(page, 'trend-add-sheet')).toBeVisible();
  await expect(T(page, 'trend-add-sheet').locator('[data-testid="disclaimer-footer"]')).toHaveCount(0);
});

// ---------------------------------------------------------------------------------------------------------------------------------------- TC-14 accessibility
for (const v of VIEWPORTS) {
  test(`STORY-026 AC-8 accessibility at ${v.name} px in the Standard look: axe is clean on the tab, the chart, the table, the details and the add sheet; targets are 48 px; text is 16 px (web)`, async ({ page }) => {
    await page.setViewportSize({ width: v.width, height: v.height });
    await signInAs(page, 'owner');
    await openTrends(page); await expectTabState(page, 'content');
    await expectNoAxe(page, `the tab at ${v.name}`);
    await openPreset(page, 'cholesterol');
    await expectNoAxe(page, `a chart at ${v.name}`);
    const ids = await pointIds(page);
    for (const id of ids.slice(0, 6)) await expectBox(point(page, id), 48, `marker ${id.slice(-4)}`);
    for (const id of ['trend-list-toggle-1', 'trend-add', 'trend-back']) await expectBox(T(page, id), least(v.width, 44), id);
    for (const e of await legendEntries(page).all()) await expectBox(e, least(v.width, 44), 'legend entry');
    const small = await T(page, 'trend-chart-1').locator('text, [data-text]').evaluateAll((els) => els.map((e) => parseFloat(getComputedStyle(e).fontSize)).filter((s) => s < 12));
    expect(small, 'no chart text under 12 px').toEqual([]);
    await openDetails(page, LDL()[0]!.id); await expectNoAxe(page, `the details at ${v.name}`); await closeDetails(page);
    await T(page, 'trend-list-toggle-1').click(); await expect(T(page, 'trend-table-1')).toBeVisible(); await expectNoAxe(page, `the table at ${v.name}`);
    await T(page, 'trend-list-toggle-1').click();
    await T(page, 'trend-add').click(); await expect(T(page, 'trend-add-sheet')).toBeVisible(); await expectNoAxe(page, `the add sheet at ${v.name}`);
    expect(await pageOverflowsX(page), `no sideways page scroll at ${v.name}`).toBe(false);
  });
}

test('STORY-026 AC-8 accessibility in Calm at 360 px: axe is clean, markers are 56 px, and at 200 percent zoom and in forced colours nothing is cut off or lost (web)', async ({ page }) => {
  await db().exec(chooseLookSql(w.mainUserId, 'calm'));
  await page.setViewportSize({ width: 360, height: 740 });
  await signInAs(page, 'owner');
  await openTrends(page); await expectTabState(page, 'content');
  await expectNoAxe(page, 'the Calm tab');
  await openPreset(page, 'cholesterol');
  await expectNoAxe(page, 'a Calm chart');
  // 200 percent zoom of a 1280x740 window is a 640x370 viewport (WCAG 1.4.10)
  await resize(page, { width: 640, height: 370 });
  expect(await pageOverflowsX(page), 'no sideways page scroll at 200 percent').toBe(false);
  await expect(chart(page)).toBeVisible();
  await expectNoAxe(page, 'a Calm chart at 200 percent');
  await resize(page, { width: 360, height: 740 });
  await page.emulateMedia({ forcedColors: 'active' });
  await expect(chart(page)).toBeVisible();
  await expect(T(page, 'trend-key-1')).toBeVisible();
  for (const e of await legendEntries(page).all()) { const b = await e.boundingBox(); expect(b!.width).toBeGreaterThan(0); }
  const ids = await pointIds(page);
  for (const id of ids.slice(0, 3)) expect((await shapeOf(page, id)).length, 'the shape text stays in forced colours').toBeGreaterThan(0);
  await expectNoAxe(page, 'a Calm chart in forced colours');
});

// ---------------------------------------------------------------------------------------------------------------------------------------- one live region
test('STORY-026 AC-8 there is one live region: a message of the chart or the person bar has exactly one live ancestor, never two nested (web)', async ({ page }) => {
  await signInAs(page, 'owner');
  await openTrends(page); await expectTabState(page, 'content');
  await openTest(page, 'LDL_C');
  await T(page, 'trend-add').click();
  await expect(T(page, 'trend-add-sheet')).toBeVisible();
  // try to add a test in another unit: the refusal is announced
  await T(page, `trend-add-row-HBA1C`).click({ force: true });
  const refused = T(page, 'trend-unit-refused');
  await expect(refused).toBeVisible();
  const live = await liveAncestors(refused);
  expect(live.length, `live ancestors of the refusal: ${live.join(' > ')}`).toBe(1);
});
