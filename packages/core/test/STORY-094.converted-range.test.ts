// STORY-094 AC2 and STORY-026 AC-8 (S5-B7, M3; docs/clinical/S5-B7-converted-range.md): a converted point shows the report's own range as printed, in its own unit, and our converted figure marked "about",
// with the printed bound's significant figures. Never "101". The status stays decided from the printed value against the printed range in the printed unit (S5-B6).
import { describe, expect, it } from 'vitest';
import { approxBound, convertedBandLabel, pointSentence, printedFigures } from '../src/insights/point-text.ts';
import { pointInfo, printedBoundTexts, rowsById } from '../src/insights/trend-model.ts';
import { buildSeries, type ChartRow } from '../src/insights/series.ts';

const row = (o: Partial<ChartRow> = {}): ChartRow => ({
  id: 'c-1', profile_id: 'p', document_id: 'd', page_no: 1, marker_code: 'LDL_C', value_normalised: 143.079, unit_normalised: 'mg/dL', value_original: '3.7', unit_original: 'mmol/L',
  ref_low: null, ref_high: 2.6, ref_range_text: '< 2.6', flag: null, taken_on: '2018-06-14', verification_status: 'confirmed', source_deleted: false, ...o,
});
const W = { valueText: '143', unitWords: 'milligrams per decilitre' };

describe('STORY-094 AC2 the converted range is the printed one, then ours, marked', () => {
  const r = row();
  const p = buildSeries([r])[0]!.points[0]!;
  const info = pointInfo(p, rowsById([r]).get('c-1'), 'LDL_C');
  it('STORY-094 AC2 an LDL range of 2.6 mmol/L reads "under 2.6 mmol/L as printed" and "about 100 mg/dL", never 101', () => {
    expect(info.printedRange).toEqual({ text: 'under 2.6', unit: 'mmol/L' });
    expect(info.approxRange).toBe('100 mg/dL');
    const s = pointSentence(p, { ...W, converted: { printed: info.printedRange!, approx: info.approxRange } });
    expect(s).toContain('report range under 2.6 mmol/L as printed, about 100 mg/dL');
    expect(s).not.toMatch(/101/);
  });
  it('STORY-094 AC2 the band label of a converted point says the same', () => {
    expect(convertedBandLabel({ markerName: 'LDL cholesterol', printed: info.printedRange!, approx: info.approxRange })).toBe('LDL cholesterol: report range under 2.6 mmol/L as printed, about 100 mg/dL');
  });
  it('STORY-094 AC2 the status of the point comes from the printed value and range (3.7 against under 2.6 is High), not from the converted figures', () => {
    expect(p.status).toBe('high');
  });
  it('STORY-094 AC2 a point reported in the display unit has no converted clause', () => {
    const same = row({ id: 'c-2', unit_original: 'mg/dL', value_original: '142', value_normalised: 142, ref_high: 100, ref_range_text: '< 100' });
    const sp = buildSeries([same])[0]!.points[0]!;
    expect(pointInfo(sp, same, 'LDL_C').approxRange).toBeNull();
    expect(pointSentence(sp, W)).not.toMatch(/as printed|about/);
  });
});

describe('STORY-094 AC2 significant figures of a converted bound follow the printed bound text', () => {
  it('STORY-094 AC2 "1.0" has two figures: 38.67 gives 39', () => { expect(approxBound(38.67, '1.0')).toBe(39); });
  it('STORY-094 AC2 "2.60" has three figures (100.5 gives 101) and "2.6" has two (100)', () => {
    expect(approxBound(100.5, '2.60')).toBe(101);
    expect(approxBound(100.5, '2.6')).toBe(100);
  });
  it('STORY-094 AC2 a whole number keeps its trailing zeros: "100" has three figures (3867 gives 3870), "150" has three (1.6935 gives 1.69)', () => {
    expect(printedFigures('100')).toBe(3); expect(printedFigures('150')).toBe(3);
    expect(approxBound(3867, '100')).toBe(3870);
    expect(approxBound(1.6935, '150')).toBe(1.69);
  });
  it('STORY-094 AC2 "0.85" has two figures (32.87 gives 33); leading zeros never count; one digit is raised to two', () => {
    expect(approxBound(32.87, '0.85')).toBe(33);
    expect(printedFigures('0.050')).toBe(2); expect(printedFigures('0.5')).toBe(2); expect(printedFigures('2.60')).toBe(3);
  });
  it('STORY-094 AC2 the printed bound text is read from the printed range ("< 2.60", "3.90 - 5.60")', () => {
    expect(printedBoundTexts('< 2.60', null, 2.6)).toEqual({ low: null, high: '2.60' });
    expect(printedBoundTexts('3.90 - 5.60', 3.9, 5.6)).toEqual({ low: '3.90', high: '5.60' });
    expect(printedBoundTexts(null, null, 2.6)).toEqual({ low: null, high: '2.6' });
  });
});
