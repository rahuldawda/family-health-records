// S5-B7 (STORY-026, 027, 084, 094) synthetic trend data: documents and values as the extraction would have stored them, and the SQL that inserts them (as the table owner). Library of seed-s5b.ts (which adds the Maestro
// commands `seed-trends` and `seed-trends-calm`) and of the web specs (e2e/web/support/trends.ts). Imports nothing from the other seeds, so the web type check stays small. Invented values only.
import { createHash } from 'node:crypto';

// Synthetic values for the Trends tests (docs/testing/s5/S5-B7.md "Fixtures"): the rows the extraction would have stored (value normalised, the printed range as printed, flag, status),
// inserted as the table owner. Deterministic: fixed ids, fixed dates, no clock. Marker codes are the dictionary's (LDL_C, not LOINC). Nothing here is anyone's value.
// Specs read the expected points back through `chartRowsOf`, so a number is typed once, here.
export interface SeedDoc { key: string; date: string; lab: string }
export interface SeedValue {
  key: string; doc: string | null; marker: string; original: string; unitOriginal: string; norm: number; unitNorm: string;
  refText: string | null; low: number | null; high: number | null; flag: string | null; date: string; status: 'confirmed' | 'auto_accepted' | 'pending'; sourceDeleted?: boolean;
}
const hex = (n: number, w = 12) => n.toString(16).padStart(w, '0');
/** Ids are made up of fixed hex so a run never depends on generated values. `kind` 'd' documents, 'v' values. */
export const trendId = (kind: 'd' | 'v', n: number): string => `7${kind === 'd' ? 'd' : 'e'}000000-0000-4000-8000-${hex(n)}`;
export const TREND_YEARS = [2014, 2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026] as const;
const dateOf = (y: number) => (y === 2026 ? '2026-03-14' : `${y}-06-15`);
const CHOL = [238, 232, 226, 221, 215, 209, 214, 205, 199, 196, 201, 207, 212];
const HDL = [38, 39, 41, 40, 42, 44, 43, 45, 46, 47, 45, 44, 42];
const LDL = [162, 158, 150, 146, 143.08, 132, 138, 128, 122, 118, 124, 130, 136];
/** The printed LDL range of a year: "under 100", but "under 130" on the reports of 2020 to 2022 (so the band changes twice: 2020 and 2023). */
const ldlHigh = (y: number) => (y >= 2020 && y <= 2022 ? 130 : 100);
export const TREND_MARKS = {
  /** the LDL of 2018 was printed in mmol/L: 3.7, stored as 143.08 mg/dL (STORY-094 AC2) */
  mmolYear: 2018, mmolPrinted: '3.7', mmolRangePrinted: '< 2.6',
  /** CHOL_TOTAL of 2016: its document is purged (document_id null), the value stays (STORY-084 AC1) */
  deletedYear: 2016,
  /** HDL_C of 2021 is auto_accepted: drawn hollow (STORY-026 AC6) */
  unverifiedYear: 2021,
  /** HDL_C of 2019 has no range on the report */
  noRangeYear: 2019,
  /** two reports on 2026-03-14 hold an LDL_C and a GLU_FASTING each (STORY-026 AC4) */
  sameDay: '2026-03-14',
  /** the canary only the main person has: TSH 2.71 on 2023-02-11 */
  canary: { marker: 'TSH', text: '2.71', date: '2023-02-11' },
} as const;

