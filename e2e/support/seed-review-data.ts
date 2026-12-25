// S5-A11 (STORY-014, STORY-013 AC-8, STORY-096 AC-3) synthetic data for "Values to check": reports with REAL stored files (made here, byte for byte, so the device can fetch, draw and cut them), and the values the extraction would have stored.
// The LIBRARY: the web specs (e2e/web/support/review.ts) and the Maestro commands (seed-review.ts) use it. It imports nothing from the other seeds, so the web type check stays small. Invented values only; nothing here is anyone's.
// Plan: docs/testing/s5/S5-A11.md ("Seeds and fixtures").
//
// O1 (owner decision, 22 Dec 2026): confident values from digital PDFs are auto-accepted above the floors; only values below the floor are `pending`. The REVIEW world therefore holds BOTH kinds: `auto_accepted` rows (never listed in
// Values to check, drawn as unverified on the charts) and `pending` rows (the only ones listed). Specs assert that only the pending ones are listed.
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { shippedThresholds, routeValue } from '../../packages/core/src/extraction/route.ts';
import { fn, idToken, signIn } from './flow.ts';
import { assertLocalHttp } from './local-only.ts';
import { IDS, randomToken, type Db } from './seed.ts';
import { sendSetup } from './setup-retry.ts';

export type DocKey = 'A' | 'B' | 'C';
export interface RowSpec {
  key: string; doc: DocKey; page: number; box: [number, number, number, number] | null; text: string; marker: string | null; value: string | null; unit: string | null;
  norm: number | null; unitNorm: string | null; refText: string | null; low: number | null; high: number | null; flag: string | null; status: 'pending' | 'auto_accepted' | 'confirmed'; origin?: 'parser' | 'gemini_nano';
}
export interface DocSpec { key: DocKey; date: string | null; label: string; pages: number }

