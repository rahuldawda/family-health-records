// STORY-026 AC-8 and STORY-084 AC3, AC5 (S5-B7, core): the words of one point. Plan: docs/testing/s5/S5-B7.md (TC-3, TC-6, TC-7). No I/O, no clock.
// A screen reader gets each point's date, value, unit and range status in words (AC-8); a deleted-source point says "source deleted" (STORY-084 AC3); one that is also unverified is
// labelled "Source deleted" and drawn as unverified (AC5). The Playwright and component tests read these same words from the page.
// Module under test (proposed by the qa-lead; tell the qa-lead before renaming): packages/core/src/insights/point-text.ts, exported from packages/core/src/insights/index.ts
//   pointSentence(p: Point, o: { valueText: string; unitWords: string }) -> string
//       "14 Jun 2026, 142 milligrams per decilitre, High, report range under 100" (contract S5-B7 section 2). `valueText` is the display text of the value (the UI gets it from displayValue()),
//       `unitWords` the unit in words ("milligrams per decilitre"). Date: day without a leading zero, three-letter English month, four-digit year, read from the 'YYYY-MM-DD' text (no time zone).
//       Status word: High, Low, In range, No range on report. Range clause after the status: "report range under 100" (high only), "report range over 40" (low only), "report range 70 to 100" (both);
//       none when the point has no band (a point whose status is No range on report ends there). Then ", unverified" when not verified, then ", source deleted" when its source is deleted.
//   pointLabel(p, o: { markerName: string; valueText: string; unitWords: string }) -> string:  `${markerName}, ${pointSentence(...)}`: the accessible name of a marker on a chart with more than one
//       series (the contract's sentence has no test name; without it a screen reader cannot tell three series apart: decision D5 of the plan).
//   bandLabel(o: { markerName: string; band: { low: number | null; high: number | null } | null; unit: string; printed?: { text: string; unit: string } }) -> string
//       "LDL cholesterol: report range under 100 mg/dL"; with `printed` (the report's unit differed): "Report range under 100 mg/dL, converted from the printed under 2.6 mmol/L";
//       no band: "LDL cholesterol: No range on report".  `printed.text` is the printed range in words ("under 2.6").
import { describe, expect, it } from 'vitest';
import { approxBound, bandLabel, convertedBandLabel, pointLabel, pointSentence } from '../src/insights/point-text.ts';
import { buildSeries, type ChartRow, type Point } from '../src/insights/series.ts';

let n = 0;
const row = (o: Partial<ChartRow> = {}): ChartRow => ({
  id: `v-${++n}`, profile_id: 'p-1', document_id: 'd-1', page_no: 1, marker_code: 'LDL_C', value_normalised: 142, unit_normalised: 'mg/dL', value_original: '142', unit_original: 'mg/dL',
  ref_low: null, ref_high: 100, ref_range_text: '< 100', flag: 'H', taken_on: '2026-06-14', verification_status: 'confirmed', source_deleted: false, ...o,
});
const point = (o: Partial<ChartRow> = {}): Point => buildSeries([row(o)])[0]!.points[0]!;
const W = { valueText: '142', unitWords: 'milligrams per decilitre' };

describe('STORY-026 AC-8 the sentence of a point', () => {
  it('STORY-026 AC-8 date, value, unit, status and the printed range, in words, in this order', () => {
    expect(pointSentence(point(), W)).toBe('14 Jun 2026, 142 milligrams per decilitre, High, report range under 100');
  });
  it.each([
    ['2026-01-05', '5 Jan 2026'], ['2014-06-17', '17 Jun 2014'], ['2020-12-31', '31 Dec 2020'], ['2021-03-01', '1 Mar 2021'], ['2019-09-09', '9 Sep 2019'],
  ])('STORY-026 AC-8 the date %s reads %s (no leading zero, no time zone shift)', (d, words) => {
    expect(pointSentence(point({ taken_on: d }), W).startsWith(`${words}, `)).toBe(true);
  });
  it('STORY-026 AC-8 Low with a lower bound only: "report range over 40"', () => {
    const p = point({ marker_code: 'HDL_C', value_normalised: 35, value_original: '35', ref_low: 40, ref_high: null, ref_range_text: '> 40', flag: 'L' });
    expect(pointSentence(p, { valueText: '35', unitWords: 'milligrams per decilitre' })).toBe('14 Jun 2026, 35 milligrams per decilitre, Low, report range over 40');
  });
  it('STORY-026 AC-8 In range with both bounds: "report range 70 to 100"', () => {
    const p = point({ marker_code: 'GLU_FASTING', value_normalised: 90, value_original: '90', ref_low: 70, ref_high: 100, ref_range_text: '70 - 100', flag: null });
    expect(pointSentence(p, { valueText: '90', unitWords: 'milligrams per decilitre' })).toBe('14 Jun 2026, 90 milligrams per decilitre, In range, report range 70 to 100');
  });
  it('STORY-026 AC-8 a point with no range on its report says "No range on report" and nothing about a range', () => {
    const s = pointSentence(point({ ref_high: null, ref_range_text: null, flag: null }), W);
    expect(s).toBe('14 Jun 2026, 142 milligrams per decilitre, No range on report');
    expect(s).not.toMatch(/report range/);
  });
  it('STORY-026 AC-8 the value is the text given (converted values keep the display rounding), never a raw float', () => {
    const p = point({ value_normalised: 143.079, value_original: '3.7', unit_original: 'mmol/L', ref_high: 2.6, ref_range_text: '< 2.6' });
    const s = pointSentence(p, { valueText: '143', unitWords: 'milligrams per decilitre' });
    expect(s).toContain(', 143 milligrams per decilitre, ');
    expect(s).not.toMatch(/143\.0/);
  });
  it('STORY-026 AC-8 the sentence has no advice or judgement words', () => {
    for (const o of [{}, { flag: null, ref_high: null, ref_range_text: null }, { verification_status: 'auto_accepted' as const }, { source_deleted: true }]) {
      expect(pointSentence(point(o), W)).not.toMatch(/improv|worse|better|normal|danger|risk|should|alarm|concern|good|bad/i);
    }
  });
  it('STORY-026 AC-8 it is plain text: no markup characters from the inputs survive as markup (a marker name with a tag is returned as text)', () => {
    const l = pointLabel(point(), { markerName: '<img src=x onerror=alert(1)>', ...W });
    expect(l.startsWith('<img src=x onerror=alert(1)>, ')).toBe(true); // returned as the same characters: the page renders text, not HTML (the Playwright test proves it)
  });
});

