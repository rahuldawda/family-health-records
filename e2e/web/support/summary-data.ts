// S5-B8 (STORY-028) synthetic data for the Home summary: documents and values as the extraction would have stored them, and the SQL that inserts them (as the table owner). Pure: imports no browser code, so
// e2e/support/seed-s5b.ts (the Maestro command `seed-summary`) and the Playwright specs share it. Invented values only; nothing here is anyone's result.
// The key list and the caps are READ from packages/core/src/insights/summary-config.json, never typed. Expected cards are what core's `buildSummary` makes of the seeded rows (the core unit tests prove the build;
// the specs prove the screens show it), except the story's own numbers (130 and 145 mg/dL, 0.3, First result), which are asserted as literals.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildSummary, type Summary } from '../../../packages/core/src/insights/summary.ts';
import type { ChartRow } from '../../../packages/core/src/insights/series.ts';

const root = resolve(import.meta.dirname, '../../..');
export const SUMMARY_CONFIG = JSON.parse(readFileSync(resolve(root, 'packages/core/src/insights/summary-config.json'), 'utf8')) as { keyMarkers: string[]; caps: { out: number; latest: number } };
interface DictEntry { code: string; name: string; tier: string; value_type: string; canonical_unit: string | null; display_decimals?: number }
const DICT = (JSON.parse(readFileSync(resolve(root, 'packages/core/src/markers/dictionary-v0.json'), 'utf8')) as { entries: DictEntry[] }).entries;
export const unitOf = (code: string): string => DICT.find((e) => e.code === code)!.canonical_unit!;
export const nameOf = (code: string): string => DICT.find((e) => e.code === code)!.name;
export const numericCore = (): string[] => DICT.filter((e) => e.tier === 'core' && e.value_type === 'numeric').map((e) => e.code);
/** Numeric core markers outside the key list, in dictionary order (potassium, sodium, ...). */
export const nonKey = (): string[] => numericCore().filter((c) => !SUMMARY_CONFIG.keyMarkers.includes(c));
/** Key markers whose display keeps the printed digits (no display_decimals), in config order. */
export const plainKeys = (): string[] => SUMMARY_CONFIG.keyMarkers.filter((c) => typeof DICT.find((e) => e.code === c)?.display_decimals !== 'number');

export interface SeedDoc { key: string; date: string; lab: string }
export interface SeedValue {
  key: string; doc: string | null; marker: string; original: string; unitOriginal: string; norm: number; unitNorm: string;
  refText: string | null; low: number | null; high: number | null; flag: string | null; date: string; status: 'confirmed' | 'auto_accepted' | 'pending'; sourceDeleted?: boolean;
}
export interface SeedData { docs: SeedDoc[]; values: SeedValue[] }

const hex = (n: number, w = 12) => n.toString(16).padStart(w, '0');
/** Fixed ids, so a run never depends on generated values. `kind` d documents, v values. */
export const summaryId = (kind: 'd' | 'v', n: number): string => `8${kind === 'd' ? 'd' : 'e'}000000-0000-4000-8000-${hex(n)}`;
export const NS = { main: 1, other: 2, waiting: 3, reportsOnly: 4, many: 5, change: 6, converted: 7, marks: 8 } as const;
export type NsKey = keyof typeof NS;
export const NAMES = { other: 'Xavier Xtra', waiting: 'Wanda Waiting', reportsOnly: 'Rhea Reports', empty: 'Esha Empty', many: 'Mani Many', change: 'Chandra Change', converted: 'Cora Converted', marks: 'Mark Marks' } as const;
export const CANARY = { marker: 'VITD_25OH', text: '7777' } as const;

const doc = (date: string, lab = 'Sample Path Labs'): SeedDoc => ({ key: `D${date}`, date, lab });
const docsOf = (values: SeedValue[], lab = 'Sample Path Labs'): SeedDoc[] => [...new Set(values.filter((v) => v.doc !== null).map((v) => v.doc!))].map((k) => doc(k.slice(1), lab));
let counter = 0;
const v = (marker: string, text: string, date: string, o: Partial<SeedValue> & { unit?: string; range?: [number | null, number | null] | null } = {}): SeedValue => {
  const unit = o.unit ?? unitOf(marker);
  const range = o.range === undefined ? ([Number(text) - 30, Number(text) + 30] as [number, number]) : o.range;
  const [low, high] = range ?? [null, null];
  const refText = range === null ? null : low !== null && high !== null ? `${low} - ${high}` : high !== null ? `< ${high}` : `> ${low}`;
  return { key: `s${++counter}`, doc: `D${date}`, marker, original: text, unitOriginal: unit, norm: Number(text), unitNorm: unit, refText, low, high, flag: null, date, status: 'confirmed', ...o } as SeedValue;
};
const hi = (marker: string, text: string, date: string, unit?: string, o: Partial<SeedValue> = {}): SeedValue => v(marker, text, date, { unit, range: [null, Number(text) - 10], flag: 'H', ...o });