/** Three reports. A (14 Jun 2026, 2 pages) and B (3 Mar 2026, 1 page) are dated; C has no date (it is listed last). */
export const DOCS: DocSpec[] = [
  { key: 'A', date: '2026-06-14', label: 'Report A', pages: 2 },
  { key: 'B', date: '2026-03-03', label: 'Report B', pages: 1 },
  { key: 'C', date: null, label: 'Report C', pages: 1 },
];
const ldl = (key: string, o: Partial<RowSpec>): RowSpec => ({ key, doc: 'A', page: 1, box: [0.1, 0.2, 0.8, 0.03], text: 'LDL Cholesterol 142 mg/dL 150 - 199', marker: 'LDL_C', value: '142', unit: 'mg/dL', norm: 142, unitNorm: 'mg/dL', refText: '150 - 199', low: 150, high: 199, flag: null, status: 'pending', ...o });
/** Counts are read back from these rows, never typed in a spec. Pending: A has LDL, GLU, HBA1C and one unreadable row; B has CREAT, TSH and one AI-suggested value; C has HGB (hostile raw text) and one value with no stored box. */
export const ROWS: RowSpec[] = [
  ldl('LDL', {}),
  ldl('GLU', { page: 2, box: [0.1, 0.3, 0.8, 0.03], text: 'Glucose Fasting 118 mg/dL 70 - 100 H', marker: 'GLU_FASTING', value: '118', unit: 'mg/dL', norm: 118, refText: '70 - 100', low: 70, high: 100, flag: 'H' }),
  ldl('HBA1C', { page: 2, box: [0.1, 0.45, 0.8, 0.03], text: 'HbA1c 6.1 % 4.0 - 5.6 H', marker: 'HBA1C', value: '6.1', unit: '%', norm: 6.1, unitNorm: '%', refText: '4.0 - 5.6', low: 4, high: 5.6, flag: 'H' }),
  ldl('UNREAD', { page: 2, box: [0.1, 0.6, 0.8, 0.03], text: 'Sample row 7 ?? ??', marker: null, value: null, unit: null, norm: null, unitNorm: null, refText: null, low: null, high: null }),
  ldl('CHOL', { box: [0.1, 0.4, 0.8, 0.03], text: 'Total Cholesterol 190 mg/dL < 200', marker: 'CHOL_TOTAL', value: '190', unit: 'mg/dL', norm: 190, refText: '< 200', low: null, high: 200, status: 'confirmed' }),
  ldl('HDL', { box: [0.1, 0.5, 0.8, 0.03], text: 'HDL Cholesterol 48 mg/dL > 40', marker: 'HDL_C', value: '48', unit: 'mg/dL', norm: 48, refText: '> 40', low: 40, high: null, status: 'auto_accepted' }),
  ldl('TG', { box: [0.1, 0.55, 0.8, 0.03], text: 'Triglycerides 130 mg/dL < 150', marker: 'TG', value: '130', unit: 'mg/dL', norm: 130, refText: '< 150', low: null, high: 150, status: 'auto_accepted' }),
  ldl('CREA', { doc: 'B', box: [0.1, 0.2, 0.8, 0.03], text: 'Creatinine 1.0 mg/dL 0.7 - 1.3', marker: 'CREAT', value: '1.0', unit: 'mg/dL', norm: 1, refText: '0.7 - 1.3', low: 0.7, high: 1.3 }),
  ldl('TSH', { doc: 'B', box: [0.1, 0.3, 0.8, 0.03], text: 'TSH 3.1 uIU/mL 0.27 - 4.20', marker: 'TSH', value: '3.1', unit: 'uIU/mL', norm: 3.1, unitNorm: 'uIU/mL', refText: '0.27 - 4.20', low: 0.27, high: 4.2 }),
  ldl('AI', { doc: 'B', box: [0.1, 0.4, 0.8, 0.03], text: 'Haemoglobin 13.2 g/dL 13.0 - 17.0', marker: 'HGB', value: '13.2', unit: 'g/dL', norm: 13.2, unitNorm: 'g/dL', refText: '13.0 - 17.0', low: 13, high: 17, origin: 'gemini_nano' }),
  ldl('URE', { doc: 'B', box: [0.1, 0.5, 0.8, 0.03], text: 'Urea 28 mg/dL 15 - 40', marker: 'UREA', value: '28', unit: 'mg/dL', norm: 28, refText: '15 - 40', low: 15, high: 40, status: 'auto_accepted' }),
  ldl('XSS', { doc: 'C', box: [0.1, 0.2, 0.8, 0.03], text: '<img src=x onerror=alert(1)> 13.9 g/dL', marker: 'HGB', value: '13.9', unit: 'g/dL', norm: 13.9, unitNorm: 'g/dL', refText: null, low: null, high: null }),
  ldl('NOBOX', { doc: 'C', box: null, text: 'Platelets 250 /uL', marker: 'PLT', value: '250', unit: '/uL', norm: 250, unitNorm: '/uL', refText: null, low: null, high: null }),
];
export const pendingOf = (rows: RowSpec[] = ROWS) => rows.filter((r) => r.status === 'pending');

