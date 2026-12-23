// STORY-026 AC-6, AC-8 and STORY-027 AC-2, AC-5 (S5-B7, web unit): one trend chart as markup. Plan: docs/testing/s5/S5-B7.md (TC-2, TC-3, TC-6, TC-7). Ids and words: docs/design/contracts/S5-B7.md section 2.
// The chart is drawn by our own SVG (ADR-011): every marker, legend entry, label and table row is our own element with these ids. Rendered with react-dom/server; no browser, no data.
// Component under test (proposed by the qa-lead; tell the qa-lead before renaming), exported from apps/web/src/trends/TrendChart.tsx:
//   <TrendChart n personName series names valueTexts unitWords selected view scale width onSelect onOpen onToggleView />
//     n: chart number (ids end in it); personName: string | null (null when one person can be chosen); series: core Series[] (buildSeries output, one person's rows); names: marker code -> test name;
//     valueTexts: point id -> display text of the value; unitWords: unit -> words ("mg/dL" -> "milligrams per decilitre"); selected: marker code of the series that owns the band;
//     view: 'chart' | 'table'; scale: 'standard' | 'calm'; width: px; onSelect(code), onOpen(pointIds: string[]) (one id, or all ids of a stack), onToggleView().
//   Renders (when view is 'chart'): trend-summary-n, trend-axis-unit-n, trend-chart-n (role group, aria-labelledby the summary's id; roving tabindex: one point has tabindex 0), trend-point-<id> buttons with the
//   core's sentence (pointSentence, or pointLabel when more than one series) as aria-label, trend-shape-<id> hidden text, trend-stack-n-<date>, trend-norange-<id>, trend-legend-n and trend-legend-n-<code>
//   (aria-pressed), trend-key-n, trend-band-n, trend-band-changed-n, trend-list-toggle-n; when view is 'table': trend-table-n with a header row and trend-row-<id> and trend-row-see-<id>.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { buildSeries, pointLabel, pointSentence, summaryLine, type ChartRow, type Series } from '@fhr/core';
import { createI18n } from '@fhr/i18n';
import { TrendChart } from '../src/trends/TrendChart.tsx';
import { all, byId, idsOf, pageText, text, type El } from './helpers/html.ts';

const render = (el: React.ReactElement, locale = 'en-IN') => renderToString(<I18nextProvider i18n={createI18n({ locale }).instance}>{el}</I18nextProvider>);
const noop = () => {};

let n = 0;
const row = (o: Partial<ChartRow> = {}): ChartRow => ({
  id: `v-${String(++n).padStart(3, '0')}`, profile_id: 'p-1', document_id: 'd-1', page_no: 1, marker_code: 'LDL_C', value_normalised: 142, unit_normalised: 'mg/dL', value_original: '142', unit_original: 'mg/dL',
  ref_low: null, ref_high: 100, ref_range_text: '< 100', flag: 'H', taken_on: '2026-06-14', verification_status: 'confirmed', source_deleted: false, ...o,
});

const WEB = true;
/** the attribute that says "this legend entry is the chosen one": web aria-pressed, Android selected (contract section 2) */
const CHOSEN = WEB ? 'aria-pressed' : 'aria-selected';
const NAMES = { LDL_C: 'LDL cholesterol', HDL_C: 'HDL cholesterol', CHOL_TOTAL: 'Total cholesterol' } as Record<string, string>;
const UNIT_WORDS = { 'mg/dL': 'milligrams per decilitre', 'mmol/L': 'millimoles per litre' } as Record<string, string>;
const valueTexts = (series: Series[]): Record<string, string> => Object.fromEntries(series.flatMap((s) => s.points.map((p) => [p.id, Number.isInteger(p.value) ? String(p.value) : String(Math.round(p.value))])));
const props = (series: Series[], o: Record<string, unknown> = {}) => ({
  n: 1, personName: 'Ravi', series, names: NAMES, valueTexts: valueTexts(series), unitWords: UNIT_WORDS, selected: series[0]?.markerCode ?? '', view: 'chart', scale: 'standard', width: 720,
  onSelect: noop, onOpen: noop, onToggleView: noop, ...o,
});
const chartHtml = (series: Series[], o: Record<string, unknown> = {}) => render(<TrendChart {...props(series, o)} />);
const pointEls = (html: string) => all(html, (e) => /^trend-point-/.test(e.attrs['data-testid'] ?? ''));
const idOf = (e: El) => e.attrs['data-testid']!.replace('trend-point-', '');

