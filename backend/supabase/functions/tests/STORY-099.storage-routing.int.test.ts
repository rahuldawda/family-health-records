// STORY-099 AC1-AC3 through the real create-upload and sign-download functions (docs/testing/SLICE4B_ACCEPTANCE.md section S4-7).
// R2 bytes in use = the sum of documents.size_bytes with storage_provider 'r2', live AND trashed. A file goes to R2 while (in use + incoming) <= R2_ROUTING_THRESHOLD_BYTES, else to B2
// `documents-overflow`; the row records the provider; downloads are signed for the provider recorded on the row. The tests seed usage by inserting rows (no objects are needed)
// and read R2_ROUTING_THRESHOLD_BYTES, R2_BUCKET and B2_DOCS_BUCKET from their own environment, which must be the functions server's (helpers/storage.ts).
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { openDb, requireEnv } from './helpers/flow.ts';
import { resetSql } from '../../../../e2e/support/seed.ts';
import { buildWorld, type World } from './helpers/slice3.ts';
import { createUpload, parts, readJson, seedDoc, seedStorageWorld, signDownload, storageEnv, uploadReq, type StorageWorld } from './helpers/storage.ts';

let db: Awaited<ReturnType<typeof openDb>>;
let w: World;
let s: StorageWorld;
const E = () => storageEnv();
beforeAll(async () => { requireEnv(); db = await openDb(); await db.exec(resetSql()); w = await buildWorld(db); s = await seedStorageWorld(db, w); E(); }, 180_000);
afterAll(async () => { await db?.close(); });
beforeEach(async () => { await db.exec(`delete from public.documents`); await db.exec('delete from public.rate_limit_hits'); });

/** An upload of `size` bytes for the owner's own profile; returns the provider the row records and the URL's bucket. */
async function upload(size: number) {
  const res = await createUpload(w.O, { ...uploadReq(s.pO), size });
  expect(res.status, `size ${size}`).toBe(200);
  const b = await readJson(res);
  const row = (await db.rows(`select storage_provider from public.documents where id = '${b.document_id}'`))[0]![0]!;
  const u = parts(String(b.url));
  return { provider: row, onR2: `${u.host}${u.path}`.includes(E().r2Bucket), onB2: `${u.host}${u.path}`.includes(E().b2Bucket) };
}
const seedR2 = (bytes: number, trashed = false) => seedDoc(db, { profile: s.pO, by: w.O.userId, size: bytes, provider: 'r2', trashed });

describe('STORY-099 routing R2 then B2', () => {
  it('STORY-099 edge: with nothing stored the first file goes to R2, and the row says r2 and the link is for the R2 bucket', async () => {
    const r = await upload(1000);
    expect(r).toEqual({ provider: 'r2', onR2: true, onB2: false });
  });

  it('STORY-099 AC1 at exactly the threshold (in use + incoming = threshold) the link is for R2 and the row records r2', async () => {
    const t = E().threshold;
    await seedR2(t - 1000);
    expect(await upload(1000)).toEqual({ provider: 'r2', onR2: true, onB2: false });
  });

  it('STORY-099 AC2 at threshold + 1 byte the link is for B2 documents-overflow and the row records b2', async () => {
    const t = E().threshold;
    await seedR2(t - 1000);
    expect(await upload(1001)).toEqual({ provider: 'b2', onR2: false, onB2: true });
  });

  it('STORY-099 AC2 one file larger than the whole threshold goes to B2 even when R2 is empty (no size cap is set in slice 4, S4-Q6)', async () => {
    const r = await upload(E().threshold + 1);
    expect(r.provider).toBe('b2');
  });

  it('STORY-099 AC5 AC1 trashed documents on R2 still count: the same upload that fits when they are not there goes to B2 when they are', async () => {
    const t = E().threshold;
    await seedR2(t - 1000, true);
    expect(await upload(1001)).toEqual({ provider: 'b2', onR2: false, onB2: true });
  });

  it('STORY-099 AC5 bytes on B2 do not count against R2: a large b2 row leaves the next file on R2', async () => {
    await seedDoc(db, { profile: s.pO, by: w.O.userId, size: E().threshold * 2, provider: 'b2' });
    expect((await upload(1000)).provider).toBe('r2');
  });

  it('STORY-099 AC1 the routing follows what is stored, not a counter: after the R2 rows are removed the next file goes back to R2', async () => {
    const t = E().threshold;
    await seedR2(t);
    expect((await upload(1)).provider).toBe('b2');
    await db.exec(`delete from public.documents`);
    expect((await upload(1)).provider).toBe('r2');
  });
});

describe('STORY-099 AC3 downloads are signed for the provider recorded on the row', () => {
  it('STORY-099 AC3 a document on R2 and a document on B2 each get a link for their own bucket', async () => {
    const onR2 = await seedDoc(db, { profile: s.pO, by: w.O.userId, provider: 'r2' });
    const onB2 = await seedDoc(db, { profile: s.pO, by: w.O.userId, provider: 'b2' });
    const a = parts(String((await readJson(await signDownload(w.O, onR2))).url));
    const b = parts(String((await readJson(await signDownload(w.O, onB2))).url));
    expect(`${a.host}${a.path}`.includes(E().r2Bucket)).toBe(true);
    expect(`${a.host}${a.path}`.includes(E().b2Bucket)).toBe(false);
    expect(`${b.host}${b.path}`.includes(E().b2Bucket)).toBe(true);
    expect(`${b.host}${b.path}`.includes(E().r2Bucket)).toBe(false);
  });

  it('STORY-099 AC3 the object key in each link is the row\'s object_key, whatever the provider', async () => {
    const id = await seedDoc(db, { profile: s.pO, by: w.O.userId, provider: 'b2' });
    const key = (await db.rows(`select object_key from public.documents where id = '${id}'`))[0]![0]!;
    const u = parts(String((await readJson(await signDownload(w.O, id))).url));
    expect(u.path.split('/').filter(Boolean).pop()).toBe(key);
  });

  it('STORY-099 AC3 the download link carries a generic file name, never the object key or a document field', async () => {
    const id = await seedDoc(db, { profile: s.pO, by: w.O.userId });
    const u = parts(String((await readJson(await signDownload(w.O, id))).url));
    const disp = u.query['response-content-disposition'] ?? '';
    expect(disp).toMatch(/attachment|inline/);
    expect(disp).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}/);
  });
});
