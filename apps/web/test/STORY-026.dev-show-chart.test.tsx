// STORY-026 AC-8 (design ruling, design-manager 23 Dec 2026 section 11, finding 3): in the list view the button says how to get the chart back, and is not a pressed toggle. Synthetic data only.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { buildSeries, type ChartRow } from '@fhr/core';
import { createI18n } from '@fhr/i18n';
import { TrendChart } from '../src/trends/TrendChart.tsx';
import { byId, text } from './helpers/html.ts';


const row: ChartRow = { id: 'v-1', profile_id: 'p-1', document_id: 'd-1', page_no: 1, marker_code: 'LDL_C', value_normalised: 142, unit_normalised: 'mg/dL', value_original: '142', unit_original: 'mg/dL', ref_low: null, ref_high: 100, ref_range_text: '< 100', flag: 'H', taken_on: '2026-06-14', verification_status: 'confirmed', source_deleted: false };
const noop = () => {};
const toggle = (view: 'chart' | 'table', scale: 'standard' | 'calm') => byId(renderToString(
  <I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>
    <TrendChart n={1} personName={null} series={buildSeries([row])} names={{ LDL_C: 'LDL cholesterol' }} valueTexts={{ 'v-1': '142' }} unitWords={{ 'mg/dL': 'milligrams per decilitre' }} selected="LDL_C" view={view} scale={scale} width={360} onSelect={noop} onOpen={noop} onToggleView={noop} />
  </I18nextProvider>,
), 'trend-list-toggle-1')!;

describe('STORY-026 AC-8 the button under the list view', () => {
  for (const [scale, list, chart] of [['standard', 'Show chart', 'Show as list'], ['calm', 'Show the chart', 'Show as a list']] as const) {
    it(`STORY-026 AC-8 ${scale}: "${list}" while the list shows, without a pressed state; "${chart}" while the chart shows`, () => {
      const inList = toggle('table', scale);
      expect(text(inList).trim()).toBe(list);
      expect(inList.attrs['aria-pressed']).toBeUndefined();
      expect(inList.attrs['aria-selected']).toBeUndefined();
      expect(text(toggle('chart', scale)).trim()).toBe(chart);
    });
  }
});