// ------------------------------------------------------------------------------------------------------------------------------------------ the data
/** LDL_C: confirmed high, confirmed in range, unverified, no range, source deleted; HDL_C low; one pair on one day */
const ldlRows = [
  row({ id: 'a-high', taken_on: '2020-03-01', value_normalised: 150, value_original: '150' }),
  row({ id: 'a-in', taken_on: '2021-03-01', value_normalised: 90, value_original: '90', flag: null }),
  row({ id: 'a-unv', taken_on: '2022-03-01', value_normalised: 95, value_original: '95', flag: null, verification_status: 'auto_accepted' }),
  row({ id: 'a-none', taken_on: '2023-03-01', value_normalised: 99, value_original: '99', flag: null, ref_high: null, ref_range_text: null }),
  row({ id: 'a-del', taken_on: '2024-03-01', value_normalised: 130, value_original: '130', source_deleted: true, document_id: null }),
  row({ id: 'a-d1', taken_on: '2025-03-14', value_normalised: 136, value_original: '136' }), row({ id: 'a-d2', taken_on: '2025-03-14', value_normalised: 141, value_original: '141', document_id: 'd-2' }),
];
const hdlRows = [row({ id: 'h-1', marker_code: 'HDL_C', taken_on: '2022-05-05', value_normalised: 35, value_original: '35', ref_low: 40, ref_high: null, ref_range_text: '> 40', flag: 'L' })];
const one = buildSeries(ldlRows);
const two = buildSeries([...ldlRows, ...hdlRows]);
const pointOf = (series: Series[], id: string) => series.flatMap((s) => s.points).find((p) => p.id === id)!;

describe('STORY-026 AC-8 the markers are buttons named by their sentence', () => {
  it('STORY-026 AC-8 one series: every marker is a button whose name is the contract sentence; the number of markers is the number of values', () => {
    const html = chartHtml(one);
    expect(pointEls(html)).toHaveLength(ldlRows.length);
    for (const e of pointEls(html)) {
      const p = pointOf(one, idOf(e));
      expect(e.tag === 'button' || e.attrs.role === 'button', `${idOf(e)} is a button`).toBe(true);
      expect(e.attrs['aria-label']).toBe(pointSentence(p, { valueText: valueTexts(one)[p.id]!, unitWords: 'milligrams per decilitre' }));
    }
  });
  it('STORY-026 AC-8 several series: the name starts with the test name, so three series can be told apart by ear', () => {
    const html = chartHtml(two);
    expect(pointEls(html)).toHaveLength(ldlRows.length + hdlRows.length);
    const hdl = pointEls(html).find((e) => idOf(e) === 'h-1')!;
    expect(hdl.attrs['aria-label']).toBe(pointLabel(pointOf(two, 'h-1'), { markerName: 'HDL cholesterol', valueText: '35', unitWords: 'milligrams per decilitre' }));
    expect(hdl.attrs['aria-label']).toMatch(/^HDL cholesterol, 5 May 2022, 35 milligrams per decilitre, Low, report range over 40$/);
  });
  it('STORY-026 AC-8 the words are exactly what the core gives: no unit abbreviation, no shape or colour name in a name', () => {
    for (const e of pointEls(chartHtml(two))) expect(e.attrs['aria-label']).not.toMatch(/mg\/dL|\bcircle\b|\btriangle\b|\bdiamond\b|\bred\b|\bgreen\b|\bhollow\b/i);
  });
});

