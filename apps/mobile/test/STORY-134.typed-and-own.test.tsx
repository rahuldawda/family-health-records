// STORY-134, Android: "Typed by hand" and own names, on the report, the chart and the correction; and the way into "Add a missing value". Made-up values.
import { describe, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { buildSeries, findSeries, listReportValues, rowsById, seriesInfo, testGroups, type ChartRow, type ReviewValue } from '@fhr/core';
import { createI18n } from '@fhr/i18n';
import { by, elements, pageText } from './helpers/recording-rn.tsx';

vi.mock('react-native', async () => {
  const { recordingReactNative } = await import('./helpers/recording-rn.tsx');
  return new Proxy(recordingReactNative, { get: (t, k: string) => (k === 'useWindowDimensions' ? () => ({ width: 412, height: 915, scale: 1, fontScale: 1 }) : Reflect.get(t, k)) });
});
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/recording-rn.tsx')).safeAreaStub);
vi.mock('react-native-svg', () => ({ default: () => null, Svg: () => null, Path: () => null, Circle: () => null, Line: () => null, Rect: () => null, G: () => null, Text: () => null, Polyline: () => null, Defs: () => null, ClipPath: () => null }));

const { ReportValues } = await import('../src/reports/ReportValues.tsx');
const { LookTest } = await import('../src/trends/LookTest.tsx');
const { PointDetails } = await import('../src/trends/PointDetails.tsx');
const { TestList } = await import('../src/trends/TrendsTab.tsx');
const { AppearanceProvider } = await import('../src/appearance.tsx');
const { ScaleProvider } = await import('../src/kit.tsx');
const { LookSizes } = await import('../src/regular-sizes.tsx');
const i18n = createI18n({ locale: 'en-IN' }).instance;
const html = (el: React.ReactElement, calm = false) => renderToString(<I18nextProvider i18n={i18n}><AppearanceProvider><LookSizes calm={calm}><ScaleProvider scale={calm ? 'calm' : 'standard'}>{el}</ScaleProvider></LookSizes></AppearanceProvider></I18nextProvider>);
const nothing = () => {};

const val = (id: string, o: Partial<ReviewValue> = {}): ReviewValue => ({
  id, documentId: 'd1', profileId: 'p1', pageNo: 1, bbox: null, rawText: 'EXAMPLE PROTEIN 2.1 mg/dL', markerCode: null, ownTestName: 'Example protein', printedName: 'EXAMPLE PROTEIN', printedSample: 'blood', version: 1,
  valueOriginal: '2.1', unitOriginal: 'mg/dL', valueNormalised: null, unitNormalised: null, refRangeText: '1.6 - 2.6', refLow: 1.6, refHigh: 2.6, flag: null, origin: 'parser', status: 'confirmed', ...o,
} as ReviewValue);
const row = (id: string, taken: string, value: string): ChartRow => ({ id, profile_id: 'p1', document_id: 'd1', page_no: 1, marker_code: null, own_test_name: 'Example protein', printed_sample: 'blood', value_normalised: Number(value), value_original: value, unit_normalised: 'mg/dL', unit_original: 'mg/dL', ref_low: 1.6, ref_high: 2.6, ref_range_text: '1.6 - 2.6', taken_on: taken, verification_status: 'confirmed', flag: null, source_deleted: false } as unknown as ChartRow);
const ROWS = [row('a1', '2026-06-14', '2.0'), row('a2', '2026-12-12', '2.1')];

describe('STORY-134 (STORY-127 AC11) a value a person typed in says so', () => {
  it.each([['Standard', false], ['Calm', true]] as const)('STORY-134 %s: on the report, on that value only', (_n, calm) => {
    const values = listReportValues([val('v1'), val('v2', { origin: 'manual' })]);
    const h = html(<ReportValues status="ready" values={values} date={null} inTrash={false} onSee={nothing} onRetry={nothing} />, calm);
    expect(by(h, 'report-value-status-v2-chip-typed')).toBeDefined(); expect(pageText(h).split('Typed by hand')).toHaveLength(2); expect(by(h, 'report-value-typed-v1')).toBeUndefined();
    if (!calm) expect(by(h, 'report-value-v2')!.props.accessibilityLabel).toContain('Typed by hand');
  });
  it('STORY-134 on the results of a test, seen and heard, and in the details of a result', () => {
    const s = buildSeries(ROWS)[0]!; const typed = { ...s, points: s.points.map((p) => (p.id === 'a2' ? { ...p, typed: true } : p)) };
    const byId = rowsById(ROWS);
    const h = html(<LookTest series={typed} info={seriesInfo(s, byId)} rows={byId} onOpen={nothing} />);
    expect(by(h, 'trend-latest-status-chip-typed')).toBeDefined(); expect(by(h, 'trend-latest')!.props.accessibilityLabel).toMatch(/Typed by hand$/); expect(by(h, 'trend-row-a1')!.props.accessibilityLabel).not.toContain('Typed by hand');
    const point = typed.points.find((p) => p.id === 'a2')!;
    const d = html(<PointDetails online onClose={nothing} cards={[{ point, markerName: 'Example protein', valueText: '2.1', unit: 'mg/dL', lab: null, docDate: null, reported: null, rangeText: null }]} />);
    expect(by(d, 'trend-detail-status-a2-chip-typed')).toBeDefined();
  });
});

describe('STORY-134 (STORY-127 AC12) the name on the paper stands for a test that is not in the list', () => {
  it('STORY-134 in the list of Trends; and its chart is found by any of its values, so it stays open when an older report is added', () => {
    const series = buildSeries(ROWS); const e = testGroups(series, '').flatMap((g) => g.tests)[0]!;
    const h = html(<TestList series={series} rows={ROWS} query="" calm={false} onOpenTest={nothing} />);
    expect(elements(h).some((x) => x.text === 'Example protein')).toBe(true); expect(h).not.toContain('>own:');
    const older = buildSeries([row('a0', '2025-01-01', '1.9'), ...ROWS]);
    expect(older[0]!.markerCode).not.toBe(e.code); expect(findSeries(older, e.code)).toBe(older[0]);
  });
});
