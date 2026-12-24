// STORY-026 (qa-lead; contract docs/design/contracts/SIGNED-VALUES.md 247b2f73): a result printed with a sign ("<50", ">= 100") is listed, counted and can be the newest, and is never plotted.
// Names these tests fix (tell the qa-lead before renaming): `Series.signed` (results beside `points`; each with id, date, text, unit as printed, status, verified, sourceDeleted), the status 'unclear',
// `addOptions(...).reason` 'not_drawn', and `spokenSigned(text)` from point-text.ts. Synthetic values only.
import { describe, expect, it } from 'vitest';
import status from '../../i18n/locales/en/status.json' with { type: 'json' };
import trends from '../../i18n/locales/en/trends.json' with { type: 'json' };
import summary from '../../i18n/locales/en/summary.json' with { type: 'json' };
import { buildSeries, STATUS_MARKS, type ChartRow } from '../src/insights/series.ts';
import { statusOf } from '../src/insights/status.ts';
import { printedStatus } from '../src/insights/printed-status.ts';
import * as pointText from '../src/insights/point-text.ts';
import { addOptions, chartOfTest, chartsOfPreset, presetsWithResults, testEntry, testGroups } from '../src/insights/trend-model.ts';
import { val } from './helpers/summary-rows.ts';

const range = { flag: null, ref_low: null, ref_high: 100, ref_range_text: '< 100' };
const num = (id: string, text: string, date: string, o: Partial<ChartRow> = {}): ChartRow => ({ ...val('LDL_C', text, date, range), id, ...o });
/** As stored today for a signed value: the printed text and unit, no normalised number. */
const sig = (id: string, text: string, date: string, o: Partial<ChartRow> = {}): ChartRow => num(id, '0', date, { value_original: text, value_normalised: null, unit_normalised: null, ...o });
const signedOf = (rows: ChartRow[], code = 'LDL_C') => (buildSeries(rows).find((s) => s.markerCode === code) as unknown as { signed: Array<Record<string, unknown>> } | undefined)?.signed ?? [];
const points = (rows: ChartRow[], code = 'LDL_C') => buildSeries(rows).find((s) => s.markerCode === code)?.points.map((p) => p.id) ?? [];
const compact = (s: unknown) => String(s).replace(/\s/g, '');
const entry = (rows: ChartRow[]) => { const s = buildSeries(rows)[0]; return s ? (testEntry(s) as unknown as { count: number; lastDate: string; status: string; latest: { id: string } } | null) : null; };

describe('STORY-026 a signed result is kept beside the points and never plotted', () => {
  it('STORY-026 "<50" beside 130: one point, one signed result with its sign, printed unit, date and status', () => {
    const rows = [num('a', '130', '2020-01-10'), sig('b', '<50', '2026-01-10')];
    expect(points(rows)).toEqual(['a']);
    expect(signedOf(rows)).toHaveLength(1);
    expect(signedOf(rows)[0]).toMatchObject({ id: 'b', date: '2026-01-10', unit: 'mg/dL', status: 'in_range', verified: true, sourceDeleted: false });
    expect(compact(signedOf(rows)[0]!.text)).toBe('<50');
  });
  it.each(['<50', '< 50', '>50', '<=50', '>=50', '≤50', '≥50'])('STORY-026 "%s" is a signed result', (text) => {
    expect(compact(signedOf([sig('a', text, '2026-01-10')])[0]?.text)).toBe(compact(text));
  });
  it('STORY-026 a stored number on a signed row is never plotted', () => {
    const rows = [sig('a', '>100', '2026-01-10', { value_normalised: 100, unit_normalised: 'mg/dL' })];
    expect(points(rows)).toEqual([]);
    expect(signedOf(rows)).toHaveLength(1);
  });
  it('STORY-026 as printed: a signed mmol/L result keeps its number and unit, never converted', () => {
    const r = signedOf([num('a', '130', '2020-01-10'), sig('b', '<2.0', '2026-01-10', { unit_original: 'mmol/L', ref_high: 2.6, ref_range_text: '< 2.6' })]).at(0)!;
    expect([compact(r.text), r.unit, r.status]).toEqual(['<2.0', 'mmol/L', 'in_range']);
  });
  it.each([
    ['pending', { verification_status: 'pending' as const }], ['rejected', { verification_status: 'rejected' as const }], ['undated', { taken_on: null }], ['of no known test', { marker_code: null }],
  ])('STORY-026 a signed value that is %s is not listed', (_n, o) => {
    expect(signedOf([num('a', '130', '2020-01-10'), sig('b', '<50', '2026-01-10', o)])).toEqual([]);
    expect(signedOf([num('a', '130', '2020-01-10'), sig('c', '<50', '2026-01-10')]), 'the same row, checked and dated, is listed').toHaveLength(1);
  });
  it.each(['Nil', 'Trace', 'Positive'])('STORY-026 a result in words ("%s") stays as today: neither plotted nor listed', (text) => {
    const rows = [num('a', '130', '2020-01-10'), sig('b', text, '2026-01-10'), sig('c', '<50', '2026-02-10')];
    expect(points(rows)).toEqual(['a']);
    expect(signedOf(rows).map((r) => r.id)).toEqual(['c']);
  });
});

