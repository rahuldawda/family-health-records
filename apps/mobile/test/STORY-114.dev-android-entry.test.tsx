// STORY-114 AC1, AC9, AC15, Android: the ways into a correction, the "Corrected" mark, and the line on how to have a report removed. Made-up values only.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { buildSeries, type ChartRow, type ReportScreenData, type Series } from '@fhr/core';
import { createI18n } from '@fhr/i18n';
import { all, byId, text } from './helpers/html.ts';

vi.mock('react-native', async () => (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
vi.mock('react-native-svg', async () => (await import('./helpers/svg-stub-s5b7.tsx')).svgStub);
const { TrendChart } = await import('../src/trends/TrendChart.tsx');
const { ReportScreen } = await import('../src/reports/ReportScreen.tsx');

const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>);
const noop = () => {};
const rows: ChartRow[] = [{ id: 'v-1', profile_id: 'p-1', document_id: 'd-1', page_no: 1, marker_code: 'LDL_C', value_normalised: 142, unit_normalised: 'mg/dL', value_original: '142', unit_original: 'mg/dL', ref_low: null, ref_high: 100, ref_range_text: '< 100', flag: 'H', taken_on: '2026-06-14', verification_status: 'confirmed', source_deleted: false }];
const series: Series[] = buildSeries(rows);
const marked: Series[] = series.map((s) => ({ ...s, points: s.points.map((p) => ({ ...p, corrected: true })) }));
const chart = (o: Record<string, unknown> = {}, list = series) => render(<TrendChart n={1} personName="Asha" series={list} names={{ LDL_C: 'LDL cholesterol' }} valueTexts={{ 'v-1': '142' }} unitWords={{ 'mg/dL': 'milligrams per decilitre' }} selected="LDL_C" view="table" scale="standard" width={320} onSelect={noop} onOpen={noop} onToggleView={noop} {...o} />);

describe('STORY-114 AC1 the row of the list', () => {
  it('STORY-114 AC1 a person who may correct has a button on the row, named by test, value and date', () => {
    const b = byId(chart({ onCorrect: noop }), 'trend-row-change-v-1');
    expect(b?.attrs['aria-label']).toBe('Correct LDL cholesterol, 142 mg/dL, 14 Jun 2026');
  });
  it('STORY-114 AC1 a person who may not has none', () => {
    expect(all(chart(), (e) => /^trend-row-change-/.test(e.attrs['data-testid'] ?? ''))).toHaveLength(0);
  });
  it('STORY-114 AC1 without a connection it is off and says why', () => {
    expect(text(byId(chart({ onCorrect: noop, online: false }), 'trend-row-v-1'))).toContain('Needs a connection');
  });
});

describe('STORY-114 AC9 the "Corrected" mark', () => {
  it('STORY-114 AC9 a corrected value says so on its row, for every role', () => {
    expect(text(byId(chart({}, marked), 'trend-table-corrected-v-1'))).toContain('Corrected');
    expect(all(chart(), (e) => e.attrs['data-testid'] === 'trend-table-corrected-v-1')).toHaveLength(0);
  });
});

describe('STORY-114 AC15 the report page', () => {
  const report: ReportScreenData = { id: 'd-1', profileId: 'p-1', personName: 'Asha', type: 'lab_report', documentDate: '2026-06-14', addedOn: '2026-06-15', adder: { kind: 'you' }, lab: null, doctor: null, labels: [], handwritten: false, pages: 1, removedPages: 0, values: [], photo: false } as unknown as ReportScreenData;
  const page = (mayChange: boolean, status?: 'loading' | 'gone') => render(<ReportScreen report={report} mayChange={mayChange} status={status} onBack={noop} onRetry={noop} />);
  const has = (html: string) => all(html, (e) => e.attrs['data-testid'] === 'report-remove-ask').length === 1;
  it('STORY-114 AC15 says whom to ask to those who may change the report, and to nobody else', () => {
    expect(has(page(true))).toBe(true);
    expect(has(page(false))).toBe(false);
    expect(has(page(true, 'loading'))).toBe(false);
    expect(has(page(true, 'gone'))).toBe(false);
  });
});
