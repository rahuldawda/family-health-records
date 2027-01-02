// STORY-108 (S5-A12), OD-036: the device ships with auto-accept ON and the SERVER switch is the one real switch. With the server off, every value a confident device sends is stored
// `pending`: it is in "Values to check", no chart reads it, and the saved screen (the same lines on web and Android) says nothing is in Trends. Real stack, synthetic reports only.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createFamilyApi } from '../../../../packages/core/src/family-api.ts';
import { createReviewApi } from '../../../../packages/core/src/review/api.ts';
import { pageImages, pdfMetadata } from '../../../../packages/core/src/pdf/graphics.ts';
import { pageTextsOfYielding } from '../../../../packages/core/src/extraction/index.ts';
import { shippedThresholds } from '../../../../packages/core/src/extraction/route.ts';
import { prepareUpload, type UploadPorts } from '../../../../packages/core/src/extraction/upload-job.ts';
import { valueLines } from '../../../../packages/core/src/extraction/value-lines.ts';
import { digitalFixtures, textLayer, type Fixture } from '../../../../packages/core/test/golden/harness.ts';
import { PUBLISHABLE_KEY, SUPABASE_URL, openDb, requireEnv } from './helpers/flow.ts';
import { resetSql } from '../../../../e2e/support/seed.ts';
import { buildWorld, type World } from './helpers/slice3.ts';
import { seedStorageWorld, storageEnv, type StorageWorld } from './helpers/storage.ts';

let db: Awaited<ReturnType<typeof openDb>>; let w: World; let s: StorageWorld;
// the server switch as this file found it, put back afterwards (also when a test fails) for the suites that follow on the same stack
let found = '';
beforeAll(async () => { requireEnv(); db = await openDb(); await db.exec(resetSql()); w = await buildWorld(db); s = await seedStorageWorld(db, w); storageEnv(); found = (await db.rows('select auto_accept_enabled::text from app.settings'))[0]![0]!; await db.exec('update app.settings set auto_accept_enabled = false'); }, 180_000);
beforeEach(async () => { await db.exec('delete from public.rate_limit_hits'); });
afterAll(async () => { if (found) await db.exec(`update app.settings set auto_accept_enabled = ${found}`); await db?.close(); });

const api = createFamilyApi({ url: SUPABASE_URL, publishableKey: PUBLISHABLE_KEY });
const review = createReviewApi({ url: SUPABASE_URL, publishableKey: PUBLISHABLE_KEY });
const fixtures = digitalFixtures().filter((f) => f.expected.values.length > 0 && f.expected.document.type === 'lab_report' && f.expected.document.date);

/** The device exactly as it is meant to ship: the shipped floors with its switch on. `asked` records what it proposed. */
function portsOf(fx: Fixture, asked: string[]): UploadPorts {
  const token = w.M.accessToken;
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
    hash: async (bytes) => createHash('sha256').update(bytes).digest('hex'),
    api: {
      createUpload: (body) => api.createUpload(token, body),
      savePages: (id, pages) => api.savePages(token, id, pages),
      saveValues: (rows) => { asked.push(...rows.map((r) => r.verification_status)); return api.saveValues(token, rows); },
      put: async (url, headers, bytes) => (await fetch(url, { method: 'PUT', headers, body: bytes as Uint8Array<ArrayBuffer> })).ok,
      complete: (id) => api.completeUpload(token, id),
    },
    log: () => {},
  };
}

describe('STORY-108 the device on and the server off', () => {
  let proposed = 0;
  it.each(fixtures.slice(0, 6).map((f) => [f.id, f] as const))('STORY-108 AC4 %s: every value is in Values to check, no chart reads one, and no line says one is in Trends', async (_id, fx) => {
    const asked: string[] = [];
    const bytes = new Uint8Array(readFileSync(fx.pdf!));
    const p = await prepareUpload({ profileId: s.pM, docType: 'lab_report', docDate: fx.expected.document.date, labOrHospital: null, doctor: null, isHandwritten: false, file: { type: 'application/pdf', size: bytes.length, read: async () => bytes } }, portsOf(fx, asked));
    if (!p.ok) throw new Error(`not prepared: ${p.code}`);
    const r = await p.commit();
    expect(r.ok).toBe(true); if (!r.ok) return;
    proposed += asked.filter((x) => x === 'auto_accepted').length;

    const stored = await db.rows(`select id::text, verification_status::text from public.lab_values where document_id = '${r.documentId}' order by id`);
    expect(stored.length).toBe(asked.length);
    expect(stored.filter((x) => x[1] !== 'pending')).toEqual([]);

    const listed = await review.load(w.M.accessToken, s.pM);
    expect(listed.ok).toBe(true); if (!listed.ok) return;
    expect(listed.values.filter((v) => v.documentId === r.documentId && v.status === 'pending').map((v) => v.id).sort()).toEqual(stored.map((x) => x[0]));

    const chart = await fetch(`${SUPABASE_URL}/rest/v1/rpc/chart_values`, { method: 'POST', headers: { apikey: PUBLISHABLE_KEY, 'content-type': 'application/json', authorization: `Bearer ${w.M.accessToken}` }, body: JSON.stringify({ p_profile: s.pM }) });
    expect(chart.status).toBe(200);
    // none of this document's values, whatever status it might be shown with (security N7)
    const mine = new Set(stored.map((x) => x[0]));
    expect(((await chart.json()) as { id: string; document_id: string }[]).filter((v) => v.document_id === r.documentId || mine.has(v.id))).toEqual([]);

    expect(r.values.toCheck).toBe(r.values.count);
    const lines = valueLines({ kind: 'pdf', values: r.values });
    // one line says that all of them wait, with the number that is stored; it stands in place of "read" and "waiting" (STORY-122)
    expect(lines.filter((l) => ['allWaiting', 'waiting', 'read'].includes(l.kind))).toEqual([expect.objectContaining({ kind: 'allWaiting', count: stored.length })]);
    const kinds = lines.map((l) => l.kind);
    expect(kinds.filter((k) => k === 'allInTrends' || k === 'someInTrends')).toEqual([]);
  }, 120_000);

  // the control: without it the cases above would pass with the device off too (a report whose values are all held proposes none, which is fine)
  it('STORY-108 AC4 the device did propose accepted values in these reports', () => { expect(proposed).toBeGreaterThan(10); });
});
