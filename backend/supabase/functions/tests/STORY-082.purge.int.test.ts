// STORY-082 AC1-3, AC5-7 through the real purge-trash Edge Function against the S3-compatible emulator (slice 4, PR S4-8). Contract: docs/testing/s4/S4-8.md.
//   POST purge-trash with x-job-secret -> 200 {"processed": n} (whole number, no ids); 401 without it; 405 for GET. Anything left undone answers 500 {"error":"purge_incomplete", ...} (AC4, AC8).
// Env as helpers/storage.ts, plus JOB_SECRET. SIGNED_URL_TTL_SECONDS is 3: every link is signed and used inside one test, right before and right after the call.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { openDb, requireEnv } from './helpers/flow.ts';
import { resetSql } from '../../../../e2e/support/seed.ts';
import { buildWorld, type World } from './helpers/slice3.ts';
import { completeUpload, createUpload, pdfBytes, putFile, readJson, signDownload, storageEnv, uploadReq } from './helpers/storage.ts';

let db: Awaited<ReturnType<typeof openDb>>;
let w: World;
const jobSecret = process.env.JOB_SECRET ?? '';
const url = process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321';
const purge = (headers: Record<string, string> = { 'x-job-secret': jobSecret }, method = 'POST') =>
  fetch(`${url}/functions/v1/purge-trash`, { method, headers: { 'content-type': 'application/json', ...headers }, body: method === 'POST' ? '{}' : undefined });

beforeAll(async () => { requireEnv(); if (!jobSecret) throw new Error('JOB_SECRET must be set'); db = await openDb(); await db.exec(resetSql()); w = await buildWorld(db); storageEnv(); }, 180_000);
afterAll(async () => { await db?.close(); });

/** A real document: create-upload, PUT, complete-upload, as the caregiver, for the caregiver's own profile. `big` goes past the routing threshold, so the row says b2. */
async function realDoc(big = false): Promise<{ id: string; provider: string }> {
  await db.exec('delete from public.rate_limit_hits');
  const profile = (await db.rows(`select own_profile_id from public.memberships where account_id = '${w.C.userId}'`))[0]![0]!;
  const bytes = pdfBytes(big ? storageEnv().threshold + 1 : 200);
  const created = await readJson(await createUpload(w.C, uploadReq(profile, bytes)));
  expect((await putFile(created, bytes)).status).toBeLessThan(300);
  expect((await completeUpload(w.C, created.document_id)).status).toBe(200);
  const id = String(created.document_id);
  const provider = (await db.rows(`select storage_provider from public.documents where id = '${id}'`))[0]![0]!;
  return { id, provider };
}
const trashedAgo = (id: string, interval: string) => db.exec(`update public.documents set deleted_at = now() - interval '${interval}', deleted_by = '${w.O.userId}' where id = '${id}'`);
const link = async (id: string) => String((await readJson(await signDownload(w.O, id))).url);
const getStatus = async (u: string) => (await fetch(u)).status;
const count = async (sql: string) => Number((await db.rows(sql))[0]![0]);

describe('STORY-082 the function is gated by the job secret', () => {
  it('STORY-082 no secret, a wrong one, an empty one: 401 and nothing is purged', async () => {
    const d = await realDoc(); await trashedAgo(d.id, '40 days');
    for (const h of [{}, { 'x-job-secret': 'wrong' }, { 'x-job-secret': '' }] as Record<string, string>[]) expect((await purge(h)).status).toBe(401);
    expect(await count(`select count(*) from public.documents where id = '${d.id}'`)).toBe(1);
    expect((await purge({ 'x-job-secret': jobSecret }, 'GET')).status, 'a GET with the right secret').toBe(405);
    expect(await count(`select count(*) from public.documents where id = '${d.id}'`)).toBe(1);
    expect((await purge()).status).toBe(200);
  });
});

describe('STORY-082 the whole job', () => {
  it('STORY-082 AC1, AC2, AC3, AC5, AC6, AC7 deletes the file and row of what is due, on both providers, and nothing else, once', async () => {
    const due = await realDoc();             // R2, trashed 31 days ago
    const dueBig = await realDoc(true);      // B2, trashed 31 days ago
    const young = await realDoc();           // trashed 29 days ago: kept
    const live = await realDoc();            // never trashed, 400 days old: kept
    expect([due.provider, dueBig.provider]).toEqual(['r2', 'b2']);
    await db.exec(`update public.documents set created_at = now() - interval '400 days' where id = '${live.id}'`);
    await db.exec(`insert into public.document_pages (document_id, page_no, text) values ('${due.id}', 1, 'synthetic') on conflict do nothing`);
    await db.exec(`insert into public.lab_values (document_id, profile_id, page_no, raw_text, verification_status) select id, profile_id, 1, 'Synthetic confirmed', 'confirmed' from public.documents where id = '${due.id}'`);
    await db.exec(`insert into public.lab_values (document_id, profile_id, page_no, raw_text, verification_status) select id, profile_id, 1, 'Synthetic pending', 'pending' from public.documents where id = '${due.id}'`);
    // links are signed before the trash: sign-download answers 404 for a trashed document
    const links = { due: await link(due.id), dueBig: await link(dueBig.id), young: await link(young.id), live: await link(live.id) };
    await trashedAgo(due.id, '31 days'); await trashedAgo(dueBig.id, '31 days'); await trashedAgo(young.id, '29 days');
    await db.exec('delete from public.activity_log');

    const res = await purge();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ processed: 2 });

    // the files: gone where due (404), still served where not (200: this also shows the links had not expired)
    expect(await getStatus(links.young)).toBe(200);
    expect(await getStatus(links.live)).toBe(200);
    expect(await getStatus(links.due)).toBe(404);
    expect(await getStatus(links.dueBig)).toBe(404);
    // the rows
    expect(await count(`select count(*) from public.documents where id in ('${due.id}', '${dueBig.id}')`)).toBe(0);
    expect(await count(`select count(*) from public.document_pages where document_id in ('${due.id}', '${dueBig.id}')`)).toBe(0);
    expect(await count(`select count(*) from public.documents where id in ('${young.id}', '${live.id}')`)).toBe(2);
    // AC3: the confirmed value stays, labelled, with no page link; the pending one is gone
    expect(await count(`select count(*) from public.lab_values where raw_text = 'Synthetic confirmed' and source_deleted and document_id is null and page_no is null`)).toBe(1);
    expect(await count(`select count(*) from public.lab_values where raw_text = 'Synthetic pending'`)).toBe(0);
    // AC6: two purge entries, no actor
    expect(await count(`select count(*) from public.activity_log where action = 'purge' and actor_account_id is null and document_id in ('${due.id}', '${dueBig.id}')`)).toBe(2);
    // AC5: a second run changes nothing
    expect(await (await purge()).json()).toEqual({ processed: 0 });
    expect(await count(`select count(*) from public.activity_log where action = 'purge'`)).toBe(2);
  });

  it('STORY-082 an empty Trash is a success: {processed: 0}', async () => {
    await db.exec('delete from public.documents');
    const res = await purge();
    expect([res.status, await res.json()]).toEqual([200, { processed: 0 }]);
  });
});