// ------------------------------------------------------------------------------------------------------------ a real PDF
export interface PdfLine { text: string; box: [number, number, number, number] }
const esc = (s: string) => s.replace(/[^\x20-\x7e]/g, '?').replace(/([\\()])/g, '\\$1');
/** A valid one-font PDF, 612 x 792 points a page, each line printed where its box (x, y, width, height as fractions from the top left) says. Text only, so the page the app draws shows the same words as the row. */
export function makeReviewPdf(pages: PdfLine[][], stamp: string): Buffer {
  const objs: string[] = [];
  const kids: number[] = [];
  const fontNo = 3;
  let next = 4;
  const pageObjs: string[] = [];
  const contents: string[] = [];
  for (const lines of pages) {
    const pageNo = next++; const contentNo = next++;
    kids.push(pageNo);
    const stream = lines.map((l) => `BT /F1 11 Tf ${(l.box[0] * 612).toFixed(1)} ${(792 * (1 - l.box[1] - l.box[3]) + 4).toFixed(1)} Td (${esc(l.text)}) Tj ET`).join('\n') + `\n% ${esc(stamp)}`;
    pageObjs.push(`${pageNo} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${contentNo} 0 R /Resources << /Font << /F1 ${fontNo} 0 R >> >> >>\nendobj\n`);
    contents.push(`${contentNo} 0 obj\n<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream\nendobj\n`);
  }
  objs.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  objs.push(`2 0 obj\n<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>\nendobj\n`);
  objs.push(`${fontNo} 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n`);
  for (let i = 0; i < pageObjs.length; i++) objs.push(pageObjs[i]!, contents[i]!);
  let out = '%PDF-1.4\n'; const offsets: number[] = [];
  for (const o of objs) { offsets.push(Buffer.byteLength(out)); out += o; }
  const xref = Buffer.byteLength(out);
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

// ------------------------------------------------------------------------------------------------------------ the real upload
const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');
/** A session access token through the stand-in provider and Supabase Auth (the path the app takes). */
export async function accessTokenOf(identity: string): Promise<string> {
  const nonce = randomToken();
  const id = await idToken(identity as 'owner', nonce);
  const r = await signIn(id, nonce);
  if (r.status !== 200) throw new Error(`sign-in answered ${r.status} for ${identity}`);
  return ((await r.json()) as { access_token: string }).access_token;
}
export interface StoredDoc { id: string; key: string; objectKey: string }
/** Uploads one file through create-upload, a PUT to the storage stand-in and complete-upload, as the person who adds it; the report is `ready` afterwards. */
export async function uploadStored(db: Db, identity: string, profileId: string, bytes: Buffer, o: { key: string; date: string | null; pages: number }): Promise<StoredDoc> {
  const auth = { authorization: `Bearer ${await accessTokenOf(identity)}` };
  const created = await sendSetup('create-upload', () => fn('create-upload', { profile_id: profileId, size: bytes.length, sha256: sha(bytes), source_sha256: sha(bytes), mime: 'application/pdf' }, auth));
  if (created.status !== 200) throw new Error(`create-upload answered ${created.status}`);
  const c = (await created.json()) as { document_id: string; url: string; headers?: Record<string, string> };
  assertLocalHttp(c.url, 'the upload address');
  const put = await fetch(c.url, { method: 'PUT', body: new Uint8Array(bytes), headers: c.headers ?? {} });
  if (!put.ok) throw new Error(`the storage stand-in refused the file: ${put.status}`);
  const done = await sendSetup('complete-upload', () => fn('complete-upload', { document_id: c.document_id }, auth));
  if (done.status !== 200) throw new Error(`complete-upload answered ${done.status}`);
  await db.exec(`update public.documents set doc_type = 'lab_report', doc_date = ${o.date === null ? 'null' : `'${o.date}'`}, lab_or_hospital = 'Synthetic Lab', page_count = ${o.pages} where id = '${c.document_id}'`);
  const objectKey = (await db.rows(`select object_key from public.documents where id = '${c.document_id}'`))[0]![0]!;
  return { id: c.document_id, key: o.key, objectKey };
}

// ------------------------------------------------------------------------------------------------------------ the rows
const q = (s: string) => `'${s.replace(/'/g, "''")}'`;
const num = (n: number | null) => (n === null ? 'null' : String(n));
const hex = (n: number) => n.toString(16).padStart(12, '0');
/** Fixed value ids, so a spec can name `review-...` pages and rows without reading them back. `salt` keeps two worlds apart. */
export const valueId = (index: number, salt = 0): string => `8a${String(salt).padStart(2, '0')}0000-0000-4000-8000-${hex(index + 1)}`;
export function rowsSql(rows: RowSpec[], o: { profile: string; verifier: string; docs: Record<string, string>; salt?: number }): string {
  return rows.map((r, i) => `insert into public.lab_values (id, document_id, profile_id, page_no, bbox, raw_text, marker_code, value_original, unit_original, value_normalised, unit_normalised, ref_range_text, ref_low, ref_high, flag, confidence, origin, verification_status, verified_by, verified_at, taken_on)
    values ('${valueId(i, o.salt)}', '${o.docs[r.doc]}', '${o.profile}', ${r.page}, ${r.box ? `array[${r.box.join(',')}]::real[]` : 'null'}, ${q(r.text)}, ${r.marker === null ? 'null' : q(r.marker)}, ${r.value === null ? 'null' : q(r.value)}, ${r.unit === null ? 'null' : q(r.unit)},
      ${num(r.norm)}, ${r.unitNorm === null ? 'null' : q(r.unitNorm)}, ${r.refText === null ? 'null' : q(r.refText)}, ${num(r.low)}, ${num(r.high)}, ${r.flag === null ? 'null' : q(r.flag)}, 0.9, '${r.origin ?? 'parser'}', '${r.status}',
      ${r.status === 'confirmed' ? `'${o.verifier}'` : 'null'}, ${r.status === 'confirmed' ? 'now()' : 'null'}, ${DOCS.find((d) => d.key === r.doc)!.date === null ? 'null' : `'${DOCS.find((d) => d.key === r.doc)!.date}'`});`).join('\n');
}

export interface ReviewWorld { docs: Record<DocKey, StoredDoc>; ids: Record<string, string>; profile: string; rows: RowSpec[] }
/** Uploads the three reports for `profileId` as `identity`, then inserts the rows as the table owner. */
export async function seedReviewData(db: Db, o: { identity: string; verifier: string; profile: string; rows?: RowSpec[]; salt?: number }): Promise<ReviewWorld> {
  const rows = o.rows ?? ROWS;
  const stored: Partial<Record<DocKey, StoredDoc>> = {};
  for (const d of DOCS) {
    const pages: PdfLine[][] = Array.from({ length: d.pages }, (_, p) => rows.filter((r) => r.doc === d.key && r.page === p + 1 && r.box !== null).map((r) => ({ text: r.text, box: r.box! })));
    const bytes = makeReviewPdf(pages, `${d.label} ${randomUUID()}`);
    stored[d.key] = await uploadStored(db, o.identity, o.profile, bytes, { key: d.key, date: d.date, pages: d.pages });
  }
  const docs = stored as Record<DocKey, StoredDoc>;
  await db.exec(rowsSql(rows, { profile: o.profile, verifier: o.verifier, docs: { A: docs.A.id, B: docs.B.id, C: docs.C.id }, salt: o.salt }));
  const ids = Object.fromEntries(rows.map((r, i) => [r.key, valueId(i, o.salt)]));
  return { docs, ids, profile: o.profile, rows };
}

// ------------------------------------------------------------------------------------------------------------ STORY-013 AC-8
/** The synthetic stand-in for fx22 (a digital report with a text layer): its first twelve expected values, read from the fixture's own file (nothing typed here). */
export interface Fx22Value { marker_code: string; value_text: string; value: number; unit: string; ref_range_text: string | null; ref_low: number | null; ref_high: number | null; flag: string | null }
export const fx22Values = (): Fx22Value[] => (JSON.parse(readFileSync(resolve(import.meta.dirname, '../../fixtures/reports/fx22-digital-pdf-text-layer/expected.json'), 'utf8')) as { values: Fx22Value[] }).values.slice(0, 12);
export const CONFIDENT = 10;
/** Which of the twelve are doubtful (confidence 0): NEUT_PCT and LYMPH_PCT, by position in the fixture's own list. LDL_C stays confident, so its trend has the point. */
const DOUBTFUL = new Set([6, 7]);
/** Routes each value as the upload would, with the SHIPPED floors (O1): ten are confident (confidence 1), two doubtful (confidence 0: positions 6 and 7, NEUT_PCT and LYMPH_PCT). Throws if the digital floor is not set (nothing could be auto-accepted: AC-8 cannot be proved). */
export function routedFx22(): Array<{ v: Fx22Value; status: 'auto_accepted' | 'pending' }> {
  if (shippedThresholds.autoAccept.digital === null) throw new Error('STORY-013 AC-8 needs the O1 floor for digital reports in packages/core/src/extraction/thresholds.json (it is still unset)');
  return fx22Values().map((v, i) => ({ v, status: routeValue({ origin: 'parser', source: 'digital', confidence: DOUBTFUL.has(i) ? 0 : 1, marker_code: v.marker_code, unit_recognised: true, plausible: true, hold: null }, shippedThresholds).verification_status }));
}
export async function seedRouting(db: Db, o: { identity: string; profile: string }): Promise<{ docId: string; ids: Record<string, string>; waiting: number; accepted: number }> {
  const routed = routedFx22();
  const rows: RowSpec[] = routed.map(({ v, status }, i) => ({
    key: v.marker_code, doc: 'A', page: i < 8 ? 1 : 2, box: [0.1, 0.1 + (i % 8) * 0.08, 0.8, 0.03], text: `${v.marker_code} ${v.value_text} ${v.unit}`, marker: v.marker_code, value: v.value_text, unit: v.unit.replace('µ', 'u'),
    norm: v.value, unitNorm: v.unit.replace('µ', 'u'), refText: v.ref_range_text, low: v.ref_low, high: v.ref_high, flag: v.flag, status,
  }));
  const doc = DOCS[0]!;
  const bytes = makeReviewPdf([rows.filter((r) => r.page === 1).map((r) => ({ text: r.text, box: r.box! })), rows.filter((r) => r.page === 2).map((r) => ({ text: r.text, box: r.box! }))], `fx22 ${randomUUID()}`);
  const stored = await uploadStored(db, o.identity, o.profile, bytes, { key: 'A', date: doc.date, pages: 2 });
  await db.exec(rowsSql(rows, { profile: o.profile, verifier: IDS.owner, docs: { A: stored.id }, salt: 7 }));
  const ids = Object.fromEntries(rows.map((r, i) => [r.key, valueId(i, 7)]));
  return { docId: stored.id, ids, waiting: rows.filter((r) => r.status === 'pending').length, accepted: rows.filter((r) => r.status === 'auto_accepted').length };
}

// ------------------------------------------------------------------------------------------------------------ the helpers specs use against the database
export const rowOf = async (db: Db, id: string) => (await db.rows(`select verification_status, coalesce(verified_by::text, ''), (verified_at is not null)::text, raw_text, origin, coalesce(value_original, ''), coalesce(unit_original, ''), coalesce(value_normalised::text, ''), coalesce(marker_code, '') from public.lab_values where id = '${id}'`))[0]!;
/** The `edit` and `confirm` entries of one report, oldest first: ids and the word only (S5-A10 writes one `confirm` per status change and one `edit` per value change). */
export const entriesOf = async (db: Db, documentId: string): Promise<string[]> => (await db.rows(`select action from public.activity_log where document_id = '${documentId}' and action in ('confirm', 'edit') order by at, id`)).map((r) => r[0]!);
/** The synthetic status of every value of a world, by key, as the database has it. */
export async function statusByKey(db: Db, w: ReviewWorld): Promise<Record<string, string>> {
  const rows = await db.rows(`select id, verification_status from public.lab_values where profile_id = '${w.profile}'`);
  const byId = new Map(rows.map((r) => [r[0]!, r[1]!]));
  return Object.fromEntries(Object.entries(w.ids).map(([k, id]) => [k, byId.get(id) ?? 'missing']));
}
