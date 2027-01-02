// STORY-026 STORY-133 (decision with the clinical specialist, 2 January 2027): which range an older result says under the chart of its test, and where the lines of the chart change.
import { describe, expect, it } from 'vitest';
import { buildSeries, lookChart, ownRange, type ChartRow } from '../src/insights/index.ts';

let n = 0;
const row = (o: Partial<ChartRow> = {}): ChartRow => ({
  id: `r${++n}`, profile_id: 'p', document_id: 'd', page_no: 1, marker_code: 'HGB', value_normalised: 13, unit_normalised: 'g/dL', value_original: '13', unit_original: 'g/dL',
  ref_low: 12, ref_high: 15, ref_range_text: '12 - 15', flag: null, taken_on: '2026-06-14', verification_status: 'confirmed', source_deleted: false, ...o,
});
const none = { ref_low: null, ref_high: null, ref_range_text: null };
const words = (text: string) => ({ ref_low: null, ref_high: null, ref_range_text: text });
const glu = (o: Partial<ChartRow> = {}) => row({ marker_code: 'GLU_FASTING', value_normalised: 90, unit_normalised: 'mg/dL', value_original: '90', unit_original: 'mg/dL', ref_low: 70, ref_high: 100, ref_range_text: '70 - 100', ...o });

describe('STORY-026 STORY-133 the range of an older result', () => {
  it('STORY-026 the same limits say nothing, however the report writes them', () => {
    expect(ownRange(row({ ref_range_text: '12.0-15.0' }), row())).toBeNull();
    expect(ownRange(row({ unit_original: 'G/DL' }), row())).toBeNull();
  });
  it('STORY-026 other limits, or a side that is missing, are said as the report prints them', () => {
    expect(ownRange(row({ ref_low: 11, ref_high: 14, ref_range_text: '11 - 14' }), row())).toEqual({ parts: { kind: 'between', low: '11', high: '14' }, unit: null, asPrinted: false });
    expect(ownRange(row({ ref_low: null, ref_range_text: '< 15' }), row())!.parts).toEqual({ kind: 'under', high: '15' });
    expect(ownRange(row({ ref_high: null, ref_range_text: '> 12' }), row())!.parts).toEqual({ kind: 'over', low: '12' });
  });
  it('STORY-026 "under" and "up to" the same number are two ranges: the number itself is High in one and In range in the other', () => {
    expect(ownRange(glu({ ref_low: null, ref_range_text: 'Up to 100' }), glu({ ref_low: null, ref_range_text: '< 100' }))!.parts).toEqual({ kind: 'upTo', high: '100' });
  });
  it('STORY-026 no range on the older report: said; none on the latest: every older one with a range says it; none on both: nothing', () => {
    expect(ownRange(row(none), row())).toEqual({ parts: null, unit: null, asPrinted: false });
    expect(ownRange(row(), row(none))!.parts).toEqual({ kind: 'between', low: '12', high: '15' });
    expect(ownRange(row(none), row(none))).toBeNull();
  });
  it('STORY-026 another unit: compared in one, said as printed and with its unit', () => {
    const mmol = { value_normalised: 90, value_original: '5.0', unit_original: 'mmol/L' };
    const same = ownRange(glu({ ...mmol, ref_low: 3.9, ref_high: 5.5, ref_range_text: '3.9 - 5.5' }), glu({ value_original: '5.1', unit_original: 'mmol/L', ref_low: 3.9, ref_high: 5.5, ref_range_text: '3.9 - 5.5' }));
    expect(same).toBeNull();
    const other = ownRange(glu({ ...mmol, ref_low: 3.9, ref_high: 6.1, ref_range_text: '3.9 - 6.1' }), glu());
    expect(other).toEqual({ parts: { kind: 'between', low: '3.9', high: '6.1' }, unit: 'mmol/L', asPrinted: false });
  });
  it('STORY-026 limits in a unit the app cannot convert are never called the same', () => {
    expect(ownRange(row({ unit_original: 'furlong', ref_low: 12, ref_high: 15 }), row())).toMatchObject({ parts: { low: '12', high: '15' }, unit: 'furlong' });
  });
  it('STORY-026 words that decide nothing are said as printed, once', () => {
    const a = glu(words('Desirable below 100')); const b = glu(words('desirable  below 100')); const c = glu(words('See note'));
    expect(ownRange(a, b)).toBeNull();
    expect(ownRange(c, a)!.parts).toEqual({ kind: 'words', text: 'See note' });
    expect(ownRange(a, glu())!.parts).toEqual({ kind: 'words', text: 'Desirable below 100' });
  });
});

describe('STORY-133 the lines of the chart follow the reports', () => {
  const chart = (rows: ChartRow[]) => lookChart(buildSeries(rows)[0]!.points, { width: 300, height: 200, text: 14 })!;
  it('STORY-133 the range changed: both lines and the room between them change at the date of the first report with the new one', () => {
    const c = chart([row({ taken_on: '2024-01-01' }), row({ taken_on: '2025-01-01', ref_low: 11, ref_high: 14 }), row({ taken_on: '2026-01-01', ref_low: 11, ref_high: 14 })]);
    expect(c.bands).toHaveLength(2);
    expect(c.bands[0]!.x + c.bands[0]!.width).toBeCloseTo(c.points[1]!.x, 1); expect(c.bands[1]!.x).toBeCloseTo(c.points[1]!.x, 1);
  });
  it('STORY-133 the latest report has no range: no line beside it, and the older ones end at its date; with no range anywhere there is none', () => {
    const c = chart([row({ taken_on: '2024-01-01' }), row({ taken_on: '2026-01-01', ...none })]);
    expect(c.bands).toHaveLength(1); expect(c.bands[0]!.x + c.bands[0]!.width).toBeCloseTo(c.points[1]!.x, 1); expect(c.limits.every((l) => l.label === null)).toBe(true);
    expect(chart([row(none), row({ taken_on: '2026-08-01', ...none })])).toMatchObject({ bands: [], limits: [] });
  });
  it('STORY-133 two reports of one day with different ranges: no line from that day to the next result, so neither stands on the wrong side', () => {
    const c = chart([row({ taken_on: '2024-01-01' }), row({ taken_on: '2025-01-01' }), row({ taken_on: '2025-01-01', ref_low: 11, ref_high: 14 }), row({ taken_on: '2026-01-01' })]);
    expect(c.bands).toHaveLength(2);
    expect(c.bands[0]!.x + c.bands[0]!.width).toBeCloseTo(c.points[1]!.x, 1); expect(c.bands[1]!.x).toBeCloseTo(c.points[3]!.x, 1);
  });
});
