// STORY-108 acceptance, against the real database (S5-A12, qa-lead). It adds to STORY-108.job-to-database.int.test.ts what that file does not read back:
// AC1 the two limits of the printed range and the converted value and unit, AC2 the report and the person of each row, AC8 and AC9 the column limits of the database
// (a field at the limit is stored, one character more refuses the whole write), AC10 and AC11 what Trends shows of an attempt that failed after its values were written.
// The converted value is worked out here from the dictionary's factor, not with the product's converter. Synthetic data only.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createFamilyApi } from '../../../../packages/core/src/family-api.ts';
import { pageImages, pdfMetadata } from '../../../../packages/core/src/pdf/graphics.ts';
import { pageTextsOfYielding } from '../../../../packages/core/src/extraction/index.ts';
import { prepareUpload, type UploadPorts } from '../../../../packages/core/src/extraction/upload-job.ts';
import { shippedThresholds } from '../../../../packages/core/src/extraction/route.ts';
import { valueRows, type ValueRow } from '../../../../packages/core/src/extraction/values.ts';
import type { ExtractedValue } from '../../../../packages/core/src/extraction/extract.ts';
import { markerDictionary } from '../../../../packages/core/src/markers/index.ts';
import { digitalFixtures, textLayer, ws, type ExpectedValue, type Fixture } from '../../../../packages/core/test/golden/harness.ts';
import { PUBLISHABLE_KEY, SUPABASE_URL, openDb, requireEnv } from './helpers/flow.ts';
import { resetSql } from '../../../../e2e/support/seed.ts';
import { buildWorld, type World } from './helpers/slice3.ts';
import { seedStorageWorld, storageEnv, type StorageWorld } from './helpers/storage.ts';

let db: Awaited<ReturnType<typeof openDb>>; let w: World; let s: StorageWorld;
// the server switch as this file found it, put back afterwards (also when a test fails) for the suites that follow on the same stack
let found = '';
beforeAll(async () => { requireEnv(); db = await openDb(); await db.exec(resetSql()); w = await buildWorld(db); s = await seedStorageWorld(db, w); storageEnv(); found = (await db.rows('select auto_accept_enabled::text from app.settings'))[0]![0]!; await db.exec('update app.settings set auto_accept_enabled = true'); }, 180_000);
beforeEach(async () => { await db.exec('delete from public.rate_limit_hits'); });
afterAll(async () => { if (found) await db.exec(`update app.settings set auto_accept_enabled = ${found}`); await db?.close(); });

const api = createFamilyApi({ url: SUPABASE_URL, publishableKey: PUBLISHABLE_KEY });
const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');
const fixtures = digitalFixtures().filter((f) => f.expected.values.length > 0);

/** `breakValuesOnce`: the values are written and the answer is lost, as a connection that drops at that step does. `breakPutOnce`: the values are written and the file transfer then fails. */
function portsOf(fx: Fixture, o: { breakValuesOnce?: boolean; breakPutOnce?: boolean; made?: string[] } = {}): UploadPorts {
  const token = w.M.accessToken;
  let broken = o.breakValuesOnce === true;
  let brokenPut = o.breakPutOnce === true;
  return {
    limits: { maxUploadBytes: null },
    thresholds: { ...shippedThresholds, autoAcceptOn: true },
    engines: {
      strip: async (bytes) => ({ ok: true, bytes, pageCount: (await textLayer(fx)).length }),
      optimise: async () => ({ ok: false }),
      cleanImage: async () => ({ ok: false }),
      pageTexts: async () => pageTextsOfYielding(await textLayer(fx)),
      async layouts(stored, picked) {
        const pages = await textLayer(fx);
        const found = await pageImages(stored);
        return { pages: pages.map((p, i) => ({ ...p, images: undefined, ...(found.ok ? found.pages[i] : null) })), metadata: await pdfMetadata(picked) };
      },
    },
    hash: async (bytes) => sha(bytes),
    api: {
      async createUpload(body) { const r = await api.createUpload(token, body); if (r.ok) o.made?.push(r.documentId); return r; },
      savePages: (id, pages) => api.savePages(token, id, pages),
      async saveValues(rows) {
        const r = await api.saveValues(token, rows);
        if (broken) { broken = false; throw new TypeError('offline'); }
        return r;
      },
      put: async (url, headers, bytes) => (brokenPut ? (brokenPut = false) : (await fetch(url, { method: 'PUT', headers, body: bytes as Uint8Array<ArrayBuffer> })).ok),
      complete: (id) => api.completeUpload(token, id),
    },
    log: () => {},
  };
}
async function prepared(fx: Fixture, ports: UploadPorts) {
  const bytes = new Uint8Array(readFileSync(fx.pdf!));
  const p = await prepareUpload({ profileId: s.pM, docType: fx.expected.document.type, docDate: fx.expected.document.date, labOrHospital: null, doctor: null, isHandwritten: false, file: { type: 'application/pdf', size: bytes.length, read: async () => bytes } }, ports);
  if (!p.ok) throw new Error(`not prepared: ${p.code}`);
  return p;
}

