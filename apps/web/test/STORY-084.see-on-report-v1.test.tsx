// STORY-084 AC2 and NAVIGATION 11.1 ("No button leads nowhere"), owner decision OD-026: the report page behind "See on report" (S5-B10) is v1.1, so in v1 no host passes `onSee` and nothing is drawn for it.
// Rendered with react-dom/server; synthetic values only.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { buildSeries, type ChartRow } from '@fhr/core';
import { createI18n } from '@fhr/i18n';
import { PointDetails } from '../src/trends/PointDetails.tsx';
import { TrendChart } from '../src/trends/TrendChart.tsx';
import { all, byId, pageText, text } from './helpers/html.ts';

const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>);
const noop = () => {};
const row = (id: string, o: Partial<ChartRow> = {}): ChartRow => ({
  id, profile_id: 'p-1', document_id: 'd-1', page_no: 1, marker_code: 'LDL_C', value_normalised: 142, unit_normalised: 'mg/dL', value_original: '142', unit_original: 'mg/dL',
  ref_low: null, ref_high: 100, ref_range_text: '< 100', flag: 'H', taken_on: '2026-06-14', verification_status: 'confirmed', source_deleted: false, ...o,
});
const live = [row('a-live')];
const mixed = [row('a-live'), row('a-del', { taken_on: '2025-06-14', source_deleted: true, document_id: null })];

const table = (rows: ChartRow[], o: Record<string, unknown> = {}) => render(
  <TrendChart n={1} personName={null} series={buildSeries(rows)} names={{ LDL_C: 'LDL cholesterol' }} valueTexts={{}} unitWords={{}} selected="LDL_C" view="table" scale="standard" width={720}
    onSelect={noop} onOpen={noop} onToggleView={noop} {...o} />,
);
const headers = (html: string) => all(html, (e) => e.tag === 'th').length;
const details = (rows: ChartRow[], o: Record<string, unknown> = {}) => {
  const point = buildSeries(rows)[0]!.points[0]!;
  return render(<PointDetails cards={[{ point, markerName: 'LDL cholesterol', valueText: '142', unit: 'mg/dL', lab: null, docDate: null, reported: null, rangeText: null }]} online onClose={noop} {...o} />);
};

describe('STORY-084 v1 has no "See on report" (OD-026): a button is drawn only when something opens', () => {
  it('STORY-084 point details without onSee: no button and no words', () => {
    const html = details(live);
    expect(byId(html, 'trend-see-a-live')).toBeNull();
    expect(pageText(html)).not.toMatch(/see on report/i);
  });
  it('STORY-084 point details with onSee: the button is there', () => {
    expect(byId(details(live, { onSee: noop }), 'trend-see-a-live')).not.toBeNull();
  });
  it('STORY-084 list without onSee and no deleted source: no button and no empty "Source" column', () => {
    const html = table(live);
    expect(byId(html, 'trend-row-see-a-live')).toBeNull();
    expect(text(byId(html, 'trend-table-1'))).not.toMatch(/see on report|source/i);
    expect(headers(html)).toBe(5);
  });
  it('STORY-084 AC1 list without onSee with a deleted source: the column stays and says "Source deleted" for that row only', () => {
    const html = table(mixed);
    expect(headers(html)).toBe(6);
    expect(byId(html, 'trend-table-source-a-del-chip-sourceDeleted')).not.toBeNull();
    expect(byId(html, 'trend-row-see-a-live')).toBeNull();
    expect(pageText(html)).not.toMatch(/see on report/i);
  });
  it('STORY-084 list with onSee: the column and the button are there', () => {
    const html = table(live, { onSee: noop });
    expect(headers(html)).toBe(6);
    expect(byId(html, 'trend-row-see-a-live')).not.toBeNull();
  });
});
