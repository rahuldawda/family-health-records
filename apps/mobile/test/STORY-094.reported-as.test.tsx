// STORY-094 AC2 (S5-B7, mobile unit): "Reported as <value> <unit>" in the value's details, only when the report's unit differed, with the printed range. Plan: docs/testing/s5/S5-B7.md (TC-6).
// Stories name this file: apps/mobile/test/STORY-094.reported-as.test.tsx. Component under test (proposed by the qa-lead; tell the qa-lead before renaming): apps/mobile/src/trends/PointDetails.tsx, props as on the web.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { buildSeries, pointSentence, type ChartRow } from '@fhr/core';
import { createI18n } from '@fhr/i18n';
import { byId, pageText, text } from './helpers/html.ts';

vi.mock('react-native', async () => (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
// react-native-svg draws no accessibility nodes: the stub keeps each shape as a plain element with its id, so the tests read ids, labels and text (ADR-011 rule 4: only Svg, Path, Rect, G, Text and Circle are used)
vi.mock('react-native-svg', async () => (await import('./helpers/svg-stub-s5b7.tsx')).svgStub);
const { PointDetails } = await import('../src/trends/PointDetails.tsx');

const render = (el: React.ReactElement, locale = 'en-IN') => renderToString(<I18nextProvider i18n={createI18n({ locale }).instance}>{el}</I18nextProvider>);
const noop = () => {};

let n = 0;
const row = (o: Partial<ChartRow> = {}): ChartRow => ({
  id: `v-${String(++n).padStart(3, '0')}`, profile_id: 'p-1', document_id: 'd-1', page_no: 1, marker_code: 'LDL_C', value_normalised: 142, unit_normalised: 'mg/dL', value_original: '142', unit_original: 'mg/dL',
  ref_low: null, ref_high: 100, ref_range_text: '< 100', flag: 'H', taken_on: '2026-06-14', verification_status: 'confirmed', source_deleted: false, ...o,
});

const card = (rows: Partial<ChartRow>, extra: Record<string, unknown> = {}) => {
  const s = buildSeries([row(rows)])[0]!;
  const p = s.points[0]!;
  return { point: p, markerName: 'LDL cholesterol', valueText: Number.isInteger(p.value) ? String(p.value) : String(Math.round(p.value)), unit: p.unit, lab: 'Sample Path Labs', docDate: '14 Jun 2026', reported: null as null | { text: string; unit: string; printedRange: string | null }, rangeText: p.band?.high != null && p.band.low == null ? `Report range under ${p.band.high} mg/dL` : null, ...extra };
};
const details = (cards: ReturnType<typeof card>[], o: Record<string, unknown> = {}) => render(<PointDetails cards={cards} online onClose={noop} onSee={noop} {...o} />);

describe('STORY-094 AC2 "Reported as <value> <unit>" in the details, only when the unit differed', () => {
  const conv = card({ id: 'c-1', value_normalised: 143.079, value_original: '3.7', unit_original: 'mmol/L', ref_high: 2.6, ref_range_text: '< 2.6' }, { valueText: '143', reported: { text: '3.7', unit: 'mmol/L', printedRange: 'under 2.6 mmol/L' }, rangeText: 'Report range under 2.6 mmol/L as printed, about 100 mg/dL' });
  const same = card({ id: 's-1' });
  it('STORY-094 AC2 a converted value shows the display value and unit, and the original beside it, unchanged', () => {
    const html = details([conv]);
    expect(text(byId(html, 'trend-detail-value-c-1'))).toMatch(/^143\s*mg\/dL$/);
    expect(text(byId(html, 'trend-detail-reported-c-1'))).toContain('Reported as 3.7 mmol/L');
  });
  it('STORY-094 AC2 the printed range is in the same card, in its own unit', () => {
    expect(text(byId(details([conv]), 'trend-detail-reported-c-1'))).toContain('Printed: under 2.6 mmol/L');
  });
  it('STORY-094 AC2 (clinical M3) the range is shown as printed, then "about" our figure with the significant figures of the printed bound: never "under 101"', () => {
    const html = details([conv]);
    expect(text(byId(html, 'trend-detail-range-c-1'))).toBe('Report range under 2.6 mmol/L as printed, about 100 mg/dL');
    expect(text(byId(html, 'trend-detail-range-c-1'))).toMatch(/^Report range under 2\.6 mmol\/L as printed, about 100 mg\/dL$/);
    expect(pageText(html)).not.toMatch(/under 101/);
  });
  it('STORY-094 AC2 a value reported in the display unit has no "Reported as" line at all', () => {
    const html = details([same]);
    expect(byId(html, 'trend-detail-reported-s-1')).toBeNull();
    expect(pageText(html)).not.toMatch(/Reported as/);
  });
  it('STORY-094 AC2 a stack of one converted and one plain value: only the converted card has the line', () => {
    const html = details([conv, same]);
    expect(byId(html, 'trend-detail-reported-c-1')).not.toBeNull(); expect(byId(html, 'trend-detail-reported-s-1')).toBeNull();
  });
  it('STORY-094 AC2 "Reported as" is not in the point sentence a screen reader gets for the marker (it is in the details and the tooltip)', () => {
    expect(pointSentence(conv.point, { valueText: '143', unitWords: 'milligrams per decilitre' })).not.toMatch(/reported as|mmol/i);
  });
  it('STORY-094 AC2 the original value is shown as stored, never rounded or reformatted ("3.70" stays "3.70")', () => {
    const c2 = card({ id: 'c-2', value_original: '3.70', unit_original: 'mmol/L' }, { reported: { text: '3.70', unit: 'mmol/L', printedRange: null } });
    const html = details([c2]);
    expect(text(byId(html, 'trend-detail-reported-c-2'))).toContain('Reported as 3.70 mmol/L');
    expect(text(byId(html, 'trend-detail-reported-c-2'))).not.toContain('Printed');
  });
});
