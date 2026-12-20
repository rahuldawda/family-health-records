// STORY-099 (slice 4, PR S4-7): the daily usage job's function also reports the bytes of documents per provider, so the alert (STORY-099 AC6) can count them.
//   POST ops-usage with the job secret -> 200 {db_bytes, r2_bytes, b2_docs_bytes}: three integers. r2_bytes = sum of size_bytes of documents with storage_provider 'r2', live and trashed;
//   b2_docs_bytes = the same for 'b2' (documents-overflow only: the db-backups bucket is measured by the job itself). Nothing but totals: no id, no count of people.
// Needs `supabase start`, `supabase functions serve`. Env: SUPABASE_URL, JOB_SECRET, WATCHDOG_SECRET, SUPABASE_DB_URL. Contract: docs/testing/SLICE4B_ACCEPTANCE.md section S4-7.
// The protected STORY-099.ops-usage.int.test.ts says "exactly {db_bytes}": amend-ops-usage-keys.mjs changes that one expectation (S4-7 amendment).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { openDb, requireEnv } from './helpers/flow.ts';
import { resetSql } from '../../../../e2e/support/seed.ts';
import { buildWorld, type World } from './helpers/slice3.ts';
import { seedDoc, seedStorageWorld, type StorageWorld } from './helpers/storage.ts';

const url = process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321';
const jobSecret = process.env.JOB_SECRET ?? '';
const post = (headers: Record<string, string>) => fetch(`${url}/functions/v1/ops-usage`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: '{}' });
let db: Awaited<ReturnType<typeof openDb>>;
let w: World;
let s: StorageWorld;
beforeAll(async () => {
  requireEnv();
  if (!jobSecret) throw new Error('JOB_SECRET must be set');
  db = await openDb(); await db.exec(resetSql()); w = await buildWorld(db); s = await seedStorageWorld(db, w);
}, 180_000);
afterAll(async () => { await db?.close(); });
const usage = async () => (await (await post({ 'x-job-secret': jobSecret })).json()) as Record<string, number>;

describe('STORY-099 ops-usage reports documents per provider', () => {
  it('STORY-099 the answer is exactly {db_bytes, r2_bytes, b2_docs_bytes}, all integers, and still 401 without the job secret', async () => {
    const res = await post({ 'x-job-secret': jobSecret });
    expect(res.status).toBe(200);
    const b = (await res.json()) as Record<string, unknown>;
    expect(Object.keys(b).sort()).toEqual(['b2_docs_bytes', 'db_bytes', 'r2_bytes']);
    for (const v of Object.values(b)) expect(Number.isInteger(v)).toBe(true);
    expect((await post({})).status).toBe(401);
    expect((await post({ 'x-job-secret': 'wrong' })).status).toBe(401);
  });

  it('STORY-099 AC5 r2_bytes and b2_docs_bytes are the sums of size_bytes by provider, live and trashed, and nothing else', async () => {
    await db.exec(`delete from public.documents`);
    expect(await usage()).toMatchObject({ r2_bytes: 0, b2_docs_bytes: 0 });
    await seedDoc(db, { profile: s.pO, by: w.O.userId, size: 5_000_000_000, provider: 'r2' });
    await seedDoc(db, { profile: s.pO, by: w.O.userId, size: 1234, provider: 'r2', trashed: true });
    await seedDoc(db, { profile: s.pO, by: w.O.userId, size: 77, provider: 'b2' });
    await seedDoc(db, { profile: s.pO2, by: w.O2.userId, size: 8, provider: 'b2' });
    expect(await usage()).toMatchObject({ r2_bytes: 5_000_001_234, b2_docs_bytes: 85 });
  });

  it('STORY-099 a purged document (its row deleted) is no longer counted', async () => {
    await db.exec(`delete from public.documents`);
    const id = await seedDoc(db, { profile: s.pO, by: w.O.userId, size: 500, provider: 'r2' });
    expect((await usage()).r2_bytes).toBe(500);
    await db.exec(`delete from public.documents where id = '${id}'`);
    expect((await usage()).r2_bytes).toBe(0);
  });
});
