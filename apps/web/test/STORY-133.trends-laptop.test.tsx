// STORY-133 (web): Trends and one test on a laptop in the new look. Drawn to text. Made-up values.
import { renderToStaticMarkup } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import type { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { buildSeries, type ChartRow } from '@fhr/core';
import { LaptopTest } from '../src/trends/LaptopTest.tsx';
import { LaptopTrends } from '../src/trends/LaptopTrends.tsx';

const i18n = createI18n({ locale: 'en-IN' });
const draw = (el: ReactElement) => renderToStaticMarkup(<I18nextProvider i18n={i18n.instance}>{el}</I18nextProvider>);
const text = (html: string) => html.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().replaceAll('&lt;', '<');
const noop = () => {};
const row = (id: string, marker_code: string, value: string, on: string, o: Partial<ChartRow> = {}): ChartRow => ({
  id, profile_id: 'p', document_id: `doc-${id}`, page_no: 1, marker_code, value_normalised: Number(value), unit_normalised: 'mg/dL', value_original: value, unit_original: 'mg/dL',
  ref_low: null, ref_high: 200, ref_range_text: '< 200', flag: null, taken_on: on, verification_status: 'confirmed', source_deleted: false, ...o,
});
const rows = [row('a', 'CHOL_TOTAL', '190', '2024-06-18', { ref_high: 220, ref_range_text: '< 220' }), row('b', 'CHOL_TOTAL', '230', '2025-12-09'), row('c', 'CHOL_TOTAL', '212', '2026-12-12', { verification_status: 'auto_accepted' }), row('d', 'TG', '146', '2026-06-14')];
const series = buildSeries(rows);

describe('STORY-133 Trends on a laptop (web)', () => {
  it('STORY-133 AC16 each test is one button: name, newest number, unit and state; older and unchecked ones say so', () => {
    const html = draw(<LaptopTrends series={series} rows={rows} onOpenTest={noop} onOpenPreset={noop} />);
    expect(text(html)).toBe('Cholesterol Total cholesterol 212 mg/dL High Unverified Triglycerides 146 mg/dL In range Older, 14 Jun 2026');
    expect(html).toContain('aria-label="Total cholesterol 212 mg/dL High Unverified, 212 milligrams per decilitre, Report range under 200 mg/dL, 3 results"');
    expect(html).toContain('data-testid="trends-preset-cholesterol"');
    expect(html.match(/data-hollow="true"/g)!.length).toBeGreaterThanOrEqual(2);
  });
  it('STORY-133 AC17 one test: the newest large with its range, and every result as a list, newest first; a date is the way to its report', () => {
    const html = draw(<LaptopTest name="Total cholesterol" series={series[0]!} rows={rows} corrected={new Set(['b'])} typed={new Set(['b'])} labs={new Map()} onOpenReport={noop} />);
    expect(text(html)).toMatch(/^212 mg\/dL High under 200 Unverified 12 Dec 2026 12 Dec 2026 212 High Unverified 9 Dec 2025 230 High Typed by hand, Corrected 18 Jun 2024 190 In range under 220$/);
    expect(html.match(/data-testid="trend-row-see-/g)).toHaveLength(3);
    expect(html).toContain('aria-label="Total cholesterol: 18 Jun 2024 190 In range, 9 Dec 2025 230 High, 12 Dec 2026 212 High Unverified"');
  });
  it('STORY-133 AC17 the lab of a report stands before the marks, and a converted result says what was printed; a result in its own unit does not', () => {
    const own = rows.map((r) => (r.id === series[0]!.points[0]!.id ? { ...r, value_original: '4.9', unit_original: 'mmol/L', ref_high: 5.2, ref_range_text: '< 5.2' } : r));
    const html = draw(<LaptopTest name="Total cholesterol" series={buildSeries(own)[0]!} rows={own} corrected={new Set(['b'])} typed={new Set()} labs={new Map(own.map((r) => [r.document_id!, 'Example Lab']))} onOpenReport={noop} />);
    expect(html.match(/data-testid="trend-row-lab-/g)).toHaveLength(3); expect(text(html)).toMatch(/Example Lab ?, Corrected/);
    expect(html.match(/data-testid="trend-row-reported-/g)).toHaveLength(1); expect(text(html)).toContain('Reported as 4.9 mmol/L');
  });
  it('STORY-133 AC17 a result with a sign is in the list as printed, said in words, and is not drawn; a deleted report has no way to it', () => {
    const all = [...rows, row('e', 'CHOL_TOTAL', '<50', '2026-12-20', { value_normalised: null }), row('f', 'CHOL_TOTAL', '180', '2024-01-02', { source_deleted: true })];
    const html = draw(<LaptopTest name="Total cholesterol" series={buildSeries(all)[0]!} rows={all} corrected={new Set()} typed={new Set()} onOpenReport={noop} />);
    expect(text(html)).toContain('<50'); expect(html).toContain('under 50');
    expect(html.match(/data-testid="look-chart-point"/g)).toHaveLength(4);
    expect(html).not.toContain('trend-row-see-f'); expect(text(html)).toContain('Source deleted');
  });
});
