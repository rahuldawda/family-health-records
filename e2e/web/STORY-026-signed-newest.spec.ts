// STORY-026 and STORY-028 (react-developer; docs/design/contracts/SIGNED-VALUES.md): a newer result printed with a sign ("<50") than an old High, in the browser against the real stack:
// Home, the Trends tab, the test's page and its list; and a test with only signed results. Synthetic people and invented values only. Needs local Supabase and the stand-in.
import { inCalm, toPoints } from './support/new-look.ts';
import { expect, test, type Page } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { seedFamily, signInAs } from './support/family.ts';
import { T, expectNoAxe, expectTabState, openPreset, openTrends, pageOverflowsX, textOf } from './support/trends.ts';
import { trendDataSql, trendId, type SeedValue } from '../support/seed-trends-data.ts';
import { resize } from './support/viewport.ts';

const NS = 9;
const value = (key: string, marker: string, original: string, date: string, o: Partial<SeedValue>): SeedValue => ({
  key, doc: `D${date}`, marker, original, unitOriginal: 'mg/dL', norm: Number(original) || 0, unitNorm: 'mg/dL', refText: '< 100', low: null, high: 100, flag: null, date, status: 'confirmed', ...o,
});
const OLD = '2020-06-15';
const NEW = '2026-03-14';
/** LDL: 190 High in 2020, "<50" in 2026. HDL: only "<60", which "> 40" does not decide. */
const VALUES = [
  value('old', 'LDL_C', '190', OLD, { flag: 'H' }),
  value('new', 'LDL_C', '<50', NEW, {}),
  value('only', 'HDL_C', '<60', NEW, { refText: '> 40', low: 40, high: null }),
];
const idOf = (key: string) => trendId('v', NS * 1000 + VALUES.findIndex((v) => v.key === key) + 1);

let fam: Awaited<ReturnType<typeof seedFamily>>;
test.beforeEach(async () => {
  requireEnv();
  fam = await seedFamily(db(), []);
  const docs = [OLD, NEW].map((date) => ({ key: `D${date}`, date, lab: 'Sample Path Labs' }));
  await db().exec(trendDataSql({ docs, values: VALUES }, { profile: fam.owner.profileId, uploader: fam.owner.userId, ns: NS }));
  // as a signed value is stored: the printed text and unit, no normalised number
  await db().exec(`update public.lab_values set value_normalised = null, unit_normalised = null where id in ('${idOf('new')}', '${idOf('only')}');`);
});

const home = async (page: Page): Promise<void> => {
  await signInAs(page, 'owner');
  await expect(T(page, 'summary-latest')).toBeVisible();
};

test('STORY-028 Home shows the newer "<50" as printed, and no longer the older High (web)', async ({ page }) => {
  await inCalm(db(), fam.owner.userId); // the cards of Calm; what Standard draws is in STORY-133
  await home(page);
  await expect(T(page, 'summary-value-LDL_C')).toHaveText('<50');
  await expect(T(page, 'summary-status-LDL_C-word')).toHaveText('In range');
  await expect(T(page, 'summary-date-LDL_C')).toHaveText('14 Mar 2026');
  await expect(T(page, 'summary-change-LDL_C')).toHaveCount(0);
  await expect(T(page, 'summary-card-LDL_C')).toHaveAccessibleName(/under 50 milligrams per decilitre/);
  await expect(T(page, 'summary-out-none')).toHaveText("No High or Low in the latest results, but the app can't tell for 1 of them. See Trends.");
});