describe('STORY-026 AC-6 the shape of each point is its status, solid or hollow, badge for a deleted source (hidden text)', () => {
  const shapes = (html: string) => Object.fromEntries(pointEls(html).map((e) => [idOf(e), text(byId(html, `trend-shape-${idOf(e)}`)).toLowerCase().split(/[\s,]+/).filter(Boolean).sort()]));
  const s = shapes(chartHtml(one));
  it('STORY-026 AC-6 high is a triangle up, in range a circle, no range a diamond, low a triangle down', () => {
    expect(s['a-high']).toContain('triangle-up'); expect(s['a-in']).toContain('circle'); expect(s['a-none']).toContain('diamond');
    expect(shapes(chartHtml(two))['h-1']).toContain('triangle-down');
  });
  it('STORY-026 AC-6 each shape text is one of circle, triangle-up, triangle-down, diamond, plus hollow or solid, plus badge when the source is deleted, and nothing else', () => {
    for (const [id, words] of Object.entries(s)) {
      expect(words.filter((w) => /^(circle|triangle-up|triangle-down|diamond)$/.test(w)), id).toHaveLength(1);
      expect(words.filter((w) => /^(hollow|solid)$/.test(w)), id).toHaveLength(1);
      expect(words.filter((w) => !/^(circle|triangle-up|triangle-down|diamond|hollow|solid|badge)$/.test(w)), `${id}: stray words`).toEqual([]);
    }
  });
  it('STORY-026 AC-6 an unverified point is hollow; a confirmed one is solid', () => {
    expect(s['a-unv']).toContain('hollow'); expect(s['a-in']).toContain('solid'); expect(s['a-high']).toContain('solid');
  });
  it('STORY-084 AC1 only the deleted-source point has the badge', () => {
    expect(s['a-del']).toContain('badge');
    for (const id of Object.keys(s).filter((k) => k !== 'a-del')) expect(s[id], id).not.toContain('badge');
  });
  it('STORY-026 AC-6 the shape text is hidden from a screen reader (the sentence already says it)', () => {
    const html = chartHtml(one);
    const e = byId(html, 'trend-shape-a-high')!;
    expect(WEB ? e.attrs['aria-hidden'] : (e.attrs['aria-hidden'] ?? e.attrs['importantforaccessibility'] ?? 'true')).toBeTruthy();
  });
});

describe('STORY-026 AC-6 the key row and the legend explain every shape in words', () => {
  const html = chartHtml(two);
  it('STORY-026 AC-6 the key row has the six fixed words, in order', () => {
    const t = text(byId(html, 'trend-key-1'));
    const want = ['Circle: in range', 'Triangle up: High', 'Triangle down: Low', 'Diamond: No range on report', 'Hollow: Unverified', 'Broken link: Source deleted'];
    let at = -1;
    for (const w of want) { const i = t.indexOf(w); expect(i, w).toBeGreaterThan(at); at = i; }
  });
  it('STORY-026 AC-6 each series has one legend entry, named, and exactly one is the chosen one', () => {
    const entries = all(html, (e) => /^trend-legend-1-/.test(e.attrs['data-testid'] ?? ''));
    expect(entries.map((e) => e.attrs['data-testid'])).toEqual(['trend-legend-1-LDL_C', 'trend-legend-1-HDL_C']);
    expect(text(entries[0]!)).toContain('LDL cholesterol'); expect(text(entries[1]!)).toContain('HDL cholesterol');
    expect(entries.map((e) => e.attrs[CHOSEN])).toEqual(['true', 'false']);
    expect(entries.every((e) => e.tag === 'button' || e.attrs.role === 'button')).toBe(true);
  });
  it('STORY-027 AC-2 the chosen entry follows the `selected` prop: pressing another moves the band', () => {
    const second = chartHtml(two, { selected: 'HDL_C' });
    const entries = all(second, (e) => /^trend-legend-1-/.test(e.attrs['data-testid'] ?? ''));
    expect(entries.map((e) => e.attrs[CHOSEN])).toEqual(['false', 'true']);
    expect(text(byId(second, 'trend-band-1'))).toBe('HDL cholesterol: report range over 40 mg/dL');
  });
  it('STORY-027 AC-5 the legend swatch of each series draws its line pattern: no two entries share a pattern', () => {
    const patterns = all(html, (e) => /^trend-legend-1-/.test(e.attrs['data-testid'] ?? '')).map((e) => JSON.stringify(all(e, (x) => 'stroke-dasharray' in x.attrs || 'strokedasharray' in x.attrs).map((x) => x.attrs['stroke-dasharray'] ?? x.attrs.strokedasharray)));
    expect(new Set(patterns).size).toBe(patterns.length);
  });
});

