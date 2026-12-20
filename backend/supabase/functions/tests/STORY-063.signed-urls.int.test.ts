// STORY-063 AC1-AC9 and ADR-004 decision 2 through the real Edge Functions against the S3-compatible emulator (docs/testing/SLICE4B_ACCEPTANCE.md section S4-7).
//   POST create-upload {profile_id, size, sha256, source_sha256, mime} -> 200 {document_id, url, expires_in}; the url is a presigned PUT; the row is inserted with status 'uploading'
//        403 {error:'forbidden'} (the caller can see the profile, the role denies the upload), 404 {error:'not_found'} (the profile is not visible), 400 {error:'unsupported_type'}
//        for any mime other than PDF, JPEG, PNG, WebP, 400 {error:'bad_request'} for a body that is not exactly those five fields (size a positive integer, hashes 64 hex), 401 {error:'unauthorized'}
//   POST complete-upload {document_id} -> 200 {status:'ready'}; 409 {error:'upload_invalid'} when the object is missing or its size or SHA-256 differs from the row (the row stays 'uploading')
//   POST sign-download {document_id} -> 200 {url, expires_in} (a presigned GET); 404 {error:'not_found'} when RLS returns nothing (never 403)
// Env: see helpers/storage.ts. SIGNED_URL_TTL_SECONDS must be small (3) so the expiry test can wait for it.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { openDb, requireEnv } from './helpers/flow.ts';
import { resetSql } from '../../../../e2e/support/seed.ts';
import { buildWorld, type Actor, type World } from './helpers/slice3.ts';
import { completeUpload, createUpload, parts, pdfBytes, readJson, seedStorageWorld, sha, signDownload, storageEnv, uploadReq, type StorageWorld } from './helpers/storage.ts';

let db: Awaited<ReturnType<typeof openDb>>;
let w: World;
let s: StorageWorld;
const E = () => storageEnv();
beforeAll(async () => { requireEnv(); db = await openDb(); await db.exec(resetSql()); w = await buildWorld(db); s = await seedStorageWorld(db, w); E(); }, 180_000);
beforeEach(async () => { await db.exec('delete from public.rate_limit_hits'); }); // create-upload allows 50 an hour per account (S4-3); every test starts from an empty counter
afterAll(async () => { await db?.close(); });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const who = (): Array<[string, Actor]> => [['O', w.O], ['C', w.C], ['M', w.M], ['V', w.V]];

describe('STORY-063 downloads follow the view rule', () => {
  it('STORY-063 AC1 O, C, M and V each get a download link for D_X_C and D_M_M', async () => {
    for (const [name, a] of who()) for (const doc of [s.dXC, s.dMM]) {
      const res = await signDownload(a, doc);
      expect(res.status, `${name} ${doc}`).toBe(200);
      const b = await readJson(res);
      expect(typeof b.url).toBe('string');
      expect(new URL(String(b.url)).protocol).toMatch(/^https?:$/);
    }
  });

  it('STORY-063 AC2 for D_2 (another family) each of them gets 404 and no link, the same answer as for an id that does not exist', async () => {
    for (const [name, a] of who()) {
      for (const doc of [s.d2, '00000000-0000-0000-0000-0000000000f7']) {
        const res = await signDownload(a, doc);
        expect(res.status, `${name} ${doc}`).toBe(404);
        expect(await res.json()).toEqual({ error: 'not_found' });
      }
    }
  });

  it('STORY-063 a document of a profile the viewer cannot read (a managed adult whose consent was withdrawn) is a 404 too, not a 403', async () => {
    const hidden = (await db.rows(`select documents.id from public.documents where profile_id = '${s.pX}' limit 1`))[0]![0]!;
    await db.exec(`update public.consent_records set withdrawn_at = now() where subject_profile_id = '${s.pX}'`);
    try {
      expect((await signDownload(w.M, hidden)).status).toBe(404);
      expect((await signDownload(w.O, hidden)).status, 'the owner may still see it').toBe(200);
    } finally { await db.exec(`update public.consent_records set withdrawn_at = null where subject_profile_id = '${s.pX}'`); }
  });

  it('STORY-063 AC5 no session, a garbage token and the publishable key alone are 401 for every function', async () => {
    for (const fn of [(a: null) => signDownload(a, s.dXC), (a: null) => createUpload(a, uploadReq(s.pO)), (a: null) => completeUpload(a, s.dXC)]) {
      expect((await fn(null)).status).toBe(401);
    }
    expect((await signDownload({ accessToken: 'not.a.jwt' }, s.dXC)).status).toBe(401);
    expect((await createUpload({ accessToken: 'eyJhbGciOiJIUzI1NiJ9.eyJleHAiOjF9.x' }, uploadReq(s.pO))).status, 'an expired token').toBe(401);
    expect((await signDownload({ accessToken: process.env.SUPABASE_PUBLISHABLE_KEY ?? 'k' }, s.dXC)).status).toBe(401);
  });
});