test('STORY-026 Trends, the test page and its list count "<50" as the newest and never draw it; 320 px does not scroll sideways (web)', async ({ page }) => {
  await home(page);
  await openTrends(page);
  await expectTabState(page, 'content');
  await expect(T(page, 'trends-row-latest-LDL_C')).toHaveText('<50');
  await expect(T(page, 'trends-row-LDL_C')).toHaveAccessibleName(/under 50 milligrams per decilitre, Report range under 100 mg\/dL, 2 results$/);
  await expect(T(page, 'trends-row-status-LDL_C')).toHaveText('In range');

  await T(page, 'trends-row-LDL_C').click();
  await expect(T(page, 'trend-title')).toBeVisible();
  await expect(T(page, 'trend-loading')).toHaveCount(0);
  await toPoints(page);
  await expect(T(page, 'trend-chart-1')).toBeVisible();
  await expect(T(page, 'trend-newest-1-LDL_C')).toContainText('Newest result: <50 mg/dL on 14 Mar 2026, In range. It is not on the chart.');
  await expect(T(page, 'trend-summary-1')).toContainText('latest <50 mg/dL, In range');
  await expect(T(page, `trend-point-${idOf('old')}`)).toBeVisible();
  await expect(T(page, `trend-point-${idOf('new')}`)).toHaveCount(0);

  await resize(page, { width: 320, height: 720 });
  await expect(T(page, 'trend-newest-1-LDL_C')).toBeVisible();
  expect(await pageOverflowsX(page)).toBe(false);
  await expectNoAxe(page, 'the chart with a newer signed result');

  await T(page, 'trend-list-toggle-1').click();
  await expect(T(page, `trend-row-${idOf('new')}`)).toHaveAccessibleName('14 Mar 2026, under 50 milligrams per decilitre, In range, report range under 100, not on the chart');
  await expect(T(page, `trend-row-nochart-${idOf('new')}`)).toHaveText('Not on the chart');
  await expect(T(page, `trend-row-nochart-${idOf('old')}`)).toHaveCount(0);
  expect(await textOf(T(page, `trend-row-${idOf('new')}`))).toContain('under 100');
  expect(await pageOverflowsX(page)).toBe(false);
  await expectNoAxe(page, 'the list with a signed result');
});

test('STORY-026 a test with only signed results says why there is no chart and shows the list at once (web)', async ({ page }) => {
  await home(page);
  await openTrends(page);
  await expectTabState(page, 'content');
  await expect(T(page, 'trends-row-status-HDL_C')).toHaveText('Not sure, see the report');
  await T(page, 'trends-row-HDL_C').click();
  await expect(T(page, 'trend-nochart-1')).toHaveText("These results can't be drawn on a chart. Here they are as a list.");
  await expect(T(page, `trend-result-${idOf('only')}`)).toBeVisible();
  for (const id of ['trend-chart-1', 'trend-axis-unit-1', 'trend-legend-1', 'trend-key-1', 'trend-list-toggle-1']) await expect(T(page, id), id).toHaveCount(0);
  await expectNoAxe(page, 'a test with only signed results');
});

test('STORY-027 in the wide list with two tests, a signed value stands on the line of its test name, "Not on the chart" under it (web)', async ({ page }) => {
  // one plotted HDL result, so that two tests share the chart and the list names each row's test
  const more = [{ ...value('h', 'HDL_C', '45', OLD, { refText: '> 40', low: 40, high: null }), doc: 'H' }];
  await db().exec(trendDataSql({ docs: [{ key: 'H', date: OLD, lab: 'Sample Path Labs' }], values: more }, { profile: fam.owner.profileId, uploader: fam.owner.userId, ns: NS + 1 }));
  await home(page);
  await openTrends(page);
  await expectTabState(page, 'content');
  await openPreset(page, 'cholesterol');
  await T(page, 'trend-list-toggle-1').click();
  for (const width of [768, 800, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    // The table turns into card rows, or back, from a ResizeObserver: a frame after the new width has laid out. So the three boxes are read
    // together, in one task two frames on, until two readings agree; boxes read one by one can come from both layouts.
    const boxes = () => T(page, `trend-row-${idOf('new')}`).evaluate((row) => new Promise<string>((done) => requestAnimationFrame(() => requestAnimationFrame(() => {
      const cell = row.querySelectorAll('td')[1]!;
      const box = (el: Element) => { const { x, y, width, height } = el.getBoundingClientRect(); return { x, y, width, height }; };
      done(JSON.stringify({ name: box(cell.querySelector(':scope > span.note')!), shown: box(cell.querySelector('.trend-signed [aria-hidden="true"]')!), note: box(row.querySelector('[data-testid^="trend-row-nochart-"]')!) }));
    }))));
    let settled = '';
    await expect.poll(async () => { const now = await boxes(); const same = now === settled; settled = now; return same; }, `${width}: the layout settles`).toBe(true);
    const { name, shown, note } = JSON.parse(settled) as Record<'name' | 'shown' | 'note', { x: number; y: number; width: number; height: number }>;
    // tops, not bottoms: in card rows the name's box is as tall as the value with the note under it
    expect(Math.abs(name.y - shown.y), `${width}: name and value on one line`).toBeLessThan(6);
    expect(note.y, `${width}: the note is under them`).toBeGreaterThanOrEqual(shown.y + shown.height - 2);
  }
});