/** Documents and values of the main person (the owner's own profile in the web world and in seed-trends). */
export function mainTrendData(): { docs: SeedDoc[]; values: SeedValue[] } {
  const docs: SeedDoc[] = TREND_YEARS.map((y) => ({ key: `L${y}`, date: dateOf(y), lab: 'Sample Path Labs' }));
  docs.push({ key: 'B2026', date: '2026-03-14', lab: 'Second Lab' }, { key: 'T2023', date: '2023-02-11', lab: 'Thyroid Clinic' });
  const values: SeedValue[] = [];
  let n = 0;
  const add = (v: Omit<SeedValue, 'key'>) => values.push({ key: String(++n), ...v });
  TREND_YEARS.forEach((y, i) => {
    const d = dateOf(y); const doc = `L${y}`;
    const chol = CHOL[i]!; const hdl = HDL[i]!; const ldl = LDL[i]!;
    add({ doc: y === TREND_MARKS.deletedYear ? null : doc, sourceDeleted: y === TREND_MARKS.deletedYear, marker: 'CHOL_TOTAL', original: String(chol), unitOriginal: 'mg/dL', norm: chol, unitNorm: 'mg/dL', refText: '< 200', low: null, high: 200, flag: chol >= 200 ? 'H' : null, date: d, status: 'confirmed' });
    add({ doc, marker: 'HDL_C', original: String(hdl), unitOriginal: 'mg/dL', norm: hdl, unitNorm: 'mg/dL',
          refText: y === TREND_MARKS.noRangeYear ? null : '> 40', low: y === TREND_MARKS.noRangeYear ? null : 40, high: null, flag: y === TREND_MARKS.noRangeYear ? null : hdl <= 40 ? 'L' : null, date: d, status: y === TREND_MARKS.unverifiedYear ? 'auto_accepted' : 'confirmed' });
    if (y === TREND_MARKS.mmolYear) add({ doc, marker: 'LDL_C', original: TREND_MARKS.mmolPrinted, unitOriginal: 'mmol/L', norm: ldl, unitNorm: 'mg/dL', refText: TREND_MARKS.mmolRangePrinted, low: null, high: 2.6, flag: 'H', date: d, status: 'confirmed' });
    else add({ doc, marker: 'LDL_C', original: String(ldl), unitOriginal: 'mg/dL', norm: ldl, unitNorm: 'mg/dL', refText: `< ${ldlHigh(y)}`, low: null, high: ldlHigh(y), flag: ldl >= ldlHigh(y) ? 'H' : null, date: d, status: 'confirmed' });
  });
  // the same day, from a second report (STORY-026 AC4): LDL_C 141 and GLU_FASTING 112 beside the first report's 136 and 108
  add({ doc: 'B2026', marker: 'LDL_C', original: '141', unitOriginal: 'mg/dL', norm: 141, unitNorm: 'mg/dL', refText: '< 100', low: null, high: 100, flag: 'H', date: '2026-03-14', status: 'confirmed' });
  add({ doc: 'L2026', marker: 'GLU_FASTING', original: '108', unitOriginal: 'mg/dL', norm: 108, unitNorm: 'mg/dL', refText: '70 - 100', low: 70, high: 100, flag: 'H', date: '2026-03-14', status: 'confirmed' });
  add({ doc: 'B2026', marker: 'GLU_FASTING', original: '112', unitOriginal: 'mg/dL', norm: 112, unitNorm: 'mg/dL', refText: '70 - 100', low: 70, high: 100, flag: 'H', date: '2026-03-14', status: 'confirmed' });
  add({ doc: 'L2024', marker: 'GLU_FASTING', original: '98', unitOriginal: 'mg/dL', norm: 98, unitNorm: 'mg/dL', refText: '70 - 100', low: 70, high: 100, flag: null, date: '2024-06-15', status: 'confirmed' });
  add({ doc: 'L2025', marker: 'GLU_FASTING', original: '104', unitOriginal: 'mg/dL', norm: 104, unitNorm: 'mg/dL', refText: '70 - 100', low: 70, high: 100, flag: 'H', date: '2025-06-15', status: 'confirmed' });
  // a different unit on the Sugar preset: HbA1c in % (two charts stacked, one per unit)
  add({ doc: 'L2025', marker: 'HBA1C', original: '6.1', unitOriginal: '%', norm: 6.1, unitNorm: '%', refText: '4.0 - 5.6', low: 4, high: 5.6, flag: 'H', date: '2025-06-15', status: 'confirmed' });
  add({ doc: 'L2026', marker: 'HBA1C', original: '6.3', unitOriginal: '%', norm: 6.3, unitNorm: '%', refText: '4.0 - 5.6', low: 4, high: 5.6, flag: 'H', date: '2026-03-14', status: 'confirmed' });
  // a fifth test in mg/dL, so the series limit can be reached with tests of one unit (CHOL_TOTAL, HDL_C, LDL_C, GLU_FASTING and this one)
  add({ doc: 'L2025', marker: 'CREAT', original: '0.9', unitOriginal: 'mg/dL', norm: 0.9, unitNorm: 'mg/dL', refText: '0.7 - 1.3', low: 0.7, high: 1.3, flag: null, date: '2025-06-15', status: 'confirmed' });
  add({ doc: 'L2026', marker: 'CREAT', original: '1.0', unitOriginal: 'mg/dL', norm: 1.0, unitNorm: 'mg/dL', refText: '0.7 - 1.3', low: 0.7, high: 1.3, flag: null, date: '2026-03-14', status: 'confirmed' });
  // the canary (only this person has TSH) and one more
  add({ doc: 'T2023', marker: 'TSH', original: TREND_MARKS.canary.text, unitOriginal: 'uIU/mL', norm: 2.71, unitNorm: 'uIU/mL', refText: '0.27 - 4.20', low: 0.27, high: 4.2, flag: null, date: TREND_MARKS.canary.date, status: 'confirmed' });
  add({ doc: 'L2026', marker: 'TSH', original: '3.1', unitOriginal: 'uIU/mL', norm: 3.1, unitNorm: 'uIU/mL', refText: '0.27 - 4.20', low: 0.27, high: 4.2, flag: null, date: '2026-03-14', status: 'confirmed' });
  // a value still waiting to be checked: never drawn, never listed as a test with results
  add({ doc: 'L2026', marker: 'TG', original: '168', unitOriginal: 'mg/dL', norm: 168, unitNorm: 'mg/dL', refText: '< 150', low: null, high: 150, flag: 'H', date: '2026-03-14', status: 'pending' });
  return { docs, values };
}
/** The values of a second person: a canary (VITD_25OH 7777) that only this person has; an LDL_C of its own; triglycerides with a confirmed, a high and an unverified point (STORY-026 AC-6);
 *  and five confirmed haemoglobin values of which one source is deleted (STORY-084 AC1). One document per date, keyed by its date. */
