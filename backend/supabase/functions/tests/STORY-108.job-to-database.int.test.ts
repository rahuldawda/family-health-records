// STORY-108 (S5-A12): a synthetic digital report goes through the real upload job, the real client (`createFamilyApi`), create-upload, PostgREST with the caller's token, the object stand-in and
// complete-upload, and the database then holds the values of its expected.json, read back as the chart reads them (`chart_values`). Every digital fixture with results is saved.
// The text of a page is read by the golden tests' PDF.js adapter and the images by the product's own `pageImages`. The strip and the optimiser are stood in for (the file is stored as it is): they
// have their own tests, and the web e2e runs the real ones. Synthetic data only; nothing here says anything about accuracy on real reports.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createFamilyApi } from '../../../../packages/core/src/family-api.ts';
import { pageImages, pdfMetadata } from '../../../../packages/core/src/pdf/graphics.ts';
import { pageTextsOfYielding } from '../../../../packages/core/src/extraction/index.ts';
import { shippedThresholds } from '../../../../packages/core/src/extraction/route.ts';
import { prepareUpload, type UploadOutcome, type UploadPorts } from '../../../../packages/core/src/extraction/upload-job.ts';
import { digitalFixtures, textLayer, ws, type Fixture } from '../../../../packages/core/test/golden/harness.ts';
import { PUBLISHABLE_KEY, SUPABASE_URL, openDb, requireEnv } from './helpers/flow.ts';
import { resetSql } from '../../../../e2e/support/seed.ts';
import { buildWorld, type World } from './helpers/slice3.ts';
import { seedStorageWorld, storageEnv, type StorageWorld } from './helpers/storage.ts';

let db: Awaited<ReturnType<typeof openDb>>; let w: World; let s: StorageWorld;
beforeAll(async () => { requireEnv(); db = await openDb(); await db.exec(resetSql()); w = await buildWorld(db); s = await seedStorageWorld(db, w); storageEnv(); }, 180_000);
beforeEach(async () => { await db.exec('delete from public.rate_limit_hits'); });
// this file proves the path with both switches on (the server's here, the device's in portsOf) and sets the server's both ways; the value it found is put back afterwards, also when a test fails
let found = '';
beforeAll(async () => { found = (await db.rows('select auto_accept_enabled::text from app.settings'))[0]![0]!; await db.exec('update app.settings set auto_accept_enabled = true'); });
afterAll(async () => { if (found) await db.exec(`update app.settings set auto_accept_enabled = ${found}`); await db?.close(); });

const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');
const api = createFamilyApi({ url: SUPABASE_URL, publishableKey: PUBLISHABLE_KEY });
const fixtures = digitalFixtures().filter((f) => f.expected.values.length > 0);

/** The ports an app gives the job, with the real client and the real database behind them. */
function portsOf(fx: Fixture, o: { loseCompleteAnswer?: boolean } = {}): UploadPorts {
  const token = w.M.accessToken;
  let lose = o.loseCompleteAnswer === true ? 2 : 0;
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
      createUpload: (body) => api.createUpload(token, body),
      savePages: (id, pages) => api.savePages(token, id, pages),
      saveValues: (rows) => api.saveValues(token, rows),
      put: async (url, headers, bytes) => (await fetch(url, { method: 'PUT', headers, body: bytes as Uint8Array<ArrayBuffer> })).ok,
      async complete(id) {
        const r = await api.completeUpload(token, id);
        // the request reaches the server and its answer is lost on the way back
        if (lose > 0) { lose--; throw new TypeError('offline'); }
        return r;
      },
    },
    log: () => {},
  };
}

async function prepared(fx: Fixture, ports: UploadPorts) {
  const bytes = new Uint8Array(readFileSync(fx.pdf!));
  const p = await prepareUpload({ profileId: s.pM, docType: 'lab_report', docDate: fx.expected.document.date, labOrHospital: null, doctor: null, isHandwritten: false, file: { type: 'application/pdf', size: bytes.length, read: async () => bytes } }, ports);
  if (!p.ok) throw new Error(`not prepared: ${p.code}`);
  return p;
}
const save = async (fx: Fixture): Promise<UploadOutcome> => (await prepared(fx, portsOf(fx))).commit();

interface Row { marker: string; value: string; unit: string; range: string; flag: string; page: number }
const byRow = (a: Row, b: Row) => a.page - b.page || a.marker.localeCompare(b.marker) || a.value.localeCompare(b.value);
const expectedRows = (fx: Fixture): Row[] => fx.expected.values.map((v) => ({ marker: v.marker_code, value: ws(v.value_text), unit: ws(v.unit), range: ws(v.ref_range_text), flag: v.flag ?? '', page: v.page })).sort(byRow);
const storedRows = async (id: string): Promise<Row[]> =>
  (await db.rows(`select coalesce(marker_code, ''), value_original, coalesce(unit_original, ''), coalesce(ref_range_text, ''), coalesce(flag, ''), page_no from public.lab_values where document_id = '${id}'`))
    .map((r) => ({ marker: r[0]!, value: ws(r[1]), unit: ws(r[2]), range: ws(r[3]), flag: r[4]!, page: Number(r[5]) })).sort(byRow);