describe('STORY-026 the status of a signed result', () => {
  const j = (value_original: string, o: { refLow?: number | null; refHigh?: number | null; refText?: string | null; flag?: string | null } = {}) =>
    printedStatus({ flag: null, refLow: null, refHigh: 100, refText: '< 100', ...o, valueOriginal: value_original }) as string;
  it('STORY-026 not decided while a range is printed (a bound, or range words only) is "unclear", never In range and never "no range"', () => {
    expect(j('<150')).toBe('unclear');
    expect(j('>50')).toBe('unclear');
    expect(j('<50', { refHigh: null, refText: 'Desirable: <200 Borderline: 200-239' })).toBe('unclear');
  });
  it('STORY-026 certain stays certain, and a printed H or L wins', () => {
    expect(j('<50')).toBe('in_range');
    expect(j('>100')).toBe('high');
    expect(j('<150', { flag: 'H' })).toBe('high');
    expect(j('<150', { flag: 'L' })).toBe('low');
  });
  it('STORY-026 no range printed at all is "no range"; a plain number is never "unclear"', () => {
    expect(j('<150', { refHigh: null, refText: null })).toBe('no_range');
    expect(statusOf({ flag: null, value: 150, refLow: null, refHigh: null, refText: 'Desirable: <200 Borderline: 200-239' })).toBe('no_range');
  });
  it('STORY-026 "unclear" has its own word key, a help icon and the no-range colour', () => {
    const m = (STATUS_MARKS as Record<string, { icon: string; wordKey: string; colorRole: string }>).unclear;
    expect(m).toMatchObject({ wordKey: 'status.unclear', colorRole: 'statusNoRange' });
    expect(m!.icon).toMatch(/^help/);
    expect((pointText.statusWord as (s: string) => string)('unclear')).toBe("Can't tell if High or Low");
  });
});

