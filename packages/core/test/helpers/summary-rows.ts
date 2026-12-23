// S5-B8 test helper (qa-lead): chart rows (the columns of public.chart_values) for the summary tests, and an independent decimal oracle. Synthetic values only.
// Nothing here calls the code under test: the decimal oracle is a BigInt calculation, so a float artefact in the build cannot hide in the test.
import type { ChartRow } from '../../src/insights/series.ts';
import summaryConfig from '../../src/insights/summary-config.json' with { type: 'json' };
import { markerDictionary } from '../../src/markers/index.ts';

let n = 0;
/** One chart row. Defaults: a confirmed LDL_C of 130 mg/dL on 2026-01-01, printed range "< 100", flagged High. Every field can be overridden. */
export const row = (o: Partial<ChartRow> = {}): ChartRow => ({
  id: `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`, profile_id: 'p-1', document_id: 'd-1', page_no: 1, marker_code: 'LDL_C',
  value_normalised: 130, unit_normalised: 'mg/dL', value_original: '130', unit_original: 'mg/dL', ref_low: null, ref_high: 100, ref_range_text: '< 100', flag: 'H',
  taken_on: '2026-01-01', verification_status: 'confirmed', source_deleted: false, ...o,
});
/** A value of `code` (printed and stored alike, in `unit`), with a printed range and status of the caller's choosing. */
export const val = (code: string, text: string, date: string, o: Partial<ChartRow> & { unit?: string } = {}): ChartRow => {
  const { unit = 'mg/dL', ...rest } = o;
  return row({ marker_code: code, value_original: text, value_normalised: Number(text), unit_original: unit, unit_normalised: unit, taken_on: date, ...rest });
};
/** A High value (flag H) and an in-range value (no flag, range printed) of a marker, in the unit given. */
export const high = (code: string, text: string, date: string, unit = 'mg/dL'): ChartRow => val(code, text, date, { unit, flag: 'H', ref_low: null, ref_high: Number(text) - 1, ref_range_text: `< ${Number(text) - 1}` });
export const low = (code: string, text: string, date: string, unit = 'mg/dL'): ChartRow => val(code, text, date, { unit, flag: 'L', ref_low: Number(text) + 1, ref_high: null, ref_range_text: `> ${Number(text) + 1}` });
export const fine = (code: string, text: string, date: string, unit = 'mg/dL'): ChartRow => val(code, text, date, { unit, flag: null, ref_low: Number(text) - 5, ref_high: Number(text) + 5, ref_range_text: `${Number(text) - 5} - ${Number(text) + 5}` });
export const noRange = (code: string, text: string, date: string, unit = 'mg/dL'): ChartRow => val(code, text, date, { unit, flag: null, ref_low: null, ref_high: null, ref_range_text: null });

/** The config, as the build reads it (the test never types the list, except in the one case marked "config equals the clinical list"). */
export const config = summaryConfig as { keyMarkers: string[]; caps: { out: number; latest: number } };
/** Dictionary order of the numeric core entries: the derived "Out of range" set. */
export const numericCore: string[] = markerDictionary.entries.filter((e) => e.tier === 'core' && (e as { value_type?: string }).value_type === 'numeric').map((e) => e.code);
export const dictOrder = (code: string): number => markerDictionary.entries.findIndex((e) => e.code === code);

/** Marker codes of numeric core entries that are not in the key list (potassium, sodium and others), in dictionary order. */
export const nonKey = (): string[] => numericCore.filter((c) => !config.keyMarkers.includes(c));

// ---- decimal oracle: a - b of two plain decimal strings, written with the larger number of decimals; sign dropped (the caller knows the direction)
const parts = (s: string): { n: bigint; d: number } => {
  const t = s.trim(); const i = t.indexOf('.');
  const d = i < 0 ? 0 : t.length - i - 1;
  return { n: BigInt(t.replace('.', '')), d };
};
export function decimalGap(a: string, b: string): { amount: string; sign: -1 | 0 | 1 } {
  const x = parts(a); const y = parts(b); const d = Math.max(x.d, y.d);
  const xs = x.n * 10n ** BigInt(d - x.d); const ys = y.n * 10n ** BigInt(d - y.d);
  const diff = xs - ys; const abs = diff < 0n ? -diff : diff;
  const s = abs.toString().padStart(d + 1, '0');
  return { amount: d === 0 ? s : `${s.slice(0, -d)}.${s.slice(-d)}`, sign: diff < 0n ? -1 : diff > 0n ? 1 : 0 };
}

/** The canonical unit of a marker (what a stored value is in). */
export const canonUnit = (code: string): string => markerDictionary.entries.find((e) => e.code === code)!.canonical_unit as string;
/** `n` key markers whose display keeps the printed digits (no `display_decimals` on the entry), in config order: so a printed "120" is shown as "120". */
export const plainKeys = (count: number): string[] => {
  const ok = config.keyMarkers.filter((c) => typeof (markerDictionary.entries.find((e) => e.code === c) as { display_decimals?: number } | undefined)?.display_decimals !== 'number');
  if (ok.length < count) throw new Error('not enough plain key markers in the config');
  return ok.slice(0, count);
};
