// STORY-028 AC-8: a summary card knows where its value was read, so the report page is one tap away. Synthetic values only.
import { describe, expect, it } from 'vitest';
import { buildSummary, type ChartRow } from '../src/index.ts';

const row = (o: Partial<ChartRow> = {}): ChartRow => ({ id: 'v1', profile_id: 'p1', document_id: 'd1', page_no: 2, marker_code: 'LDL_C', value_normalised: 160, unit_normalised: 'mg/dL', value_original: '160', unit_original: 'mg/dL', ref_low: null, ref_high: 100, ref_range_text: '< 100', flag: null, taken_on: '2026-06-14', verification_status: 'confirmed', source_deleted: false, ...o });
const card = (rows: ChartRow[]) => { const s = buildSummary(rows, { keyMarkers: ['LDL_C'], caps: { out: 5, latest: 6 } }); return [...s.outAll, ...s.latestAll][0]!; };

describe('STORY-028 AC-8 where a card value was read', () => {
  it('STORY-028 AC-8 the card names the value, report and page it shows', () => {
    const c = card([row({ id: 'old', document_id: 'd0', taken_on: '2026-01-01' }), row()]);
    expect(c.source).toEqual({ valueId: 'v1', documentId: 'd1', pageNo: 2 });
  });
  it('STORY-028 AC-8 no source for a deleted report or a value without one', () => {
    expect(card([row({ source_deleted: true })]).source).toBeUndefined();
    expect(card([row({ document_id: null })]).source).toBeUndefined();
  });
});
