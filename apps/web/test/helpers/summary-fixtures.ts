// S5-B8 test helper (qa-lead): summaries for the component tests, built with the real `buildSummary` from synthetic chart rows. Identical copy in apps/mobile/test/helpers/summary-fixtures.ts.
// Only invented values. The key list and the caps are read from the config (never typed).
import { buildSummary, summaryConfig, type ChartRow, type Summary, type SummaryView } from '@fhr/core';

let n = 0;
export const row = (o: Partial<ChartRow> = {}): ChartRow => ({
  id: `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`, profile_id: 'p-1', document_id: 'd-1', page_no: 1, marker_code: 'LDL_C', value_normalised: 130, unit_normalised: 'mg/dL',
  value_original: '130', unit_original: 'mg/dL', ref_low: null, ref_high: 100, ref_range_text: '< 100', flag: 'H', taken_on: '2026-06-14', verification_status: 'confirmed', source_deleted: false, ...o,
});
export const val = (code: string, text: string, date: string, o: Partial<ChartRow> & { unit?: string } = {}): ChartRow => {
  const { unit = 'mg/dL', ...rest } = o;
  return row({ marker_code: code, value_original: text, value_normalised: Number(text), unit_original: unit, unit_normalised: unit, taken_on: date, ...rest });
};
export const high = (code: string, text: string, date: string, unit = 'mg/dL', o: Partial<ChartRow> = {}): ChartRow => val(code, text, date, { unit, flag: 'H', ref_low: null, ref_high: Number(text) - 1, ref_range_text: `< ${Number(text) - 1}`, ...o });
export const lowv = (code: string, text: string, date: string, unit = 'mg/dL'): ChartRow => val(code, text, date, { unit, flag: 'L', ref_low: Number(text) + 1, ref_high: null, ref_range_text: `> ${Number(text) + 1}` });
export const fine = (code: string, text: string, date: string, unit = 'mg/dL', o: Partial<ChartRow> = {}): ChartRow => val(code, text, date, { unit, flag: null, ref_low: Number(text) - 5, ref_high: Number(text) + 5, ref_range_text: `${Number(text) - 5} - ${Number(text) + 5}`, ...o });
export const noRange = (code: string, text: string, date: string, unit = 'mg/dL'): ChartRow => val(code, text, date, { unit, flag: null, ref_low: null, ref_high: null, ref_range_text: null });

export const config = summaryConfig;
export const summaryOf = (rows: ChartRow[], extra: { pendingElsewhere?: number } = {}): Summary => buildSummary(rows, { keyMarkers: config.keyMarkers, caps: config.caps, ...extra });
export const content = (rows: ChartRow[], extra: { pendingElsewhere?: number } = {}): SummaryView => ({ kind: 'content', summary: summaryOf(rows, extra) });

/** Numeric core markers that are not key markers (potassium and the like), by canonical unit: [code, unit]. Fixed here only as a pair that exists in the dictionary; the key list is never typed. */
export const NON_KEY = ['K', 'NA', 'CL', 'RBC', 'WBC', 'PLT', 'HCT', 'MCV'] as const;
export const nonKeyCodes = (count: number): string[] => NON_KEY.filter((c) => !config.keyMarkers.includes(c)).slice(0, count);
export const UNITS: Record<string, string> = { K: 'mmol/L', NA: 'mmol/L', CL: 'mmol/L', RBC: 'million/uL', WBC: '/uL', PLT: '/uL', HCT: '%', MCV: 'fL' };
