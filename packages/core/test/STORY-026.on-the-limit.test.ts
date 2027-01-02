// STORY-026 STORY-130 STORY-133 (check asked for by the clinical specialist, 2 January 2027): a value that stands exactly on a limit. Its status, the words of the limit, its place in the bar and its place in the chart
// all come from one rule (`limitWord` in status.ts): 100 is High beside "under 100" and In range beside "up to 100", never the other way round.
import { describe, expect, it } from 'vitest';
import { cardForRow, cardLabel, buildSeries, limitWord, lookChart, ownRange, pointSentence, RANGE_LINE_SIZES, lineRowOf, rangeLine, rangeLineLayout, rangeParts, rowsById, seriesInfo, type ChartRow } from '../src/insights/index.ts';

let n = 0;
const row = (o: Partial<ChartRow> = {}): ChartRow => ({
  id: `r${String(++n).padStart(3, '0')}`, profile_id: 'p', document_id: `d${n}`, page_no: 1, marker_code: 'GLU_FASTING', value_normalised: 100, unit_normalised: 'mg/dL', value_original: '100', unit_original: 'mg/dL',
  ref_low: null, ref_high: 100, ref_range_text: '< 100', flag: null, taken_on: '2026-06-14', verification_status: 'confirmed', source_deleted: false, ...o,
});
const upper = (text: string | null) => row({ ref_range_text: text });
const lower = (text: string | null) => row({ ref_low: 100, ref_high: null, ref_range_text: text });
// what the report printed, the status of 100, the word of the limit
const CASES: [string, ChartRow, string, string][] = [
  ['< 100', upper('< 100'), 'high', 'under'], ['below 100', upper('below 100'), 'high', 'under'], ['less than 100 mg/dL', upper('less than 100 mg/dL'), 'high', 'under'],
  ['up to 100', upper('up to 100'), 'in_range', 'upTo'], ['Upto 100', upper('Upto 100'), 'in_range', 'upTo'], ['<= 100', upper('<= 100'), 'in_range', 'upTo'], ['\u2264 100', upper('\u2264 100'), 'in_range', 'upTo'],
  ['no text kept', upper(null), 'in_range', 'upTo'],
  ['> 100', lower('> 100'), 'low', 'over'], ['above 100', lower('above 100'), 'low', 'over'], ['>= 100', lower('>= 100'), 'in_range', 'orOver'], ['no text kept, a lower limit', lower(null), 'in_range', 'orOver'],
];

describe('STORY-026 the status of a value on a limit and the words beside it are one rule', () => {
  it.each(CASES)('STORY-026 "%s": the status, and the same word on the card, in the line, in the label and in the sentence', (_name, r, status, word) => {
    const card = cardForRow(r)!; const point = buildSeries([r])[0]!.points[0]!;
    expect(card.status).toBe(status); expect(point.status).toBe(status);
    expect(rangeParts(card)!.kind).toBe(word);
    const said = { under: /\bunder 100\b/, upTo: /\bup to 100\b/, over: /\b(?:over|above) 100\b/, orOver: /\b100(?: mg\/dL)? or over\b/ }[word as 'under']!;
    for (const text of [rangeLine(card)!, cardLabel(card), pointSentence(point), seriesInfo(buildSeries([r])[0]!, rowsById([r])).get(r.id)!.rangeText!]) expect(text).toMatch(said);
  });
  it('STORY-026 no text the app keeps limits for can say "under" or "over" beside "In range" for the number itself', () => {
    for (const [, r, status] of CASES) {
      const w = limitWord({ refLow: r.ref_low, refHigh: r.ref_high, refText: r.ref_range_text, unit: r.unit_original });
      expect(w === 'under' || w === 'over', String(r.ref_range_text)).toBe(status !== 'in_range');
    }
  });
  it('STORY-026 a converted value says the printed limit with the same word', () => {
    const r = row({ value_original: '5.6', unit_original: 'mmol/L', value_normalised: 101, ref_high: 5.6, ref_range_text: 'up to 5.6' });
    expect(cardForRow(r)!.status).toBe('in_range'); expect(rangeLine(cardForRow(r)!)).not.toContain('under'); expect(rangeLine(cardForRow(r)!)).toContain('up to 5.6 mmol/L');
    expect(seriesInfo(buildSeries([r])[0]!, rowsById([r])).get(r.id)!.printedRange).toEqual({ text: 'up to 5.6', unit: 'mmol/L' });
  });
});

describe('STORY-130 STORY-133 a value on a limit is drawn in the grey part only when it is in range', () => {
  it.each(CASES)('STORY-130 "%s": the bar', (_name, r, status) => {
    for (const size of ['table', 'small', 'card', 'calm'] as const) {
      const at = rangeLineLayout(lineRowOf(cardForRow(r)!)!, 300, size)!; const m = RANGE_LINE_SIZES[size];
      if (status === 'in_range') { expect(at.markerX - m.inside / 2, size).toBeGreaterThanOrEqual(at.segmentStart - 1e-9); expect(at.markerX + m.inside / 2, size).toBeLessThanOrEqual(at.segmentEnd + 1e-9); }
      else if (status === 'high') expect(at.markerX - m.outside / 2, size).toBeGreaterThan(at.segmentEnd);
      else expect(at.markerX + m.outside / 2, size).toBeLessThan(at.segmentStart);
    }
  });
  it.each(CASES)('STORY-133 "%s": the chart', (_name, r, status) => {
    const c = lookChart(buildSeries([row({ taken_on: '2025-01-01', value_original: '90', value_normalised: 90, ref_low: r.ref_low, ref_high: r.ref_high, ref_range_text: r.ref_range_text }), r])[0]!.points, { width: 300, height: 200, text: 14 })!;
    const y = c.points[1]!.y; const line = c.limits[c.limits.length - 1]!.y; // y grows downwards
    const inside = r.ref_high !== null ? y > line : y < line;
    expect(y).not.toBe(line); expect(inside).toBe(status === 'in_range');
  });
  it('STORY-133 a value that is not on a limit stays where it is', () => {
    const c = lookChart(buildSeries([row({ ref_low: 0, ref_high: 100, ref_range_text: '0 - 100', value_original: '50', value_normalised: 50 })])[0]!.points, { width: 300, height: 200, text: 14 })!;
    expect(c.points[0]!.y).toBeCloseTo((c.limits[0]!.y + c.limits[1]!.y) / 2, 0);
  });
});

describe('STORY-026 two reports of one day with different ranges', () => {
  it('STORY-026 each keeps the status of its own report, and the one that is not the latest says its own range', () => {
    const a = row({ ref_low: 70, ref_range_text: '70 - 100', value_original: '108', value_normalised: 108 }); const b = row({ ref_low: 70, ref_high: 110, ref_range_text: '70 - 110', value_original: '108', value_normalised: 108 });
    const s = buildSeries([a, b])[0]!;
    expect(s.points.map((p) => p.status)).toEqual(['high', 'in_range']);
    expect(ownRange(b, a)!.parts).toEqual({ kind: 'between', low: '70', high: '110' });
    const c = lookChart(s.points, { width: 300, height: 200, text: 14 })!;
    expect(c.points.find((p) => p.last)!.id).toBe(a.id); // the High one is the newest, as on the list and on Home
  });
});