describe('STORY-063 uploads follow the STORY-059 matrix', () => {
  const allowed = (role: string, profile: 'pO' | 'pC' | 'pM' | 'pV' | 'pX') => (role === 'O' || role === 'C') || (role === 'M' && profile === 'pM');
  it('STORY-063 AC3 a link is issued exactly where STORY-059 says allowed (owner and caregiver: all five profiles; member: P_M only; viewer: none) and 403 forbidden everywhere else', async () => {
    for (const [name, a] of who()) {
      for (const p of ['pO', 'pC', 'pM', 'pV', 'pX'] as const) {
        const res = await createUpload(a, uploadReq(s[p]));
        if (allowed(name, p)) {
          expect(res.status, `${name} -> ${p}`).toBe(200);
          expect(typeof (await readJson(res)).url).toBe('string');
        } else {
          expect(res.status, `${name} -> ${p}`).toBe(403);
          expect(await res.json()).toEqual({ error: 'forbidden' });
        }
      }
    }
  });

  it('STORY-063 AC4 for P_O2 (another family) the four get 404, not 403, and nothing is written', async () => {
    const before = await db.rows(`select count(*) from public.documents`);
    for (const [name, a] of who()) {
      const res = await createUpload(a, uploadReq(s.pO2));
      expect(res.status, name).toBe(404);
      expect(await res.json()).toEqual({ error: 'not_found' });
    }
    expect(await db.rows(`select count(*) from public.documents`)).toEqual(before);
  });

  it('STORY-063 the request is checked: other types, a size that is not a positive integer, bad hashes and extra fields are 400 and write nothing', async () => {
    const before = await db.rows(`select count(*) from public.documents`);
    const good = uploadReq(s.pO);
    for (const bad of [{ ...good, mime: 'text/html' }, { ...good, mime: 'application/x-msdownload' }, { ...good, size: 0 }, { ...good, size: -5 }, { ...good, size: 1.5 }, { ...good, sha256: 'xyz' }, { ...good, source_sha256: '' }, { ...good, extra: 1 }]) {
      expect((await createUpload(w.O, bad)).status, JSON.stringify(bad)).toBe(400);
    }
    for (const ok of ['application/pdf', 'image/jpeg', 'image/png', 'image/webp']) expect((await createUpload(w.O, { ...uploadReq(s.pO), mime: ok })).status, ok).toBe(200);
    expect(Number((await db.rows(`select count(*) from public.documents`))[0]![0]) - Number(before[0]![0])).toBe(4);
  });
});