/** The owner's own person: three plain key markers in range (two dates), LDL_C High and falling, a Low HDL_C, a High potassium (not a key marker), one single-value key marker, one pending value. */
export function mainData(): SeedData {
  const [a, b, c] = plainKeys();
  const values: SeedValue[] = [
    v(a!, '90', '2025-03-01'), v(a!, '95', '2026-02-10'), v(b!, '110', '2025-03-01'), v(b!, '120', '2026-02-10'), v(c!, '180', '2025-03-01'), v(c!, '190', '2026-02-10'),
    hi('LDL_C', '145', '2025-06-15', 'mg/dL'), hi('LDL_C', '136', '2026-03-14', 'mg/dL'),
    v('K', '6.1', '2026-03-01', { unit: 'mmol/L', range: [3.5, 5.1], flag: 'H' }),
    v('HGB', '13.2', '2026-02-10', { unit: 'g/dL', range: [13, 17] }),
    v('HDL_C', '35', '2026-02-20', { range: [40, null], flag: 'L' }),
    v('TG', '168', '2026-03-14', { range: [null, 150], flag: 'H', status: 'pending' }),
  ];
  return { docs: docsOf(values), values };
}
/** A second person with a canary only they have (a High vitamin D), plus a confirmed value. */
export function otherData(): SeedData {
  const values = [hi(CANARY.marker, CANARY.text, '2026-01-10', 'ng/mL'), v('HGB', '12.8', '2026-01-10', { unit: 'g/dL', range: [12, 15] })];
  return { docs: docsOf(values, 'Other Lab'), values };
}
/** Only waiting values (all pending). */
export function waitingData(): SeedData {
  const values = ['LDL_C', 'CHOL_TOTAL', 'HDL_C'].map((m) => v(m, '120', '2026-02-01', { status: 'pending', range: null }));
  return { docs: docsOf(values), values };
}
/** Seven out-of-range cards (non-key markers) and eight in-range key markers: both caps are crossed. */
export function manyData(): SeedData {
  const outCodes = nonKey().slice(0, 7);
  const values: SeedValue[] = [
    ...outCodes.map((m, i) => hi(m, String(50 + i), `2026-02-0${i + 1}`)),
    ...SUMMARY_CONFIG.keyMarkers.slice(0, 8).map((m, i) => v(m, m === 'HBA1C' ? '5.2' : String(100 + i * 3), '2026-01-15', { range: m === 'HBA1C' ? [4, 5.6] : undefined })),
  ];
  return { docs: docsOf(values), values };
}
/** The story's own pair (LDL_C 145 then 130 mg/dL), a 0.3 step (HbA1c 6.9 then 7.2), a single value (HGB). */
export function changeData(): SeedData {
  const values = [
    hi('LDL_C', '145', '2026-01-10', 'mg/dL'), hi('LDL_C', '130', '2026-06-14', 'mg/dL'),
    v('HBA1C', '6.9', '2025-06-14', { unit: '%', range: [4, 5.6], flag: 'H' }), v('HBA1C', '7.2', '2026-06-14', { unit: '%', range: [4, 5.6], flag: 'H' }),
    v('HGB', '13.2', '2026-06-14', { unit: 'g/dL', range: [13, 17] }),
  ];
  return { docs: docsOf(values), values };
}
/** A value reported in mmol/L (3.7, stored 143.08 mg/dL, printed range under 2.6) after an earlier one in mg/dL. */
export function convertedData(): SeedData {
  const values: SeedValue[] = [
    hi('LDL_C', '150', '2025-03-14', 'mg/dL'),
    { key: 'conv', doc: 'D2026-03-14', marker: 'LDL_C', original: '3.7', unitOriginal: 'mmol/L', norm: 143.08, unitNorm: 'mg/dL', refText: '< 2.6', low: null, high: 2.6, flag: 'H', date: '2026-03-14', status: 'confirmed' },
  ];
  return { docs: docsOf(values), values };
}
/** An unverified (auto_accepted) latest value and a latest value whose source is deleted (document purged). */
export function marksData(): SeedData {
  const values: SeedValue[] = [
    v('HDL_C', '44', '2026-02-10', { status: 'auto_accepted', range: [40, null] }),
    v('TG', '160', '2026-02-10', { doc: null, sourceDeleted: true, range: [null, 150], flag: 'H' }),
  ];
  return { docs: docsOf(values), values };
}
export const DATA: Record<Exclude<NsKey, 'reportsOnly'>, () => SeedData> = { main: mainData, other: otherData, waiting: waitingData, many: manyData, change: changeData, converted: convertedData, marks: marksData };
export const readDocs = (): SeedDoc[] => [doc('2026-02-01')];