describe('STORY-084 AC3 and AC5 source deleted and unverified', () => {
  it('STORY-084 AC3 the sentence of a deleted-source point contains "source deleted"', () => {
    const s = pointSentence(point({ source_deleted: true, document_id: null }), W);
    expect(s).toBe('14 Jun 2026, 142 milligrams per decilitre, High, report range under 100, source deleted');
  });
  it('STORY-026 AC-6 an auto_accepted point says "unverified"', () => {
    expect(pointSentence(point({ verification_status: 'auto_accepted' }), W)).toBe('14 Jun 2026, 142 milligrams per decilitre, High, report range under 100, unverified');
  });
  it('STORY-084 AC5 a value that is both: "unverified" then "source deleted", both words present', () => {
    const s = pointSentence(point({ verification_status: 'auto_accepted', source_deleted: true, document_id: null }), W);
    expect(s).toBe('14 Jun 2026, 142 milligrams per decilitre, High, report range under 100, unverified, source deleted');
  });
  it('STORY-084 AC3 neither word appears for a confirmed value with a live source', () => {
    expect(pointSentence(point(), W)).not.toMatch(/unverified|source deleted/i);
  });
  it('STORY-084 AC3 a point with no range and a deleted source still reads in full', () => {
    expect(pointSentence(point({ ref_high: null, ref_range_text: null, flag: null, source_deleted: true, document_id: null }), W)).toBe('14 Jun 2026, 142 milligrams per decilitre, No range on report, source deleted');
  });
});

describe('STORY-026 AC-8 the label of a marker on a chart with several series', () => {
  it('STORY-026 AC-8 the test name comes first, then the sentence (so three series can be told apart by ear)', () => {
    expect(pointLabel(point(), { markerName: 'LDL cholesterol', ...W })).toBe('LDL cholesterol, 14 Jun 2026, 142 milligrams per decilitre, High, report range under 100');
  });
});

describe('STORY-094 AC2 and STORY-026 the label of a band', () => {
  it('STORY-026 the band label names the series and the range in the display unit', () => {
    expect(bandLabel({ markerName: 'LDL cholesterol', band: { low: null, high: 100 }, unit: 'mg/dL' })).toBe('LDL cholesterol: report range under 100 mg/dL');
    expect(bandLabel({ markerName: 'HDL cholesterol', band: { low: 40, high: null }, unit: 'mg/dL' })).toBe('HDL cholesterol: report range over 40 mg/dL');
    expect(bandLabel({ markerName: 'Glucose, fasting', band: { low: 70, high: 100 }, unit: 'mg/dL' })).toBe('Glucose, fasting: report range 70 to 100 mg/dL');
  });
  it('STORY-094 AC2 (clinical M3) a converted range is the printed range as printed, then "about" our figure: 2.6 mmol/L gives "about 100 mg/dL", never "under 101"', () => {
    const s = convertedBandLabel({ markerName: 'LDL cholesterol', printed: { text: 'under 2.6', unit: 'mmol/L' }, approx: '100 mg/dL' });
    expect(s).toBe('LDL cholesterol: report range under 2.6 mmol/L as printed, about 100 mg/dL');
    expect(s).not.toMatch(/101/);
  });
  it('STORY-094 AC2 (clinical M3) with no converted figure the label is the printed range alone; the printed range always comes first, in its own unit', () => {
    expect(convertedBandLabel({ markerName: 'LDL cholesterol', printed: { text: 'under 2.6', unit: 'mmol/L' }, approx: null })).toBe('LDL cholesterol: report range under 2.6 mmol/L as printed');
  });
  it.each([[2.6 * 38.67, '2.6', 100], [3.7 * 38.67, '3.7', 140], [3.4 * 38.67, '3.4', 130], [5.2 * 18.018, '5.2', 94], [1.0 * 38.67, '1.0', 39], [2.6 * 38.67, '2.60', 101], [100 * 38.67, '100', 3870], [150 * 0.01129, '150', 1.69], [0.85 * 38.67, '0.85', 33]])('STORY-094 AC2 (clinical M3) %s converted from the printed text "%s" keeps the printed figures: about %s', (converted, printed, want) => {
    expect(approxBound(converted, printed)).toBe(want);
  });
  it('STORY-026 AC-1 no band: the label says "No range on report" and names the series', () => {
    expect(bandLabel({ markerName: 'LDL cholesterol', band: null, unit: 'mg/dL' })).toBe('LDL cholesterol: No range on report');
  });
});