describe('STORY-063 AC6 AC7 the links, the keys, and the round trip through the emulator', () => {
  it('STORY-063 AC6 an upload link and a download link expire within 300 seconds, as read from the signed URL (X-Amz-Expires, X-Amz-Date), and the body says so too', async () => {
    const up = await createUpload(w.O, uploadReq(s.pO));
    const b = await readJson(up);
    const p = parts(String(b.url));
    expect(Number(p.query['x-amz-expires'])).toBeLessThanOrEqual(300);
    expect(Number(p.query['x-amz-expires'])).toBe(E().ttl);
    expect(Number(b.expires_in)).toBeLessThanOrEqual(300);
    const d = parts(String((await readJson(await signDownload(w.O, s.dXC))).url));
    expect(Number(d.query['x-amz-expires'])).toBeLessThanOrEqual(300);
    for (const x of [p, d]) {
      const t = x.query['x-amz-date']!;
      const issued = Date.UTC(+t.slice(0, 4), +t.slice(4, 6) - 1, +t.slice(6, 8), +t.slice(9, 11), +t.slice(11, 13), +t.slice(13, 15));
      expect(Math.abs(Date.now() - issued)).toBeLessThan(60_000);
    }
  });

  it('STORY-063 AC6 AC7 an upload round trip: PUT the bytes, complete, download them back; the key is a random UUID and the URL shows nothing else about the file', async () => {
    const bytes = pdfBytes(2048);
    const req = uploadReq(s.pM, bytes, 'application/pdf');
    const created = await readJson(await createUpload(w.M, req));
    const docId = String(created.document_id);
    const row = (await db.rows(`select object_key, status, storage_provider, uploaded_by = '${w.M.userId}', size_bytes, sha256 = '${req.sha256}', profile_id = '${s.pM}' from public.documents where id = '${docId}'`))[0]!;
    expect(row[0]).toMatch(UUID);
    expect(row.slice(1)).toEqual(['uploading', 'r2', 't', String(bytes.length), 't', 't']);
    const u = parts(String(created.url));
    expect(u.path.split('/').filter(Boolean).pop()).toBe(row[0]);
    for (const secret of [s.pM, docId, req.sha256, req.source_sha256, 'pdf', w.M.userId]) expect(u.href.toLowerCase().includes(secret.toLowerCase()), `the URL must not contain ${secret}`).toBe(false);
    const put = await fetch(String(created.url), { method: 'PUT', body: new Uint8Array(bytes), headers: { 'content-type': 'application/pdf' } });
    expect(put.status).toBeLessThan(300);
    const done = await completeUpload(w.M, docId);
    expect(done.status).toBe(200);
    expect(await done.json()).toEqual({ status: 'ready' });
    expect(await db.rows(`select status from public.documents where id = '${docId}'`)).toEqual([['ready']]);
    const dl = await readJson(await signDownload(w.O, docId));
    const got = Buffer.from(await (await fetch(String(dl.url))).arrayBuffer());
    expect(sha(got)).toBe(req.sha256);
  });

  it('STORY-063 AC6 using a link after its expiry fails (the emulator refuses it), while the same link worked before', async () => {
    const bytes = randomBytes(256);
    const created = await readJson(await createUpload(w.O, uploadReq(s.pO, bytes)));
    const url = String(created.url);
    if (E().ttl > 10) throw new Error('SIGNED_URL_TTL_SECONDS must be 10 or less for this test');
    await new Promise((r) => setTimeout(r, (E().ttl + 2) * 1000));
    const late = await fetch(url, { method: 'PUT', body: new Uint8Array(bytes) });
    expect(late.status, 'an expired upload link is refused').toBeGreaterThanOrEqual(400);
    const dl = String((await readJson(await signDownload(w.O, s.dXC))).url);
    await new Promise((r) => setTimeout(r, (E().ttl + 2) * 1000));
    expect((await fetch(dl)).status, 'an expired download link is refused').toBeGreaterThanOrEqual(400);
  }, 60_000);

  it('STORY-063 complete-upload: a missing object, a wrong size or a wrong hash is 409 upload_invalid and the row stays "uploading"; a person who may not write for the profile cannot complete it', async () => {
    const good = pdfBytes(300);
    const a = await readJson(await createUpload(w.O, uploadReq(s.pO, good)));
    expect((await completeUpload(w.O, a.document_id)).status, 'nothing uploaded yet').toBe(409);
    await fetch(String(a.url), { method: 'PUT', body: new Uint8Array(pdfBytes(300)) });
    const wrong = await completeUpload(w.O, a.document_id);
    expect(wrong.status, 'same size, other bytes: the hash differs').toBe(409);
    expect(await wrong.json()).toEqual({ error: 'upload_invalid' });
    expect(await db.rows(`select status from public.documents where id = '${a.document_id}'`)).toEqual([['uploading']]);
    const b = await readJson(await createUpload(w.O, uploadReq(s.pO, good)));
    expect((await completeUpload(w.V, b.document_id)).status, 'a viewer can see it but may not complete it').toBe(403);
    expect((await completeUpload(w.O2, b.document_id)).status, 'another family').toBe(404);
  });

  it('STORY-063 complete-upload: a file declared as a PDF whose bytes do not start with %PDF- is 409 upload_invalid (size and hash are right), and the row stays "uploading"', async () => {
    const notPdf = Buffer.concat([Buffer.from('MZ-not-a-pdf-'), randomBytes(200)]);
    const created = await readJson(await createUpload(w.O, uploadReq(s.pO, notPdf, 'application/pdf')));
    const put = await fetch(String(created.url), { method: 'PUT', body: new Uint8Array(notPdf), headers: { 'content-type': 'application/pdf' } });
    expect(put.status).toBeLessThan(300);
    const res = await completeUpload(w.O, created.document_id);
    expect(res.status, 'the declared type does not match the first bytes').toBe(409);
    expect(await res.json()).toEqual({ error: 'upload_invalid' });
    expect(await db.rows(`select status from public.documents where id = '${created.document_id}'`)).toEqual([['uploading']]);
  });
});

