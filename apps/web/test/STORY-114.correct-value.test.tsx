// STORY-114 AC1, AC6, AC8: where "Correct" is, who has it, and the "Corrected" mark. The sheet itself is in e2e/web/STORY-114-correct-value.spec.ts. Made-up values.
import { renderToString } from 'react-dom/server';
import type { ReactNode } from 'react';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { buildSeries, type ChartRow } from '@fhr/core';
import { createI18n } from '@fhr/i18n';
import { TrendChart } from '../src/trends/TrendChart.tsx';
import { PointDetails, type DetailCard } from '../src/trends/PointDetails.tsx';
import { ReportValues } from '../src/reports/ReportValues.tsx';
import { RemoveLine } from '../src/corrections/RemoveLine.tsx';

const row: ChartRow = { id: 'v-1', profile_id: 'p-1', document_id: 'd-1', page_no: 1, marker_code: 'LDL_C', value_normalised: 142, unit_normalised: 'mg/dL', value_original: '142', unit_original: 'mg/dL', ref_low: null, ref_high: 100, ref_range_text: '< 100', flag: null, taken_on: '2026-06-14', verification_status: 'confirmed', source_deleted: false };
const noop = () => {};
const html = (node: ReactNode) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{node}</I18nextProvider>);
const series = buildSeries([row]);
const chart = (view: 'chart' | 'table', o: { corrected?: ReadonlySet<string>; onCorrect?: (id: string) => void; online?: boolean }) => html(
  <TrendChart n={1} personName={null} series={series} names={{ LDL_C: 'LDL cholesterol' }} valueTexts={{ 'v-1': '142' }} unitWords={{ 'mg/dL': 'milligrams per decilitre' }} selected="LDL_C" view={view} scale="standard" width={360} onSelect={noop} onOpen={noop} onToggleView={noop}
    {...o} correctLabel={() => 'Correct LDL cholesterol, 142 mg/dL, 14 Jun 2026'} />,
);
const card: DetailCard = { point: series[0]!.points[0]!, markerName: 'LDL cholesterol', valueText: '142', unit: 'mg/dL', lab: null, docDate: null, reported: null, rangeText: null, correctLabel: 'Correct LDL cholesterol, 142 mg/dL, 14 Jun 2026' };
const details = (o: { onCorrect?: (id: string) => void; online?: boolean; corrected?: boolean }) => html(<PointDetails cards={[{ ...card, corrected: o.corrected }]} online={o.online ?? true} panel onClose={noop} onCorrect={o.onCorrect} />);

describe('STORY-114 AC1, AC8 the button to correct', () => {
  it('STORY-114 the point details and each row of the list have it, named with the test, value and date', () => {
    for (const out of [details({ onCorrect: noop }), chart('table', { onCorrect: noop })]) {
      expect(out).toContain('aria-label="Correct LDL cholesterol, 142 mg/dL, 14 Jun 2026"');
      expect(out).toMatch(/data-testid="trend-(row-)?change-v-1"/);
    }
  });
  it('STORY-114 without the right to correct there is no button', () => {
    for (const out of [details({}), chart('table', {})]) expect(out).not.toMatch(/trend-(row-)?change-/);
  });
  it('STORY-114 offline the button is off and says "Needs a connection"', () => {
    expect(details({ onCorrect: noop, online: false })).toMatch(/aria-disabled="true"[^>]*>Correct<\/button><p[^>]*>Needs a connection/);
    expect(chart('table', { onCorrect: noop, online: false })).toMatch(/trend-row-change-v-1" aria-label="Correct LDL cholesterol, 142 mg\/dL, 14 Jun 2026" aria-disabled="true"[^>]*>Correct<\/button><span[^>]*>Needs a connection/);
  });
});

describe('STORY-114 AC6 the "Corrected" mark', () => {
  it('STORY-114 a corrected value has the chip in the details and the list, and its sentence says so', () => {
    expect(details({ corrected: true })).toContain('trend-detail-status-v-1-chip-corrected');
    const list = chart('table', { corrected: new Set(['v-1']) });
    expect(list).toContain('trend-table-status-v-1-chip-corrected');
    expect(list).toMatch(/aria-label="14 Jun 2026[^"]*, corrected"/);
    expect(chart('chart', { corrected: new Set(['v-1']) })).toMatch(/aria-label="14 Jun 2026[^"]*, corrected"/);
  });
  it('STORY-114 any other value has neither', () => {
    expect(details({})).not.toContain('chip-corrected');
    expect(chart('table', { corrected: new Set(['other']) })).not.toMatch(/chip-corrected|, corrected/);
  });
});

describe('STORY-114 AC1 the values of a report (DF-3)', () => {
  const listed = { id: 'v-1', name: 'LDL cholesterol', value: '142', unit: 'mg/dL', range: null, state: null, unverified: false, waiting: false, pageNo: 1, box: null };
  const list = (o: Partial<Parameters<typeof ReportValues>[0]>) => html(<ReportValues status="ready" values={[listed]} date="14 Jun 2026" inTrash={false} online calm={false} onSee={noop} onRetry={noop} {...o} />);
  it('STORY-114 each row has "Correct" for a person who may, under "See on report", and the mark when corrected', () => {
    const out = list({ onCorrect: noop, corrected: new Set(['v-1']) });
    expect(out).toContain('aria-label="Correct LDL cholesterol, 142 mg/dL, 14 Jun 2026"');
    expect(out.indexOf('report-value-see-v-1')).toBeLessThan(out.indexOf('report-value-change-v-1'));
    expect(out).toContain('report-value-status-v-1-chip-corrected');
  });
  it('STORY-114 nobody else, and no value still to check, has the button', () => {
    expect(list({})).not.toContain('report-value-change-');
    expect(list({ onCorrect: noop, values: [{ ...listed, waiting: true }] })).not.toContain('report-value-change-');
  });
});

describe('STORY-114 AC1 the line for a value', () => {
  it('STORY-114 is text with an unnamed icon: no button, no link', () => {
    const out = html(<RemoveLine />);
    expect(out).toContain('does not belong here, ask');
    expect(out).toContain('aria-hidden="true"');
    expect(out).not.toMatch(/<(button|a)\b/);
  });
});
