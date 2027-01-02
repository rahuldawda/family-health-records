// STORY-026 and STORY-028 (qa-lead; contract docs/design/contracts/SIGNED-VALUES.md 247b2f73, sections 2 to 6): results printed with a sign on the Trends list, the chart page, its table and Home.
// The components are the ones the S5-B7 and S5-B8 tests draw; the core rules are in packages/core/test/STORY-026.signed-results and STORY-028.signed-results. Synthetic values only.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { buildSeries, type ChartRow, type Series } from '@fhr/core';
import { createI18n } from '@fhr/i18n';
import { byId, idsOf, pageText, text } from './helpers/html.ts';
import { content, val } from './helpers/summary-fixtures.ts';

vi.mock('react-native', async () => (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
vi.mock('react-native-svg', async () => (await import('./helpers/svg-stub-s5b7.tsx')).svgStub);
const { TrendChart } = await import('../src/trends/TrendChart.tsx');
const { TrendsTab } = await import('../src/trends/TrendsTab.tsx');
const { SummaryRegion } = await import('../src/summary/SummaryRegion.tsx');

const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>);
const noop = () => {};
/** visible text without the difference between kinds of space */
const flat = (s: string) => s.replace(/[\u200b\u2060]/g, '').replace(/\s+/g, ' ');
const at = (html: string, id: string) => flat(text(byId(html, id)));

const range = { flag: null, ref_low: null, ref_high: 100, ref_range_text: '< 100' };
const num = (id: string, v: string, date: string, o: Partial<ChartRow> = {}): ChartRow => ({ ...val('LDL_C', v, date, range), id, ...o });
const sig = (id: string, v: string, date: string, o: Partial<ChartRow> = {}): ChartRow => num(id, '0', date, { value_original: v, value_normalised: null, unit_normalised: null, ...o });
const hdl = { marker_code: 'HDL_C', ref_low: 40, ref_high: null, ref_range_text: '> 40' };
const NAMES = { LDL_C: 'LDL cholesterol', HDL_C: 'HDL cholesterol' } as Record<string, string>;
const chart = (series: Series[], o: Record<string, unknown> = {}) => render(<TrendChart {...({
  n: 1, personName: null, series, names: NAMES, valueTexts: Object.fromEntries(series.flatMap((s) => s.points.map((p) => [p.id, String(p.value)]))), unitWords: { 'mg/dL': 'milligrams per decilitre' },
  selected: series[0]?.markerCode ?? '', view: 'chart', scale: 'standard', width: 720, onSelect: noop, onOpen: noop, onToggleView: noop, ...o,
} as unknown as Parameters<typeof TrendChart>[0])} />);

const OLD_THEN_SIGNED = () => buildSeries([num('a', '190', '2020-01-10'), sig('b', '<50', '2026-01-10')]);

describe('STORY-026 signed results on the Trends list', () => {
  it('STORY-026 the row shows the newest result with its sign, its date and its status; the count of both is spoken only', () => {
    const html = render(<TrendsTab {...({ calm: false, series: OLD_THEN_SIGNED(), query: '', onQuery: noop, onOpenTest: noop, onOpenPreset: noop, onMore: noop, emptyKind: 'none' } as Parameters<typeof TrendsTab>[0])} />);
    expect(at(html, 'trends-row-latest-LDL_C')).toContain('<50');
    expect(at(html, 'trends-row-LDL_C')).toContain('mg/dL');
    expect(at(html, 'trends-row-last-LDL_C')).toContain('10 Jan 2026');
    expect(at(html, 'trends-row-status-LDL_C')).toContain('In range');
    expect(html).not.toContain('trends-row-count-LDL_C');
    expect(byId(html, 'trends-row-LDL_C')!.attrs['aria-label']).toContain('2 results');
  });
});

describe('STORY-026 signed results on the chart page', () => {
  it('STORY-026 the newest result is signed: the summary uses it, a line says it is not on the chart, before the chart, and no point is drawn for it', () => {
    const html = chart(OLD_THEN_SIGNED());
    expect(at(html, 'trend-summary-1')).toContain('latest <50 mg/dL, In range');
    expect(at(html, 'trend-newest-1-LDL_C')).toContain('Newest result: <50 mg/dL on 10 Jan 2026, In range. It is not on the chart.');
    expect(at(html, 'trend-newest-1-LDL_C')).toContain('under 50');
    const ids = idsOf(html);
    expect(ids.indexOf('trend-newest-1-LDL_C')).toBeGreaterThan(ids.indexOf('trend-summary-1'));
    expect(ids.indexOf('trend-newest-1-LDL_C')).toBeLessThan(ids.indexOf('trend-axis-unit-1'));
    expect(ids).toContain('trend-point-a');
    expect(ids).not.toContain('trend-point-b');
    expect(ids).not.toContain('trend-notdrawn-1');
  });
  it('STORY-026 two tests on one chart: the line starts with the test name', () => {
    const series = buildSeries([num('a', '190', '2020-01-10'), sig('b', '<50', '2026-01-10'), num('h', '55', '2026-01-10', hdl)]);
    expect(at(chart(series), 'trend-newest-1-LDL_C')).toContain('LDL cholesterol. Newest result: <50 mg/dL');
  });
  it('STORY-026 signed results that are not the newest are counted (Calm too); the button that shows them stands below and is not named again', () => {
    const rows = [sig('a', '<50', '2019-01-10'), num('c', '90', '2026-01-10')];
    expect(at(chart(buildSeries(rows)), 'trend-notdrawn-1')).toBe('1 result is not on the chart.');
    expect(at(chart(buildSeries([...rows, sig('b', '<60', '2020-01-10')]), { scale: 'calm' }), 'trend-notdrawn-1')).toBe('2 results are not on the chart.');
  });
  it('STORY-026 the newest and others: the second line counts the others only', () => {
    const html = chart(buildSeries([sig('a', '<50', '2019-01-10'), num('c', '90', '2020-01-10'), sig('b', '<60', '2026-01-10')]));
    expect(at(html, 'trend-notdrawn-1')).toBe('1 other result is not on the chart.');
    expect(idsOf(html)).toContain('trend-newest-1-LDL_C');
  });
  it('STORY-026 nothing can be drawn: the sentence and the table at once, no chart, axis, legend, key or toggle', () => {
    const html = chart(buildSeries([sig('a', '<50', '2019-01-10'), sig('b', '<60', '2026-01-10')]));
    expect(at(html, 'trend-nochart-1')).toContain("These results can't be drawn on a chart. Here they are as a list.");
    const ids = idsOf(html);
    expect(ids).toContain('trend-row-a');
    expect(ids).toContain('trend-row-b');
    for (const no of ['trend-chart-1', 'trend-axis-unit-1', 'trend-legend-1', 'trend-key-1', 'trend-list-toggle-1', 'trend-band-1', 'trend-notdrawn-1']) expect(ids, no).not.toContain(no);
  });
  it('STORY-026 "Show as list" holds drawn and signed results in date order; a signed row says "Not on the chart" and shows value, unit, status and range as printed', () => {
    const html = chart(buildSeries([num('c', '90', '2026-01-10'), sig('b', '<50', '2023-01-10'), num('a', '190', '2020-01-10')]), { view: 'table' });
    const rows = idsOf(html).filter((i) => /^trend-row-[abc]$/.test(i));
    expect([...rows].sort()).toEqual(['trend-row-a', 'trend-row-b', 'trend-row-c']);
    expect(['trend-row-a,trend-row-b,trend-row-c', 'trend-row-c,trend-row-b,trend-row-a']).toContain(rows.join());
    const row = at(html, 'trend-row-b');
    for (const want of ['10 Jan 2023', '<50', 'mg/dL', 'In range', 'under 100', 'Not on the chart']) expect(row, want).toContain(want);
    expect(idsOf(html)).toContain('trend-row-nochart-b');
    expect(idsOf(html)).not.toContain('trend-row-nochart-a');
    expect(idsOf(html)).not.toContain('trend-notdrawn-1');
  });
});

describe('STORY-028 signed results on Home', () => {
  const home = (rows: ChartRow[]) => render(<SummaryRegion {...({ view: content(rows), onOpenCard: noop, look: 'calm' } as Parameters<typeof SummaryRegion>[0])} />);
  it('STORY-028 a card with a signed result: value as printed, printed unit, range, date, no change line, and spoken in words', () => {
    const html = home([num('a', '90', '2020-01-10'), sig('b', '<50', '2026-01-10')]);
    expect(at(html, 'summary-value-LDL_C')).toContain('<50');
    expect(at(html, 'summary-unit-LDL_C')).toContain('mg/dL');
    expect(at(html, 'summary-range-LDL_C')).toContain('under 100 mg/dL');
    expect(at(html, 'summary-date-LDL_C')).toContain('10 Jan 2026');
    expect(idsOf(html)).not.toContain('summary-change-LDL_C');
    expect(idsOf(html)).not.toContain('summary-newer-LDL_C');
    expect(html).toContain('under 50 milligrams per decilitre');
  });
  it('STORY-028 an older High that stays says the newer result under its date', () => {
    const html = home([num('a', '190', '2026-01-10'), sig('b', '<150', '2026-06-14')]);
    expect(at(html, 'summary-value-LDL_C')).toContain('190');
    expect(at(html, 'summary-newer-LDL_C')).toContain("Newer result: <150 mg/dL on 14 Jun 2026, Can't tell if High or Low.");
    const ids = idsOf(html);
    expect(ids.indexOf('summary-newer-LDL_C')).toBeGreaterThan(ids.indexOf('summary-date-LDL_C'));
  });
  it('STORY-028 nothing High or Low but something unclear: it does not sound like an all-clear', () => {
    const html = home([sig('a', '<150', '2026-01-10')]);
    expect(at(html, 'summary-out-none')).toContain("No High or Low in the latest results, but the app can't tell for 1 of them. See Trends.");
    expect(at(html, 'summary-status-LDL_C')).toContain("Can't tell if High or Low");
    expect(flat(pageText(home([sig('a', '<50', '2026-01-10')])))).not.toContain("can't tell");
  });
});
