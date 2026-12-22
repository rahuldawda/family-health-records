// STORY-094 AC2 and STORY-026 AC-8 (S5-B7, M3; docs/clinical/S5-B7-converted-range.md): a converted point shows the report's own range as printed, in its own unit, and our converted figure marked "about",
// with the printed bound's significant figures. Never "101". The status stays decided from the printed value against the printed range in the printed unit (S5-B6).
import { describe, expect, it } from 'vitest';
import { approxBound, convertedBandLabel, pointSentence } from '../src/insights/point-text.ts';
import { pointInfo, rowsById } from '../src/insights/trend-model.ts';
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

describe('STORY-094 AC2 significant figures of a converted bound follow the printed bound', () => {
  it('STORY-094 AC2 two figures printed give two figures: 100.5 is "100" for 2.6; three printed keep three', () => {
    expect(approxBound(100.5, 2.6)).toBe(100);
    expect(approxBound(100.52, 2.59)).toBe(101);
    expect(approxBound(100.52, 2.6)).toBe(100);
    expect(approxBound(170.2, 4.4)).toBe(170);
    expect(approxBound(70.3, 70)).toBe(70);
  });
});