interface Unit { unit: string; factor_to_canonical: number | null }
interface Entry { code: string; canonical_unit: string | null; accepted_units: Unit[] }
const entries = markerDictionary.entries as unknown as Entry[];
/** The dictionary's conversion by its factor. `undefined` where the dictionary gives a formula or does not list the printed spelling: those are the golden unit tests' job (STORY-017). */
function converted(v: ExpectedValue): { value: number; unit: string } | undefined {
  const e = entries.find((x) => x.code === v.marker_code);
  const u = e?.accepted_units.find((x) => ws(x.unit) === ws(v.unit));
  return v.value === null || !e?.canonical_unit || !u || u.factor_to_canonical === null || !/^-?[\d.]+$/.test(v.value_text.trim()) ? undefined : { value: v.value * u.factor_to_canonical, unit: e.canonical_unit };
}
// Clinical rule (docs/clinical/range-scale-mismatch.md at 7134fab1): where size cannot tell which unit a range printed without one is in, it gives no limits (no High or Low
// from it: a wrong one is worse than none). The printed text and the printed flag are kept. Written out here, not read from the product.
// The hold list, every unit of the marker:
const SIZE_CANNOT_DECIDE = new Set(['BILI_INDIRECT', 'FT3', 'VITB12', 'VITD_25OH', 'VITD2_25OH', 'VITD3_25OH', 'URINE_GLUCOSE']);
// Held in one unit only. BILI_TOTAL, BUN, T4_TOTAL and FT4 have a window from cited upper limits, so their limits are kept, except in units too close to another one.
const SIZE_CANNOT_DECIDE_IN: Record<string, RegExp> = { T3_TOTAL: /^(ng\/mL|nmol\/L)$/, T4_TOTAL: /^nmol\/L$/, FT4: /^pmol\/L$/ };
const limitsOf = (v: ExpectedValue) => (SIZE_CANNOT_DECIDE.has(v.marker_code!) || SIZE_CANNOT_DECIDE_IN[v.marker_code!]?.test(v.unit) ? { low: null, high: null } : { low: v.ref_low, high: v.ref_high });
const WINDOWED = new Set(['BILI_TOTAL', 'BUN', 'T4_TOTAL', 'FT4']);
const num = (x: string | null | undefined): number | null => (x === null || x === undefined || x === '' ? null : Number(x));
/** `real` columns keep about seven digits. */
const close = (a: number | null, b: number | null): boolean => (a === null || b === null ? a === b : Math.abs(a - b) <= Math.max(1e-6, Math.abs(b) * 1e-5));

