// STORY-107 AC7 as changed on 2 January 2027 (clinical specialist and team lead), web: in the look the Trends list has no range in numbers; its limits are the lines of the small chart, a screen reader hears it, and it
// stands on the page of the test. Calm prints it. Drawn to text. Synthetic values only.
import { renderToStaticMarkup } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import type { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { buildSeries, type ChartRow } from '@fhr/core';
import { LaptopTest } from '../src/trends/LaptopTest.tsx';
import { LaptopTrends } from '../src/trends/LaptopTrends.tsx';
import { TestList } from '../src/trends/TrendsTab.tsx';

const i18n = createI18n({ locale: 'en-IN' });
const draw = (el: ReactElement) => renderToStaticMarkup(<I18nextProvider i18n={i18n.instance}>{el}</I18nextProvider>);
const clean = (s: string) => s.replaceAll('&lt;', '<').replace(/[\u200b\u2060]/g, '').replace(/\s+/g, ' ').trim();
const text = (html: string) => clean(html.replace(/<[^>]+>/g, ' '));
const noop = () => {};
const row = (id: string, on: string, value: string, o: Partial<ChartRow> = {}): ChartRow => ({
  id, profile_id: 'p', document_id: `doc-${id}`, page_no: 1, marker_code: 'LDL_C', value_normalised: Number(value), unit_normalised: 'mg/dL', value_original: value, unit_original: 'mg/dL',
  ref_low: null, ref_high: 100, ref_range_text: '< 100', flag: null, taken_on: on, verification_status: 'confirmed', source_deleted: false, ...o,
});
const TWO = [row('a', '2025-06-15', '90'), row('b', '2026-03-14', '141')];
const list = (rows: ChartRow[]) => draw(<LaptopTrends series={buildSeries(rows)} rows={rows} onOpenTest={noop} onOpenPreset={noop} />);
const spoken = (html: string) => clean(/data-testid="trends-row-LDL_C"[^>]*aria-label="([^"]*)"|aria-label="([^"]*)"[^>]*data-testid="trends-row-LDL_C"/.exec(html)!.slice(1).find((x) => x !== undefined)!);
const limits = (html: string) => html.match(/class="look-chart__limit"/g) ?? [];

describe('STORY-107 AC7 the range in the Trends list (web)', () => {
  it('STORY-107 AC7 Standard: no range in numbers on the row; a screen reader hears it', () => {
    expect(list(TWO)).not.toContain('trends-row-range-LDL_C'); expect(text(list(TWO))).not.toMatch(/range|under|\b100\b/i);
    expect(spoken(list(TWO))).toContain('Report range under 100 mg/dL');
  });
  it.each([['one limit', {}, 1], ['two limits', { ref_low: 70, ref_range_text: '70 - 100' }, 2]] as const)('STORY-107 AC7 Standard: %s: the small chart draws each limit as a line', (_n, o, lines) => {
    expect(limits(list(TWO.map((r) => ({ ...r, ...o }))))).toHaveLength(lines);
  });
  it('STORY-107 AC7 no range printed: the row says so, seen and heard, and has no line', () => {
    const html = list([row('b', '2026-03-14', '141', { ref_high: null, ref_range_text: null })]);
    expect(text(html)).toContain('No range on report'); expect(spoken(html)).toContain('No range on report'); expect(limits(html)).toEqual([]);
  });
  it('STORY-107 AC7 printed words that are not limits stay on the row as printed, seen and heard', () => {
    const html = list([row('b', '2026-03-14', '141', { ref_high: null, ref_range_text: 'Desirable < 200' })]);
    expect(text(html)).toContain('Report range Desirable < 200'); expect(spoken(html)).toContain('Report range Desirable < 200');
  });
  it('STORY-107 AC7 Calm: the range stands on the row in numbers', () => {
    expect(text(draw(<TestList series={buildSeries(TWO)} rows={TWO} query="" calm onOpenTest={noop} />))).toContain('Report range under 100 mg/dL');
  });
});

describe('STORY-107 AC7 the range on the page of one test (web)', () => {
  it('STORY-107 AC7 the newest result has its range in numbers, and an older one its own only where it is another', () => {
    const rows = [row('x', '2022-06-15', '122', { ref_high: 130, ref_range_text: '< 130' }), ...TWO];
    const html = draw(<LaptopTest name="LDL cholesterol" series={buildSeries(rows)[0]!} rows={rows} corrected={new Set()} typed={new Set()} onOpenReport={noop} />);
    const part = (id: string) => text(html.slice(html.indexOf(`<li data-testid="trend-result-${id}"`)).split('</li>')[0]!);
    expect(text(html.slice(html.indexOf('data-testid="trend-latest-status"')).split('</p>')[0]!)).toContain('under 100');
    expect(part('x')).toContain('under 130'); expect(part('a')).not.toMatch(/under|\b100\b|report range/i);
  });
});