describe('STORY-108 AC1 the values of every digital fixture are in the database exactly', () => {
  it('STORY-108 AC1 there are digital fixtures with results to save', () => expect(fixtures.length).toBeGreaterThanOrEqual(20));
  it.each(fixtures.map((f) => [f.id, f] as const))('STORY-108 AC1 %s: the stored rows are its expected.json values, on their pages, and the report is ready', async (_id, fx) => {
    const r = await save(fx);
    expect(r.ok).toBe(true); if (!r.ok) return;
    // a printed row for a test outside the dictionary (fx12: colour, specific gravity and the like) carries no expected value: it is stored with no marker, and waits to be checked
    const stored = await storedRows(r.documentId);
    expect(stored.filter((x) => x.marker !== '')).toEqual(expectedRows(fx));
    expect(await db.rows(`select count(*) from public.lab_values where document_id = '${r.documentId}' and marker_code is null and verification_status <> 'pending'`)).toEqual([['0']]);
    expect(r.values).toMatchObject({ state: 'saved', count: stored.length, unreadPages: 0, unreadRows: 0, dated: true });
    expect((await db.rows(`select status from public.documents where id = '${r.documentId}'`))[0]![0]).toBe('ready');
    // every value of a born-digital page says where it came from
    expect(await db.rows(`select distinct origin, (bbox is not null), (confidence is not null), taken_on::text from public.lab_values where document_id = '${r.documentId}'`)).toEqual([['parser', 'true', 'true', fx.expected.document.date]]);
    expect((await db.rows(`select distinct text_source from public.document_pages where document_id = '${r.documentId}'`))).toEqual([['text_layer']]);
  }, 60_000);
});

describe('STORY-108 AC4 what the server accepts, and what the chart reads', () => {
  const fx = fixtures[0]!;
  // the one read path of Trends: `rpc/chart_values` by POST, with the person's own token
  const chart = async (id: string) => {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/chart_values`, { method: 'POST', headers: { apikey: PUBLISHABLE_KEY, 'content-type': 'application/json', authorization: `Bearer ${w.M.accessToken}` }, body: JSON.stringify({ p_profile: s.pM, p_markers: null }) });
    expect(res.status).toBe(200);
    return ((await res.json()) as { document_id: string; marker_code: string; value_original: string; verification_status: string }[]).filter((v) => v.document_id === id);
  };

  it('STORY-108 AC4 with the server switch off every value waits: the screen count says so and the chart reads none of them', async () => {
    await db.exec('update app.settings set auto_accept_enabled = false');
    const r = await save(fx); expect(r.ok).toBe(true); if (!r.ok) return;
    expect(r.values.toCheck).toBe(r.values.count);
    expect(await db.rows(`select distinct verification_status::text from public.lab_values where document_id = '${r.documentId}'`)).toEqual([['pending']]);
    expect((await chart(r.documentId)).filter((v) => v.verification_status !== 'pending')).toEqual([]);
  }, 60_000);

  it('STORY-108 AC4 with the switch on the accepted values are what the chart reads, and the rest are counted as waiting', async () => {
    await db.exec('update app.settings set auto_accept_enabled = true');
    const r = await save(fx); expect(r.ok).toBe(true); if (!r.ok) return;
    const read = (await chart(r.documentId)).filter((v) => v.verification_status === 'auto_accepted');
    expect(read.length).toBeGreaterThan(0);
    expect(read.length).toBe(r.values.count - r.values.toCheck);
    const wanted = new Set(fx.expected.values.map((v) => `${v.marker_code} ${ws(v.value_text)}`));
    for (const v of read) expect(wanted.has(`${v.marker_code} ${ws(v.value_original)}`)).toBe(true);
  }, 60_000);
});

describe('STORY-108 AC11 a lost answer makes nothing twice', () => {
  it('STORY-108 AC11 the answer of the last step is lost: the next Save settles it, and there is one ready report with its values once', async () => {
    const fx = fixtures[1]!;
    const before = Number((await db.rows('select count(*) from public.documents'))[0]![0]);
    const p = await prepared(fx, portsOf(fx, { loseCompleteAnswer: true }));
    expect(await p.commit()).toEqual({ ok: false, code: 'unconfirmed' });
    const r = await p.commit(); expect(r.ok).toBe(true); if (!r.ok) return;
    expect(Number((await db.rows('select count(*) from public.documents'))[0]![0])).toBe(before + 1);
    expect(await storedRows(r.documentId)).toEqual(expectedRows(fx));
  }, 60_000);
});