describe('STORY-108 AC1 the range limits and the converted value of every digital fixture', () => {
  let checkedConversions = 0;
  const windowed = new Set<string>();
  it.each(fixtures.map((f) => [f.id, f] as const))('STORY-108 AC1 AC2 %s: both limits, the converted value and unit, the report and the person', async (_id, fx) => {
    const r = await (await prepared(fx, portsOf(fx))).commit();
    expect(r.ok).toBe(true); if (!r.ok) return;
    const rows = (await db.rows(`select marker_code, value_original, ref_low::text, ref_high::text, value_normalised::text, unit_normalised, page_no::text, profile_id::text, ref_range_text, flag from public.lab_values where document_id = '${r.documentId}' and marker_code is not null`))
      .map((x) => ({ marker: x[0]!, value: ws(x[1]), low: num(x[2]), high: num(x[3]), norm: num(x[4]), unit: x[5] ?? '', page: Number(x[6]), person: x[7]!, range: ws(x[8]), flag: x[9] || null }));
    expect(new Set(rows.map((x) => x.person))).toEqual(new Set([s.pM]));
    const wrong: string[] = [];
    const left = [...rows];
    for (const v of fx.expected.values) {
      const i = left.findIndex((x) => x.marker === v.marker_code && x.value === ws(v.value_text) && x.page === v.page);
      if (i < 0) { wrong.push(`${v.marker_code} page ${v.page}: missing`); continue; }
      const [row] = left.splice(i, 1);
      const want = limitsOf(v);
      if (WINDOWED.has(v.marker_code!)) windowed.add(`${v.marker_code} ${want.low === null && want.high === null ? 'no limits' : 'limits kept'}`);
      if (!close(row!.low, want.low) || !close(row!.high, want.high)) wrong.push(`${v.marker_code}: limits ${row!.low}..${row!.high}, expected ${want.low}..${want.high}`);
      if (row!.range !== ws(v.ref_range_text) || row!.flag !== v.flag) wrong.push(`${v.marker_code}: the printed range or flag is not kept`);
      const c = converted(v);
      // for a unitless result the word stored as the unit is not settled; there must be one, or Trends leaves the value out (insights/series.ts)
      if (c) { checkedConversions += 1; const unitOk = /\(unitless\)/.test(c.unit) ? row!.unit !== '' : row!.unit === c.unit; if (!close(row!.norm, c.value) || !unitOk) wrong.push(`${v.marker_code}: converted ${row!.norm} ${row!.unit}, expected ${c.value} ${c.unit}`); }
    }
    expect(wrong).toEqual([]);
  }, 60_000);
  it('STORY-108 AC1 the conversion was really compared', () => expect(checkedConversions).toBeGreaterThan(100));
  it('STORY-108 AC1 the four markers with a window were compared both ways: limits kept, and none for T4 in nmol/L and free T4 in pmol/L', () => {
    expect([...windowed].sort()).toEqual(['BILI_TOTAL limits kept', 'BUN limits kept', 'FT4 limits kept', 'FT4 no limits', 'T4_TOTAL limits kept', 'T4_TOTAL no limits']);
  });
});

/** An uploading report of M's with one page, ready to take values. */
async function emptyReport(tag: string): Promise<string> {
  const c = await api.createUpload(w.M.accessToken, { profile_id: s.pM, size: 100, sha256: sha(Buffer.from(tag)), source_sha256: sha(Buffer.from(tag)), mime: 'application/pdf', doc_type: 'lab_report', doc_date: '2026-06-14', lab_or_hospital: null, doctor: null, page_count: 1, removed_page_count: 0, labels: [], is_handwritten: false });
  if (!c.ok) throw new Error(`no report: ${c.code}`);
  if (!(await api.savePages(w.M.accessToken, c.documentId, [{ page_no: 1, text: 'synthetic page', text_source: 'text_layer' }]))) throw new Error('no page');
  return c.documentId;
}
const extracted = (over: Partial<ExtractedValue> = {}): ExtractedValue => ({ page: 1, bbox: [0.1, 0.1, 0.5, 0.02], raw_text: 'synthetic row', marker_code: null, value_original: '1', unit_original: null, value_normalised: null, unit_normalised: null, ref_range_text: null, ref_low: null, ref_high: null, flag: null, confidence: 0.5, verification_status: 'pending', ...over } as ExtractedValue);
const count = async (id: string): Promise<number> => Number((await db.rows(`select count(*) from public.lab_values where document_id = '${id}'`))[0]![0]);
const LIMITS = [['marker_code', 100], ['value_original', 100], ['unit_original', 50], ['unit_normalised', 50], ['ref_range_text', 200]] as const;

