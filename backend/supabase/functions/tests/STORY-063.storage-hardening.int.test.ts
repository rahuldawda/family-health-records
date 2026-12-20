// Security review of PR #24 (docs/security/reviews/slice-4-s4-7.md), through the real functions: H1 (the link signs the exact length and type), L3 (the first bytes match the type),
// M1 (too_large), L1 (who may complete), M2 (sign-download limit). Backend-written, not protected. NOT RUN by its author: it needs the functions server, the S3 emulator and the
// stand-in sign-in (CI job `functions`); the same behaviours were checked by hand against a local stack and MinIO (see the PR). Environment: see the storage helpers.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomBytes } from 'node:crypto';
import { openDb, requireEnv } from './helpers/flow.ts';
import { resetSql } from '../../../../e2e/support/seed.ts';
import { buildWorld, type World } from './helpers/slice3.ts';
import { completeUpload, createUpload, readJson, seedStorageWorld, signDownload, uploadReq, type StorageWorld } from './helpers/storage.ts';

let db: Awaited<ReturnType<typeof openDb>>;
let w: World;
let s: StorageWorld;
beforeAll(async () => { requireEnv(); db = await openDb(); await db.exec(resetSql()); w = await buildWorld(db); s = await seedStorageWorld(db, w); }, 180_000);
afterAll(async () => { await db?.close(); });
const pdf = (n: number) => Buffer.concat([Buffer.from('%PDF-1.4\n'), randomBytes(n - 9)]);

describe('STORY-063 H1 the upload link signs the exact length and the type', () => {
  it('STORY-063 H1 a body of another length, or another type, is refused by the provider; the right one is accepted; the answer says which headers to send', async () => {
    const bytes = pdf(64);
    const created = await readJson(await createUpload(w.O, uploadReq(s.pO, bytes)));
    expect(created.headers).toEqual({ 'content-type': 'application/pdf' });
    const url = String(created.url);
    expect((await fetch(url, { method: 'PUT', body: new Uint8Array(pdf(5000)), headers: { 'content-type': 'application/pdf' } })).status, 'longer body').toBeGreaterThanOrEqual(400);
    expect((await fetch(url, { method: 'PUT', body: new Uint8Array(bytes), headers: { 'content-type': 'text/html' } })).status, 'other type').toBeGreaterThanOrEqual(400);
    expect((await fetch(url, { method: 'PUT', body: new Uint8Array(bytes), headers: { 'content-type': 'application/pdf' } })).status).toBeLessThan(300);
  });
});

describe('STORY-063 L3 the first bytes must match the declared type', () => {
  it('STORY-063 L3 a file declared as PDF that does not start with %PDF- is 409 upload_invalid and stays uploading', async () => {
    const bytes = randomBytes(128);
    const created = await readJson(await createUpload(w.O, uploadReq(s.pO, bytes)));
    await fetch(String(created.url), { method: 'PUT', body: new Uint8Array(bytes), headers: { 'content-type': 'application/pdf' } });
    const res = await completeUpload(w.O, created.document_id);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'upload_invalid' });
    expect(await db.rows(`select status from public.documents where id = '${created.document_id}'`)).toEqual([['uploading']]);
  });
});

describe('STORY-063 L7 the hash is checked when length, type and first bytes are right', () => {
  it('STORY-063 L7 other bytes of the declared length, type and first bytes are 409 upload_invalid and the row stays uploading', async () => {
    const declared = pdf(256);
    const created = await readJson(await createUpload(w.O, uploadReq(s.pO, declared)));
    const other = pdf(256); // starts with %PDF-, same length, different content
    expect(other.equals(declared)).toBe(false);
    const put = await fetch(String(created.url), { method: 'PUT', body: new Uint8Array(other), headers: { 'content-type': 'application/pdf' } });
    expect(put.status, 'the signed link accepts a body of the signed length and type').toBeLessThan(300);
    const res = await completeUpload(w.O, created.document_id);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'upload_invalid' });
    expect(await db.rows(`select status from public.documents where id = '${created.document_id}'`)).toEqual([['uploading']]);
  });
});

describe('STORY-063 M1 the size is bounded before anything is written', () => {
  it('STORY-063 M1 a size above 64 MiB is 400 too_large and writes no row', async () => {
    const before = await db.rows(`select count(*) from public.documents`);
    const res = await createUpload(w.O, { ...uploadReq(s.pO, pdf(64)), size: 64 * 1024 * 1024 + 1 });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'too_large' });
    expect(await db.rows(`select count(*) from public.documents`)).toEqual(before);
  });
});

describe('STORY-063 L1 only the uploader or the owner finishes an upload', () => {
  it('STORY-063 L1 a caregiver cannot complete a member\'s upload (403); the owner and the uploader pass the check and meet the missing object (409)', async () => {
    const created = await readJson(await createUpload(w.M, uploadReq(s.pM, pdf(64))));
    expect((await completeUpload(w.C, created.document_id)).status).toBe(403);
    expect((await completeUpload(w.O, created.document_id)).status).toBe(409);
    expect((await completeUpload(w.M, created.document_id)).status).toBe(409);
  });
});

describe('STORY-063 M2 sign-download is limited per account', () => {
  it('STORY-063 M2 the 301st link of the hour is 429 and writes no view entry', async () => {
    await db.exec(`insert into public.rate_limit_hits (key_hash, window_start, hits)
      values (sha256(convert_to('sign_download:${w.V.userId}', 'UTF8')), to_timestamp(floor(extract(epoch from now()) / 3600) * 3600), 300)
      on conflict (key_hash, window_start) do update set hits = 300`);
    await db.exec(`delete from public.activity_log where action = 'view'`);
    const res = await signDownload(w.V, s.dXC);
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: 'rate_limited' });
    expect(await db.rows(`select count(*) from public.activity_log where action = 'view'`)).toEqual([['0']]);
  });
});
