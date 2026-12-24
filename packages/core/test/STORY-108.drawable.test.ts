// STORY-108 AC14, design contract S5-A12 rule 8: one answer to "can this value be drawn", for the chart and for the words about it. Synthetic values only.
import { describe, expect, it } from 'vitest';
import { buildSeries, canBeDrawn, valueLines, type ChartRow, type ValuesOutcome } from '../src/index.ts';

const row = (o: Partial<ChartRow> = {}): ChartRow => ({
  id: 'r', profile_id: 'p', document_id: 'd', page_no: 1, marker_code: 'CHOL_TOTAL', value_normalised: 182, unit_normalised: 'mg/dL', value_original: '182', unit_original: 'mg/dL',
  ref_low: null, ref_high: null, ref_range_text: null, flag: null, taken_on: '2026-03-12', verification_status: 'confirmed', source_deleted: false, ...o,
});
const lacking: [string, Partial<ChartRow>][] = [['test', { marker_code: null }], ['number', { value_normalised: null }], ['finite number', { value_normalised: Number.NaN }], ['unit', { unit_normalised: null }]];

describe('STORY-108 AC14 canBeDrawn', () => {
  it('STORY-108 a test, a number and a unit: drawn', () => {
    expect(canBeDrawn(row())).toBe(true);
    expect(canBeDrawn(row({ value_normalised: 0 }))).toBe(true);
    expect(buildSeries([row()])).toHaveLength(1);
  });
  it.each(lacking)('STORY-108 no %s: not drawable, and the chart leaves it out even after a person checked it', (_, o) => {
    expect(canBeDrawn(row(o))).toBe(false);
    expect(buildSeries([row(o)])).toEqual([]);
  });
});

describe('STORY-108 AC14 the waiting sentence', () => {
  const values: ValuesOutcome = { state: 'saved', count: 3, toCheck: 2, unreadPages: 0, unreadRows: 0, dated: true };
  const waiting = (v: ValuesOutcome) => valueLines({ kind: 'made_smaller', values: v }).find((l) => l.kind === 'waiting');
  it('STORY-108 promises no chart when a waiting value cannot be drawn, and says nothing of Trends without a date', () => {
    expect(waiting(values)).toEqual({ kind: 'waiting', count: 2, trends: true });
    expect(waiting({ ...values, undrawable: true })).toEqual({ kind: 'waiting', count: 2, trends: true, maybe: true });
    expect(waiting({ ...values, undrawable: true, dated: false })).toEqual({ kind: 'waiting', count: 2, trends: false });
  });
});