describe('STORY-108 AC8 AC9 the database and the app agree on what fits, and a write is all or nothing', () => {
  it.each(LIMITS)('STORY-108 AC8 AC9 %s: %i characters are stored; one more is left out by the app, and the database would refuse the whole write', async (field, max) => {
    const id = await emptyReport(`limit-${field}`);
    const doc = { documentId: id, profileId: s.pM, takenOn: '2026-06-14' };
    const atLimit = valueRows([extracted({ [field]: 'x'.repeat(max) })], doc);
    expect(atLimit.leftOut).toBe(0);
    const over = extracted({ [field]: 'x'.repeat(max + 1) });
    expect(valueRows([extracted(), over], doc)).toMatchObject({ leftOut: 1 });
    expect(valueRows([extracted(), over], doc).rows).toHaveLength(1);
    const good = atLimit.rows[0]!;
    const bad = { ...good, [field]: 'x'.repeat(max + 1) } as ValueRow;
    expect(await api.saveValues(w.M.accessToken, [good, bad])).toEqual({ ok: false, retry: false });
    expect(await count(id)).toBe(0);
    expect((await api.saveValues(w.M.accessToken, [good])).ok).toBe(true);
    expect(await count(id)).toBe(1);
  }, 60_000);
});

describe('STORY-108 AC10 AC11 a failure after the values were written', () => {
  const read = async (rpc: string, body: Record<string, unknown>): Promise<Record<string, unknown>[]> => {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${rpc}`, { method: 'POST', headers: { apikey: PUBLISHABLE_KEY, 'content-type': 'application/json', authorization: `Bearer ${w.M.accessToken}` }, body: JSON.stringify(body) });
    expect(res.status).toBe(200);
    return (await res.json()) as Record<string, unknown>[];
  };
  const chart = () => read('chart_values', { p_profile: s.pM, p_markers: null });
  const counts = async () => (await read('trends_counts', { p_profile: s.pM })).filter((x) => x.marker_code !== null);

  it.each([['the answer to the values write is lost', { breakValuesOnce: true }], ['the file transfer fails after the values were written', { breakPutOnce: true }]])('STORY-108 AC10 AC11 %s: nothing of the failed attempt is in Trends or waiting; Save again makes one report whose values count once', async (_how, broken) => {
    await db.exec(`delete from public.lab_values where profile_id = '${s.pM}'`);
    const fx = fixtures[0]!; const made: string[] = [];
    const p = await prepared(fx, portsOf(fx, { ...broken, made }));
    expect(await p.commit()).toMatchObject({ ok: false });
    expect(await count(made[0]!)).toBeGreaterThan(0); // the case under test: the rows are there
    expect((await db.rows(`select status from public.documents where id = '${made[0]}'`))[0]![0]).toBe('uploading');
    expect(await chart()).toEqual([]);
    expect(await counts()).toEqual([]);
    const r = await p.commit(); expect(r.ok).toBe(true); if (!r.ok) return;
    expect(made).toHaveLength(2);
    expect(new Set((await chart()).map((v) => v.document_id))).toEqual(new Set([r.documentId]));
    const total = (await counts()).reduce((n, x) => n + Number(x.confirmed_count) + Number(x.unverified_count) + Number(x.pending_count), 0);
    expect(total).toBe(r.values.count);
  }, 60_000);
});