describe('STORY-026 AC-8 the chart is one described group, in text', () => {
  const html = chartHtml(one);
  it('STORY-026 AC-8 the summary line is the one the core builds, with the person\'s name first', () => {
    expect(text(byId(html, 'trend-summary-1'))).toBe(summaryLine({ personName: 'Ravi', markerName: 'LDL cholesterol', count: 7, latest: '141', unit: 'mg/dL', statusWord: 'High' }));
  });
  it('STORY-026 AC-8 with one person to choose from the summary has no name', () => {
    expect(text(byId(chartHtml(one, { personName: null }), 'trend-summary-1'))).toBe('LDL cholesterol: 7 results, latest 141 mg/dL, High');
  });
  it('STORY-026 AC-8 the chart is one group labelled by the summary; there is no canvas', () => {
    const c = byId(html, 'trend-chart-1')!;
    const summary = text(byId(html, 'trend-summary-1'));
    if (WEB) {
      expect(c.attrs.role).toBe('group');
      const target = all(html, (e) => e.attrs.id === c.attrs['aria-labelledby'])[0];
      expect(target, 'aria-labelledby points at an element').toBeDefined();
      expect(text(target!)).toBe(summary);
      expect(all(html, (e) => e.tag === 'canvas')).toEqual([]);
    } else {
      expect(c.attrs['aria-label']).toBe(summary);
    }
  });
  it('STORY-094 AC4 the axis names the display unit once', () => {
    expect(text(byId(html, 'trend-axis-unit-1'))).toBe('mg/dL');
  });
  it('STORY-026 AC-4 the two same-day values share one stack button for the day, and no other day has one', () => {
    expect(idsOf(html).filter((i) => /^trend-stack-/.test(i))).toEqual(['trend-stack-1-2025-03-14']);
    expect(pointEls(html).filter((e) => /^a-d[12]$/.test(idOf(e)))).toHaveLength(2);
  });
  it('STORY-026 AC-1 the point with no range is told in words beside it; the others have no such note', () => {
    expect(text(byId(html, 'trend-norange-a-none'))).toBe('No range on report');
    expect(idsOf(html).filter((i) => /^trend-norange-/.test(i))).toEqual(['trend-norange-a-none']);
  });
  it('STORY-026 AC-1 the band label names the series and the range; where the band changes, the date is said', () => {
    expect(text(byId(html, 'trend-band-1'))).toBe('LDL cholesterol: report range under 100 mg/dL');
    const changed = buildSeries([row({ taken_on: '2020-06-15' }), row({ taken_on: '2021-06-15', ref_high: 130, value_normalised: 120, value_original: '120' }), row({ taken_on: '2022-06-15', ref_high: 130 })]);
    expect(text(byId(chartHtml(changed), 'trend-band-changed-1'))).toBe('Range on report changed on 15 Jun 2021');
  });
  it('STORY-026 AC-1 no interpretation words anywhere on the chart', () => {
    expect(pageText(chartHtml(two))).not.toMatch(/improv|worse|better|normal for|danger|risk/i);
  });
});