export function otherTrendData(): { docs: SeedDoc[]; values: SeedValue[] } {
  const v = (key: string, date: string, marker: string, text: string, unit: string, ref: { text: string; low: number | null; high: number | null } | null, flag: string | null, o: Partial<SeedValue> = {}): SeedValue =>
    ({ key, doc: date, marker, original: text, unitOriginal: unit, norm: Number(text), unitNorm: unit, refText: ref?.text ?? null, low: ref?.low ?? null, high: ref?.high ?? null, flag, date, status: 'confirmed', ...o });
  const tg = { text: '< 150', low: null, high: 150 }; const ldl = { text: '< 100', low: null, high: 100 }; const hb = { text: '13.0 - 17.0', low: 13, high: 17 };
  const values: SeedValue[] = [
    v('x1', '2025-01-10', 'LDL_C', '92', 'mg/dL', ldl, null),
    v('x2', '2026-01-10', 'LDL_C', '95', 'mg/dL', ldl, null),
    v('x3', '2024-05-05', OTHER_CANARY.marker, OTHER_CANARY.text, 'ng/mL', { text: '30 - 100', low: 30, high: 100 }, 'H'),
    v('t1', '2023-03-03', 'TG', '140', 'mg/dL', tg, null),
    v('t2', '2024-03-03', 'TG', '190', 'mg/dL', tg, 'H'),
    v('t3', '2025-03-03', 'TG', '130', 'mg/dL', tg, null, { status: 'auto_accepted' }),
    v('h1', '2022-04-01', 'HGB', '13.1', 'g/dL', hb, null),
    v('h2', '2023-04-01', 'HGB', '13.4', 'g/dL', hb, null),
    v('h3', '2024-04-01', 'HGB', '12.9', 'g/dL', hb, 'L', { doc: null, sourceDeleted: true }),
    v('h4', '2025-04-01', 'HGB', '13.2', 'g/dL', hb, null),
    v('h5', '2026-04-01', 'HGB', '13.0', 'g/dL', hb, null),
  ];
  const docs: SeedDoc[] = [...new Set(values.filter((x) => x.doc !== null).map((x) => x.date))].map((d) => ({ key: d, date: d, lab: 'Other Lab' }));
  return { docs, values };
}
export const OTHER_CANARY = { marker: 'VITD_25OH', text: '7777' } as const;
/** Values that are all still waiting (person "waiting"): three pending, none checked. */
export function waitingTrendData(): { docs: SeedDoc[]; values: SeedValue[] } {
  const docs: SeedDoc[] = [{ key: 'W1', date: '2026-02-01', lab: 'Sample Path Labs' }];
  const row = (k: string, marker: string, v: number): SeedValue => ({ key: k, doc: 'W1', marker, original: String(v), unitOriginal: 'mg/dL', norm: v, unitNorm: 'mg/dL', refText: null, low: null, high: null, flag: null, date: '2026-02-01', status: 'pending' });
  return { docs, values: [row('w1', 'LDL_C', 120), row('w2', 'CHOL_TOTAL', 190), row('w3', 'HDL_C', 50)] };
}
/** A report that held no values the app could read (person "reports only"). */
export const readTrendDocs = (): SeedDoc[] => [{ key: 'R1', date: '2026-02-01', lab: 'Sample Path Labs' }];

