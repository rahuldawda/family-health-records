// STORY-084 AC1, AC3, AC5 (S5-B7, mobile unit): a value whose source was deleted, in the details and on the chart. Plan: docs/testing/s5/S5-B7.md (TC-7). Stories name this file: apps/mobile/test/STORY-084.source-deleted-trend.test.tsx.
// Components under test (proposed by the qa-lead; tell the qa-lead before renaming): apps/mobile/src/trends/TrendChart.tsx and PointDetails.tsx, props as on the web (apps/web/test/STORY-084.source-deleted-trend.test.tsx).
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { buildSeries, pointSentence, type ChartRow, type Series } from '@fhr/core';
import { createI18n } from '@fhr/i18n';
import { all, byId, idsOf, pageText, text } from './helpers/html.ts';

vi.mock('react-native', async () => (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
// react-native-svg draws no accessibility nodes: the stub keeps each shape as a plain element with its id, so the tests read ids, labels and text (ADR-011 rule 4: only Svg, Path, Rect, G, Text and Circle are used)
vi.mock('react-native-svg', async () => (await import('./helpers/svg-stub-s5b7.tsx')).svgStub);
const { TrendChart } = await import('../src/trends/TrendChart.tsx');
const { PointDetails } = await import('../src/trends/PointDetails.tsx');

const render = (el: React.ReactElement, locale = 'en-IN') => renderToString(<I18nextProvider i18n={createI18n({ locale }).instance}>{el}</I18nextProvider>);
const noop = () => {};

let n = 0;
const row = (o: Partial<ChartRow> = {}): ChartRow => ({
  id: `v-${String(++n).padStart(3, '0')}`, profile_id: 'p-1', document_id: 'd-1', page_no: 1, marker_code: 'LDL_C', value_normalised: 142, unit_normalised: 'mg/dL', value_original: '142', unit_original: 'mg/dL',
  ref_low: null, ref_high: 100, ref_range_text: '< 100', flag: 'H', taken_on: '2026-06-14', verification_status: 'confirmed', source_deleted: false, ...o,
});

/** the attribute that says "this legend entry is the chosen one": web aria-pressed, Android selected (contract section 2) */
const NAMES = { LDL_C: 'LDL cholesterol', HDL_C: 'HDL cholesterol', CHOL_TOTAL: 'Total cholesterol' } as Record<string, string>;
const UNIT_WORDS = { 'mg/dL': 'milligrams per decilitre', 'mmol/L': 'millimoles per litre' } as Record<string, string>;
const valueTexts = (series: Series[]): Record<string, string> => Object.fromEntries(series.flatMap((s) => s.points.map((p) => [p.id, Number.isInteger(p.value) ? String(p.value) : String(Math.round(p.value))])));
const props = (series: Series[], o: Record<string, unknown> = {}) => ({
  n: 1, personName: 'Ravi', series, names: NAMES, valueTexts: valueTexts(series), unitWords: UNIT_WORDS, selected: series[0]?.markerCode ?? '', view: 'chart', scale: 'standard', width: 720,
  onSelect: noop, onOpen: noop, onToggleView: noop, ...o,
});
const chartHtml = (series: Series[], o: Record<string, unknown> = {}) => render(<TrendChart {...props(series, o)} />);
const pointEls = (html: string) => all(html, (e) => /^trend-point-/.test(e.attrs['data-testid'] ?? ''));

const card = (rows: Partial<ChartRow>, extra: Record<string, unknown> = {}) => {
  const s = buildSeries([row(rows)])[0]!;
  const p = s.points[0]!;
  return { point: p, markerName: 'LDL cholesterol', valueText: Number.isInteger(p.value) ? String(p.value) : String(Math.round(p.value)), unit: p.unit, lab: 'Sample Path Labs', docDate: '14 Jun 2026', reported: null as null | { text: string; unit: string; printedRange: string | null }, rangeText: p.band?.high != null && p.band.low == null ? `Report range under ${p.band.high} mg/dL` : null, ...extra };
};
const details = (cards: ReturnType<typeof card>[], o: Record<string, unknown> = {}) => render(<PointDetails cards={cards} online onClose={noop} onSee={noop} {...o} />);

describe('STORY-084 AC1 the details of a value whose source was deleted', () => {
  const del = card({ id: 'x-del', source_deleted: true, document_id: null });
  const live = card({ id: 'x-live' });
  const html = details([del]);
  it('STORY-084 AC1 the chip says "Source deleted"', () => {
    expect(text(byId(html, 'trend-detail-deleted-x-del'))).toContain('Source deleted');
    expect(byId(html, 'trend-detail-unverified-x-del')).toBeNull();
  });
  it('STORY-084 AC2 the note explains it, and there is no "See on report" and no "Open page" (no broken link)', () => {
    expect(text(byId(html, 'trend-deleted-note-x-del'))).toBe('Source deleted. The report is gone; this value stays.');
    expect(byId(html, 'trend-see-x-del')).toBeNull();
    expect(pageText(html)).not.toMatch(/open page|see on report/i);
    expect(all(html, (e) => e.tag === 'a')).toEqual([]);
  });
  it('STORY-084 AC1 the value itself is still shown: date, value, status', () => {
    expect(text(byId(html, 'trend-detail-value-x-del'))).toContain('142');
    expect(text(byId(html, 'trend-detail-date-x-del'))).toBe('14 Jun 2026');
    expect(text(byId(html, 'trend-detail-status-x-del-word'))).toBe('High');
  });
  it('STORY-084 AC1 a value with a live source has "See on report" and neither the chip nor the note', () => {
    const h = details([live]);
    expect(text(byId(h, 'trend-see-x-live'))).toBe('See on report');
    expect(byId(h, 'trend-detail-deleted-x-live')).toBeNull(); expect(byId(h, 'trend-deleted-note-x-live')).toBeNull();
  });
  it('STORY-084 AC1 a stack of a deleted and a live value: each card has its own, the deleted one no link', () => {
    const h = details([del, live]);
    expect(byId(h, 'trend-see-x-del')).toBeNull(); expect(byId(h, 'trend-see-x-live')).not.toBeNull();
    expect(idsOf(h).filter((i) => /^trend-detail-x-/.test(i)).sort()).toEqual(['trend-detail-x-del', 'trend-detail-x-live']);
  });
  it('STORY-084 AC3 the card\'s accessible name (and the point sentence it comes from) contains "source deleted"', () => {
    expect(pointSentence(del.point, { valueText: '142', unitWords: 'milligrams per decilitre' })).toMatch(/source deleted/);
    const c = byId(html, 'trend-detail-x-del')!;
    expect(`${c.attrs['aria-label'] ?? ''} ${text(c)}`.toLowerCase()).toContain('source deleted');
  });
});

describe('STORY-084 AC5 a value that is both unverified and source deleted', () => {
  const both = card({ id: 'x-both', source_deleted: true, document_id: null, verification_status: 'auto_accepted' });
  const html = details([both]);
  it('STORY-084 AC5 both chips show, and the label says "Source deleted"', () => {
    expect(text(byId(html, 'trend-detail-deleted-x-both'))).toContain('Source deleted');
    expect(text(byId(html, 'trend-detail-unverified-x-both'))).toContain('Unverified');
    expect(byId(html, 'trend-see-x-both')).toBeNull();
  });
  it('STORY-084 AC5 on the chart it is drawn as unverified (hollow) with the badge', () => {
    const chartHtmlBoth = render(<TrendChart {...props(buildSeries([row({ id: 'x-both', source_deleted: true, document_id: null, verification_status: 'auto_accepted' })]))} />);
    const words = text(byId(chartHtmlBoth, 'trend-shape-x-both')).toLowerCase();
    expect(words).toContain('hollow'); expect(words).toContain('badge'); expect(words).not.toContain('solid');
    expect(byId(chartHtmlBoth, 'trend-point-x-both')!.attrs['aria-label']).toMatch(/, unverified, source deleted$/);
  });
});

describe('STORY-084 AC1 five confirmed values, one with a deleted source: all five are plotted', () => {
  const rows5 = [1, 2, 3, 4, 5].map((i) => row({ id: `f-${i}`, taken_on: `202${i}-04-01`, value_normalised: 100 + i, value_original: String(100 + i), source_deleted: i === 3, document_id: i === 3 ? null : 'd-1' }));
  it('STORY-084 AC1 five markers, the third with the badge and the words "source deleted" in its name', () => {
    const html = chartHtml(buildSeries(rows5));
    expect(pointEls(html)).toHaveLength(5);
    expect(text(byId(html, 'trend-shape-f-3'))).toContain('badge');
    for (const i of [1, 2, 4, 5]) expect(text(byId(html, `trend-shape-f-${i}`))).not.toContain('badge');
    expect(byId(html, 'trend-point-f-3')!.attrs['aria-label']).toMatch(/source deleted$/);
    expect(byId(html, 'trend-point-f-1')!.attrs['aria-label']).not.toMatch(/source deleted/);
  });
  it('STORY-084 AC1 a trend whose only values are source deleted still renders: every point is there with its badge', () => {
    const all3 = [1, 2, 3].map((i) => row({ id: `g-${i}`, taken_on: `202${i}-04-01`, source_deleted: true, document_id: null }));
    const html = chartHtml(buildSeries(all3));
    expect(pointEls(html)).toHaveLength(3);
    expect(byId(html, 'trend-chart-1')).not.toBeNull();
    expect(byId(html, 'trend-empty')).toBeNull();
    for (const i of [1, 2, 3]) expect(text(byId(html, `trend-shape-g-${i}`))).toContain('badge');
  });
});