describe('STORY-063 AC8 AC9 the log and the function logs', () => {
  it('STORY-063 AC8 a download writes a "view" entry, ids only (the full set is in STORY-070.view-logged.int.test.ts)', async () => {
    await db.exec(`delete from public.activity_log`);
    expect((await signDownload(w.M, s.dXC)).status).toBe(200);
    expect(await db.rows(`select action, actor_account_id, document_id, profile_id, group_id from public.activity_log`)).toEqual([['view', w.M.userId, s.dXC, s.pX, w.g1]]);
  });

  it('STORY-063 AC9 after uploads, downloads and refusals no object key, hash, document id or file name is in the function logs', async () => {
    const logFile = process.env.FUNCTIONS_LOG_FILE;
    if (!logFile) throw new Error('FUNCTIONS_LOG_FILE must name the file the functions server output is written to');
    const startAt = readFileSync(logFile, 'utf8').length;
    const bytes = pdfBytes(128);
    const req = uploadReq(s.pO, bytes);
    const created = await readJson(await createUpload(w.O, req));
    await fetch(String(created.url), { method: 'PUT', body: new Uint8Array(bytes) });
    await completeUpload(w.O, created.document_id);
    await signDownload(w.O, String(created.document_id));
    await signDownload(w.O, s.d2);
    await createUpload(w.V, uploadReq(s.pO));
    await new Promise((r) => setTimeout(r, 1500));
    const text = readFileSync(logFile, 'utf8').slice(startAt);
    expect(text.length, 'the functions produced no log output: is FUNCTIONS_LOG_FILE the right file?').toBeGreaterThan(0);
    const key = (await db.rows(`select object_key from public.documents where id = '${created.document_id}'`))[0]![0]!;
    for (const secret of [key, String(created.document_id), req.sha256, req.source_sha256, s.pO, w.O.accessToken, w.O.email, 'X-Amz-Signature']) expect(text.includes(secret), `${secret.slice(0, 12)} found in function logs`).toBe(false);
  });
});
