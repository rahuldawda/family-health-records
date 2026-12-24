// STORY-028 AC-1 and STORY-026 (docs/clinical/range-scale-mismatch.md): on Home and Trends a printed range that the parser does not read as limits, with no printed H or L,
// shows and speaks no status, draws no range line and shows the printed words, as the report page does (Android). Synthetic values only.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { buildSeries, cardForRow, type ChartRow } from '@fhr/core';
import { createI18n } from '@fhr/i18n';
import { all, byId, pageText, text } from './helpers/html.ts';
import { val } from './helpers/summary-fixtures.ts';

vi.mock('react-native', async () => (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
vi.mock('react-native-svg', async () => (await import('./helpers/svg-stub-s5b7.tsx')).svgStub);
const { SummaryCardView } = await import('../src/summary/SummaryCard.tsx');
const { PointDetails } = await import('../src/trends/PointDetails.tsx');
const { TrendChart } = await import('../src/trends/TrendChart.tsx');
const { TrendsTab } = await import('../src/trends/TrendsTab.tsx');

const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>);
const noop = () => {};
const flat = (s: string) => s.replace(/[\u200b\u2060]/g, '').replace(/\s+/g, ' ').trim();
const WORDS = 'Desirable < 200';
const SHOWN = 'Report range Desirable < 200';
const row = (o: Partial<ChartRow> = {}): ChartRow => ({ ...val('LDL_C', '182', '2026-03-12', { flag: null, ref_low: null, ref_high: null, ref_range_text: WORDS }), id: 'a', ...o });
const none = (html: string) => { expect(flat(pageText(html))).not.toContain('No range on report'); expect(all(html, (e) => (e.attrs['aria-label'] ?? '').includes('No range on report'))).toEqual([]); };
const card = (r: ChartRow, look: 'standard' | 'calm') => render(<SummaryCardView card={cardForRow(r)!} look={look} onOpen={noop} />);
const list = (r: ChartRow) => render(<TrendsTab {...({ calm: false, series: buildSeries([r]), rows: [r], query: '', onQuery: noop, onOpenTest: noop, onOpenPreset: noop, onMore: noop, emptyKind: 'none' } as Parameters<typeof TrendsTab>[0])} />);
const chart = (r: ChartRow, view: 'chart' | 'table') => render(<TrendChart n={1} personName={null} series={buildSeries([r])} names={{ LDL_C: 'LDL cholesterol' }} valueTexts={{ a: '182' }} unitWords={{ 'mg/dL': 'milligrams per decilitre' }}
  selected="LDL_C" view={view} scale="standard" width={720} onSelect={noop} onOpen={noop} onToggleView={noop} />);
const details = (r: ChartRow) => render(<PointDetails cards={[{ point: buildSeries([r])[0]!.points[0]!, markerName: 'LDL cholesterol', valueText: '182', unit: 'mg/dL', lab: null, docDate: null, reported: null, rangeText: SHOWN }]} online onClose={noop} />);

describe('STORY-028 Home card (Android)', () => {
  it.each(['standard', 'calm'] as const)('STORY-028 AC-1 %s: no status chip, no spoken status, no range line, the printed words', (look) => {
    const html = card(row(), look);
    expect(byId(html, 'summary-status-LDL_C')).toBeNull();
    expect(byId(html, 'summary-rangeline-LDL_C')).toBeNull();
    expect(flat(text(byId(html, 'summary-range-LDL_C')))).toBe(SHOWN);
    none(html);
  });
  it('STORY-028 a value whose report was removed still says "Source deleted"', () => {
    const html = card(row({ source_deleted: true, document_id: null }), 'standard');
    expect(flat(text(byId(html, 'summary-chip-LDL_C-chip-sourceDeleted')))).toBe('Source deleted');
  });
  it('STORY-028 a printed H wins', () => {
    expect(flat(text(byId(card(row({ flag: 'H' }), 'standard'), 'summary-status-LDL_C')))).toContain('High');
  });
  it('STORY-028 control: no range printed says "No range on report"', () => {
    const html = card(row({ ref_range_text: null }), 'standard');
    expect(flat(text(byId(html, 'summary-status-LDL_C')))).toContain('No range on report');
    expect(byId(html, 'summary-range-LDL_C')).toBeNull();
  });
});

describe('STORY-026 Trends (Android)', () => {
  it('STORY-026 the list row: no status pill, no line, the printed words', () => {
    const html = list(row());
    expect(byId(html, 'trends-row-status-LDL_C')).toBeNull();
    expect(byId(html, 'trends-row-rangeline-LDL_C')).toBeNull();
    expect(flat(text(byId(html, 'trends-row-range-LDL_C')))).toBe(SHOWN);
    none(html);
  });
  it('STORY-026 an unverified row keeps only "Unverified"', () => {
    const html = list(row({ verification_status: 'auto_accepted' }));
    expect(flat(text(byId(html, 'trends-row-status-LDL_C')))).toBe('Unverified');
  });
  it('STORY-026 the table: no status, the words under the range column', () => {
    const html = chart(row(), 'table');
    expect(byId(html, 'trend-table-status-a')).toBeNull();
    expect(flat(text(byId(html, 'trend-row-a')))).toContain(WORDS);
    expect(byId(html, 'trend-row-a')!.attrs['aria-label']).toBe(`12 Mar 2026, 182 milligrams per decilitre, report range ${WORDS}`);
    expect(flat(text(byId(html, 'trend-row-a')))).not.toContain('No range on report');
  });
  it('STORY-026 the chart: the summary and the point say no status; the band label says the words; no words beside the diamond; the key is unchanged', () => {
    const html = chart(row(), 'chart');
    expect(flat(text(byId(html, 'trend-summary-1')))).toBe('LDL cholesterol: 1 result, latest 182 mg/dL');
    expect(byId(html, 'trend-point-a')!.attrs['aria-label']).toBe(`12 Mar 2026, 182 milligrams per decilitre, report range ${WORDS}`);
    expect(flat(text(byId(html, 'trend-band-1')))).toBe(`LDL cholesterol: report range ${WORDS}`);
    expect(byId(html, 'trend-point-a')).not.toBeNull();
    expect(byId(html, 'trend-norange-a')).toBeNull();
    // the key stays (its wording is the owner's); it is the one place left on the page that says these words
    expect(flat(pageText(html)).split('No range on report')).toHaveLength(2);
    expect(all(html, (e) => (e.attrs['aria-label'] ?? '').includes('No range on report'))).toEqual([]);
    expect(flat(text(byId(html, 'trend-key-1')))).toContain('Diamond: No range on report');
  });
  it('STORY-026 one chart, two diamonds: only the point with no range printed has the words beside it', () => {
    const rows = [row(), row({ id: 'b', taken_on: '2025-03-12', ref_range_text: null })];
    const html = render(<TrendChart n={1} personName={null} series={buildSeries(rows)} names={{ LDL_C: 'LDL cholesterol' }} valueTexts={{ a: '182', b: '182' }} unitWords={{ 'mg/dL': 'milligrams per decilitre' }}
      selected="LDL_C" view="chart" scale="standard" width={720} onSelect={noop} onOpen={noop} onToggleView={noop} />);
    expect(byId(html, 'trend-norange-a')).toBeNull();
    expect(byId(html, 'trend-norange-b')).not.toBeNull();
    expect(byId(html, 'trend-point-a')!.attrs['aria-label']).not.toContain('No range on report');
    expect(byId(html, 'trend-point-b')!.attrs['aria-label']).toContain('No range on report');
  });
  it('STORY-026 the point details: no status, the words', () => {
    const html = details(row());
    expect(byId(html, 'trend-detail-status-a')).toBeNull();
    expect(flat(text(byId(html, 'trend-detail-range-a')))).toBe(SHOWN);
    none(html);
  });
});
