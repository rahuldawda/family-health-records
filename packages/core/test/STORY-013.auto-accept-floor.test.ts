// STORY-013 AC-1, AC-2, AC-3 with the SHIPPED floors (owner decision O1, 22 Dec 2026; docs/architecture/auto-accept-floors.md): a value under the floor goes to review; one at or over it from a
// digital PDF is auto-accepted and charted as unverified; scans and photos are never auto-accepted. Synthetic rows only.
import { describe, expect, it } from 'vitest';
import { extractValues } from '../src/extraction/extract.ts';
import { routeValue, shippedThresholds } from '../src/extraction/route.ts';
import { buildSeries, SHAPE_UNVERIFIED, type ChartRow } from '../src/insights/series.ts';
import { cells, pageOf } from './helpers/page.ts';

// the shipped file has the switch off until the owner has answered (23 Dec 2026): these cases prove the floors with it on
const on = { ...shippedThresholds, autoAcceptOn: true };
const floor = shippedThresholds.autoAccept.digital!;
const perfect = cells('Total Cholesterol', '212', 'mg/dL', '< 200', 'H');

describe('STORY-013 the shipped floors', () => {
  it('STORY-013 AC-7 the digital floor is the evidence-based 0.99 and scans, photos and embedded OCR have none', () => {
    expect(floor).toBe(0.99);
    expect(shippedThresholds.autoAccept['embedded-ocr']).toBeNull();
    expect(shippedThresholds.autoAccept.ocr).toBeNull();
  });

  it('STORY-013 AC-1 a digital value with every piece of evidence at its best scores at or over the floor, is auto_accepted and chart eligible', () => {
    const [v] = extractValues([pageOf([perfect])], { source: 'digital', thresholds: on });
    expect(v!.confidence).toBeGreaterThanOrEqual(floor);
    expect(v).toMatchObject({ source: 'digital', origin: 'parser', verification_status: 'auto_accepted', chart_eligible: true, review: false });
  });

  it('STORY-013 AC-1/2 the floor is inclusive: at the floor accepted, a hair under it pending', () => {
    const base = { origin: 'parser', source: 'digital', marker_code: 'CHOL_TOTAL', unit_recognised: true, hold: null } as const;
    expect(routeValue({ ...base, confidence: floor }, on).verification_status).toBe('auto_accepted');
    expect(routeValue({ ...base, confidence: floor - 0.0001 }, on).verification_status).toBe('pending');
  });

  it.each([
    ['a misspelled marker name', cells('Total Cholestrol', '212', 'mg/dL', '< 200', 'H')],
    ['no reference range printed', cells('Total Cholesterol', '212', 'mg/dL')],
    ['a printed flag that disagrees with the range', cells('Total Cholesterol', '150', 'mg/dL', '< 200', 'H')],
  ])('STORY-013 AC-2 weaker evidence (%s) scores under the floor and waits in review, not charted', (_why, row) => {
    const [v] = extractValues([pageOf([row])], { source: 'digital', thresholds: on });
    expect(v!.confidence).toBeLessThan(floor);
    expect(v).toMatchObject({ verification_status: 'pending', chart_eligible: false, review: true });
  });

  it('STORY-013 AC-3 no source named, or an unknown one, reads as the strictest source and is never auto-accepted', () => {
    expect(extractValues([pageOf([perfect])], { thresholds: on })[0]).toMatchObject({ source: 'ocr', verification_status: 'pending', chart_eligible: false });
    expect(extractValues([pageOf([perfect])], { source: 'scan' as never, thresholds: on })[0]).toMatchObject({ source: 'ocr', verification_status: 'pending', chart_eligible: false });
    expect(extractValues([pageOf([perfect])], { source: 'digital', thresholds: on })[0]).toMatchObject({ source: 'digital', verification_status: 'auto_accepted' });
  });

  it.each(['ocr', 'embedded-ocr'] as const)('STORY-013 AC-3 a scan or photo (%s) is never auto-accepted, even with every piece of evidence perfect', (source) => {
    const [v] = extractValues([pageOf([perfect])], { source, thresholds: on });
    expect(v).toMatchObject({ source, verification_status: 'pending', chart_eligible: false, review: true });
  });
});

describe('STORY-013 AC-1 an auto-accepted value is charted as read by the app (unverified), and a pending one is not charted', () => {
  const [v] = extractValues([pageOf([perfect])], { source: 'digital', thresholds: on });
  const chartRow = (status: ChartRow['verification_status'], id: string): ChartRow => ({
    id, profile_id: 'p-1', document_id: 'd-1', page_no: 1, marker_code: v!.marker_code, value_normalised: v!.value_normalised, unit_normalised: v!.unit_normalised, value_original: v!.value_original,
    unit_original: v!.unit_original, ref_low: v!.ref_low, ref_high: v!.ref_high, ref_range_text: v!.ref_range_text, flag: v!.flag, taken_on: '2026-12-01', verification_status: status, source_deleted: false,
  });

  it('STORY-013 AC-1 the value the floor accepted draws as one unverified point with the unverified legend entry', () => {
    const s = buildSeries([chartRow(v!.verification_status, 'a')]);
    expect(s).toHaveLength(1);
    expect(s[0]!.points).toHaveLength(1);
    expect(s[0]!.points[0]).toMatchObject({ verified: false, shape: SHAPE_UNVERIFIED });
    expect(s[0]!.legend.map((l) => l.kind)).toEqual(['unverified']);
  });

  it('STORY-013 AC-2 a pending value (under the floor, or from a scan) is not drawn', () => {
    expect(buildSeries([chartRow('pending', 'b')])).toEqual([]);
  });
});