const q = (s: string) => `'${s.replace(/'/g, "''")}'`;
const num = (n: number | null) => (n === null ? 'null' : String(n));
/** SQL for the documents and values of one person. `ns` keeps ids of different people apart. `uploader` is an account id. */
export function dataSql(data: SeedData, o: { profile: string; uploader: string; ns: number }): string {
  const docId = (key: string) => summaryId('d', o.ns * 1000 + data.docs.findIndex((d) => d.key === key) + 1);
  const sha = (key: string) => createHash('sha256').update(`summary-doc-${o.ns}-${key}`).digest('hex');
  const docsSql = data.docs.map((d) => `insert into public.documents (id, profile_id, uploaded_by, doc_type, doc_date, lab_or_hospital, sha256, source_sha256, mime_type, size_bytes, page_count, status)
    values ('${docId(d.key)}', '${o.profile}', '${o.uploader}', 'lab_report', '${d.date}', ${q(d.lab)}, '${sha(d.key)}', '${sha(d.key)}', 'application/pdf', 1000, 1, 'ready');`).join('\n');
  const valuesSql = data.values.map((x, i) => `insert into public.lab_values (id, document_id, profile_id, page_no, raw_text, marker_code, value_original, unit_original, value_normalised, unit_normalised, ref_range_text, ref_low, ref_high, flag, confidence, origin, verification_status, verified_by, verified_at, taken_on, source_deleted)
    values ('${summaryId('v', o.ns * 1000 + i + 1)}', ${x.doc === null ? 'null' : `'${docId(x.doc)}'`}, '${o.profile}', 1, 'Synthetic row', ${q(x.marker)}, ${q(x.original)}, ${q(x.unitOriginal)}, ${num(x.norm)}, ${q(x.unitNorm)}, ${x.refText === null ? 'null' : q(x.refText)}, ${num(x.low)}, ${num(x.high)}, ${x.flag === null ? 'null' : q(x.flag)}, 0.99, 'parser', '${x.status}', ${x.status === 'confirmed' ? `'${o.uploader}'` : 'null'}, ${x.status === 'confirmed' ? 'now()' : 'null'}, '${x.date}', ${x.sourceDeleted === true ? 'true' : 'false'});`).join('\n');
  return `${docsSql}\n${valuesSql}`;
}
/** The seeded rows as `chart_values` returns them (pending ones are included here and dropped by the build, as the oracle needs them for `waiting`). */
export function chartRowsOf(data: SeedData, o: { profile: string; ns: number }): ChartRow[] {
  return data.values.map((x, i) => ({
    id: summaryId('v', o.ns * 1000 + i + 1), profile_id: o.profile, document_id: x.doc === null ? null : `doc-${x.doc}`, page_no: 1, marker_code: x.marker, value_normalised: x.norm, unit_normalised: x.unitNorm,
    value_original: x.original, unit_original: x.unitOriginal, ref_low: x.low, ref_high: x.high, ref_range_text: x.refText, flag: x.flag, taken_on: x.date, verification_status: x.status, source_deleted: x.sourceDeleted === true,
  }));
}
/** What the summary of a seeded person must be: core's build over the seeded rows, with the repo's key list and caps. */
export const expectedSummary = (data: SeedData, ns: number): Summary => buildSummary(chartRowsOf(data, { profile: `p-${ns}`, ns }), { keyMarkers: SUMMARY_CONFIG.keyMarkers, caps: SUMMARY_CONFIG.caps });
export const idOfKey = (data: SeedData, ns: number, key: string): string => summaryId('v', ns * 1000 + data.values.findIndex((x) => x.key === key) + 1);