describe('STORY-026 AC-8 "Show as list": the same points as a table', () => {
  const html = chartHtml(one, { view: 'table' });
  it('STORY-026 AC-8 the table replaces the chart and says what it is', () => {
    expect(byId(html, 'trend-table-1')).not.toBeNull();
    expect(byId(html, 'trend-chart-1')).toBeNull();
    expect(byId(html, 'trend-list-toggle-1')).not.toBeNull();
  });
  it('STORY-026 AC-8 the toggle is pressed in the table view and not pressed in the chart view, with one of the two words', () => {
    const t = byId(html, 'trend-list-toggle-1')!;
    expect(WEB ? t.attrs['aria-pressed'] : t.attrs['aria-selected'] ?? t.attrs['aria-checked'] ?? 'true').toBe('true');
    expect(text(t)).toMatch(/^Show as (a )?(list|table)$/);
    const c = byId(chartHtml(one), 'trend-list-toggle-1')!;
    expect(WEB ? c.attrs['aria-pressed'] : c.attrs['aria-selected'] ?? c.attrs['aria-checked'] ?? 'false').toBe('false');
  });
  it('STORY-026 AC-8 the columns are Date, Value, Unit, Status, Report range, Source', () => {
    const t = text(byId(html, 'trend-table-1'));
    let at = -1;
    for (const h of ['Date', 'Value', 'Unit', 'Status', 'Report range', 'Source']) { const i = t.indexOf(h, at + 1); expect(i, h).toBeGreaterThan(at); at = i; }
  });
  it('STORY-026 AC-8 one row per point, in date order, each with its date and status words; an unverified and a deleted-source row carry the words', () => {
    const rows = all(html, (e) => /^trend-row-(?!see-)/.test(e.attrs['data-testid'] ?? ''));
    expect(rows.map((r) => r.attrs['data-testid']!.replace('trend-row-', ''))).toEqual(['a-high', 'a-in', 'a-unv', 'a-none', 'a-del', 'a-d1', 'a-d2']);
    const t = (id: string) => text(rows.find((r) => r.attrs['data-testid'] === `trend-row-${id}`)!);
    expect(t('a-high')).toContain('1 Mar 2020'); expect(t('a-high')).toContain('High'); expect(t('a-high')).toContain('150');
    expect(t('a-unv').toLowerCase()).toContain('unverified');
    expect(t('a-del')).toContain('Source deleted');
    expect(t('a-in')).not.toMatch(/unverified|source deleted/i);
  });
  it('STORY-084 AC1 a deleted source has no "See on report" in the list; the others do when the report can be opened (`onSee`)', () => {
    const open = chartHtml(one, { view: 'table', onSee: noop });
    expect(byId(open, 'trend-row-see-a-del')).toBeNull();
    for (const id of ['a-high', 'a-in', 'a-unv', 'a-none', 'a-d1', 'a-d2']) expect(byId(open, `trend-row-see-${id}`), id).not.toBeNull();
  });
  it('STORY-084 v1 (OD-026) without `onSee` no row has "See on report": no button leads nowhere', () => {
    for (const id of ['a-high', 'a-in', 'a-unv', 'a-none', 'a-del', 'a-d1', 'a-d2']) expect(byId(html, `trend-row-see-${id}`), id).toBeNull();
    expect(pageText(html)).not.toMatch(/see on report/i);
  });
});

describe('STORY-026 the words are text, never markup', () => {
  it('STORY-026 a test name or person name with markup in it is shown as the same characters and creates no element', () => {
    const evil = '<img src=x onerror=alert(1)>';
    const html = chartHtml(one, { names: { LDL_C: evil }, personName: evil });
    expect(all(html, (e) => e.tag === 'img' || e.tag === 'script')).toEqual([]);
    expect(html).not.toMatch(/<img|<script/i);
    expect(pageText(html)).toContain(evil);
    expect(Object.values(Object.fromEntries(pointEls(html).map((e) => [idOf(e), e.attrs['aria-label']])))[0]).toBeTruthy();
  });
});

describe('STORY-026 AC-6 nothing a screen could leak', () => {
  it('STORY-026 the page text holds no profile id and no row id', () => {
    const t = pageText(chartHtml(two));
    expect(t).not.toMatch(/p-1\b|v-0\d\d/);
  });
});