const q = (s: string) => `'${s.replace(/'/g, "''")}'`;
const num = (n: number | null) => (n === null ? 'null' : String(n));
/** SQL for documents and values of one person. `ns` keeps ids of different people apart (1 to 9). `uploader` is an account id: it uploaded the documents and verified the confirmed values. */
export function trendDataSql(data: { docs: SeedDoc[]; values: SeedValue[] }, o: { profile: string; uploader: string; ns: number }): string {
  const docId = (key: string) => trendId('d', o.ns * 1000 + data.docs.findIndex((d) => d.key === key) + 1);
  const sha = (key: string) => createHash('sha256').update(`trend-doc-${o.ns}-${key}`).digest('hex');
  const docsSql = data.docs.map((d) => `insert into public.documents (id, profile_id, uploaded_by, doc_type, doc_date, lab_or_hospital, sha256, source_sha256, mime_type, size_bytes, page_count, status)
    values ('${docId(d.key)}', '${o.profile}', '${o.uploader}', 'lab_report', '${d.date}', ${q(d.lab)}, '${sha(d.key)}', '${sha(d.key)}', 'application/pdf', 1000, 1, 'ready');`).join('\n');
  const valuesSql = data.values.map((v, i) => `insert into public.lab_values (id, document_id, profile_id, page_no, raw_text, marker_code, value_original, unit_original, value_normalised, unit_normalised, ref_range_text, ref_low, ref_high, flag, confidence, origin, verification_status, verified_by, verified_at, taken_on, source_deleted)
    values ('${trendId('v', o.ns * 1000 + i + 1)}', ${v.doc === null ? 'null' : `'${docId(v.doc)}'`}, '${o.profile}', 1, 'Synthetic row', ${q(v.marker)}, ${q(v.original)}, ${q(v.unitOriginal)}, ${num(v.norm)}, ${q(v.unitNorm)}, ${v.refText === null ? 'null' : q(v.refText)}, ${num(v.low)}, ${num(v.high)}, ${v.flag === null ? 'null' : q(v.flag)}, 0.99, 'parser', '${v.status}', ${v.status === 'confirmed' ? `'${o.uploader}'` : 'null'}, ${v.status === 'confirmed' ? 'now()' : 'null'}, '${v.date}', ${v.sourceDeleted === true ? 'true' : 'false'});`).join('\n');
  return `${docsSql}\n${valuesSql}`;
}
/** The id the value of `key` has once seeded for the person with namespace `ns`, so a spec can find `trend-point-<id>`. */
export const trendValueId = (data: { values: SeedValue[] }, key: string, ns: number): string => trendId('v', ns * 1000 + data.values.findIndex((v) => v.key === key) + 1);
/** The seeded rows as `chart_values` returns them (the columns of ChartRow), for the expected points: pass them to core's buildSeries. */
export function chartRowsOf(data: { values: SeedValue[] }, o: { profile: string; ns: number }) {
  return data.values.map((v, i) => ({
    id: trendId('v', o.ns * 1000 + i + 1), profile_id: o.profile, document_id: v.doc === null ? null : `doc-${v.doc}`, page_no: 1, marker_code: v.marker,
    value_normalised: v.norm, unit_normalised: v.unitNorm, value_original: v.original, unit_original: v.unitOriginal, ref_low: v.low, ref_high: v.high, ref_range_text: v.refText,
    flag: v.flag, taken_on: v.date, verification_status: v.status, source_deleted: v.sourceDeleted === true,
  }));
}
export const NS = { main: 1, other: 2, waiting: 3, reportsOnly: 4 } as const;