describe('STORY-026 the newest result, the count and the lists include signed results', () => {
  it('STORY-026 190 High in 2020 then "<50" in 2026: latest, date, status and count come from the signed result', () => {
    expect(entry([num('a', '190', '2020-01-10'), sig('b', '<50', '2026-01-10')])).toMatchObject({ count: 2, lastDate: '2026-01-10', status: 'in_range', latest: { id: 'b' } });
  });
  it.each([['a', 'b'], ['b', 'a']])('STORY-026 one day: a High is chosen first, whatever the row ids (%s High, %s signed In range)', (high, fine) => {
    expect(entry([num(high, '190', '2026-01-10'), sig(fine, '<50', '2026-01-10')])).toMatchObject({ status: 'high', latest: { id: high } });
    expect(entry([sig(high, '>100', '2026-01-10'), num(fine, '90', '2026-01-10')])).toMatchObject({ status: 'high', latest: { id: high } });
  });
  it('STORY-026 one day with no High or Low: the later id', () => {
    expect(entry([num('a', '90', '2026-01-10'), sig('b', '<50', '2026-01-10')])).toMatchObject({ count: 2, latest: { id: 'b' } });
  });
  it('STORY-026 a test with only signed results has a row, a page and a preset chart of its own', () => {
    const series = buildSeries([num('a', '190', '2020-01-10'), { ...sig('h', '<20', '2026-01-10'), marker_code: 'HDL_C' }]);
    expect(testGroups(series).flatMap((g) => g.tests.map((t) => t.code)).sort()).toEqual(['HDL_C', 'LDL_C']);
    const own = chartOfTest('HDL_C', series);
    expect(own?.series.map((s) => s.markerCode)).toEqual(['HDL_C']);
    const charts = chartsOfPreset('cholesterol', series).map((c) => c.series.map((s) => s.markerCode));
    expect(charts).toContainEqual(['HDL_C']);
    expect(charts).toContainEqual(['LDL_C']);
    expect(presetsWithResults(buildSeries([{ ...sig('h', '<20', '2026-01-10'), marker_code: 'HDL_C' }]), false)).toEqual(['cholesterol']);
  });
  it('STORY-026 "Add a test" lists a test with only signed results and says why it cannot be added', () => {
    const series = buildSeries([num('a', '190', '2020-01-10'), { ...sig('h', '<20', '2026-01-10'), marker_code: 'HDL_C' }]);
    const chart = chartOfTest('LDL_C', series)!;
    expect(addOptions(chart, series).find((o) => o.code === 'HDL_C')?.reason).toBe('not_drawn');
  });
});

describe('STORY-026 spoken words and catalogue', () => {
  it.each([['<50', 'under 50'], ['>50', 'over 50'], ['<=50', '50 or under'], ['≤50', '50 or under'], ['>=50', '50 or over'], ['≥50', '50 or over']])('STORY-026 "%s" is read "%s"', (text, said) => {
    const spoken = (pointText as unknown as { spokenSigned?: (t: string) => string }).spokenSigned;
    expect(spoken, 'spokenSigned').toBeTypeOf('function');
    expect(spoken!(text)).toBe(said);
  });
  const all = { ...status, ...trends, ...summary } as unknown;
  const at = (key: string) => key.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], all);
  it.each([
    ['status.unclear', "Can't tell if High or Low"],
    ['trends.newest.notDrawn', 'Newest result: {{result}} on {{date}}, {{status}}. It is not on the chart.'],
    ['trends.newest.notDrawnFor', '{{test}}. Newest result: {{result}} on {{date}}, {{status}}. It is not on the chart.'],
    ['trends.notDrawn.count_one', '{{count}} result is not on the chart. To see it, press "{{list}}".'],
    ['trends.notDrawn.count_other', '{{count}} results are not on the chart. To see them, press "{{list}}".'],
    ['trends.notDrawn.other_one', '{{count}} other result is not on the chart. To see it, press "{{list}}".'],
    ['trends.notDrawn.other_other', '{{count}} other results are not on the chart. To see them, press "{{list}}".'],
    ['trends.notDrawn.all', "These results can't be drawn on a chart. Here they are as a list."],
    ['trends.table.notDrawn', 'Not on the chart'],
    ['trends.add.notDrawn', 'Nothing to draw on a chart'],
    ['trends.words.orUnder', '{{value}} or under'],
    ['trends.words.orOver', '{{value}} or over'],
    ['trends.words.notDrawn', 'not on the chart'],
    ['summary.newerResult', 'Newer result: {{result}} on {{date}}, {{status}}.'],
    ['summary.labelNewer', 'newer result {{result}} on {{date}}, {{status}}'],
    ['summary.outNoneUnclear', "No High or Low in the latest results, but the app can't tell for {{count}} of them. See Trends."],
  ])('STORY-026 en.json %s', (key, english) => {
    expect(at(key)).toBe(english);
  });
});
