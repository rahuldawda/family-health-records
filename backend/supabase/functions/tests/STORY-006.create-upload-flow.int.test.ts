// STORY-006 AC6, AC9, AC10, STORY-007 AC6, STORY-057, security S5-A6 R2, R3, R4, R5, R6 (S5-A6) through the real create-upload and complete-upload functions and PostgREST against the S3-compatible emulator
// (the STORY-063 harness; UNRUN until the functions job runs it). Needs MAX_UPLOAD_BYTES set for the functions server and for this test (the cap value is the owner's, TL-7: no number is pinned here).
//   R2: the new fields are stored with the caller's own rights (uploaded_by is the caller); a refusal is 400 {error:<fixed code>} with no value in the body; an unknown key is 400 {error:'bad_request'}.
//   R3: size = cap + 1 is 400 too_large and writes nothing; size = cap is accepted; a PUT longer than the signed length is refused by the storage and the object never completes.
//   R4/R5: pages are written with the caller's token while the document is uploading and refused once it is ready; complete-upload accepts the stripped bytes whose hash was recorded and refuses other bytes (409 upload_invalid).
//   R6: the duplicate flag is still answered (find_duplicates), for the same profile only.
// Synthetic data only.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { randomBytes } from 'node:crypto';
import { PUBLISHABLE_KEY, SUPABASE_URL, openDb, requireEnv } from './helpers/flow.ts';
import { resetSql } from '../../../../e2e/support/seed.ts';
import { buildWorld, type Actor, type World } from './helpers/slice3.ts';
import { completeUpload, createUpload, parts, pdfBytes, putFile, readJson, seedStorageWorld, sha, storageEnv, uploadReq, type StorageWorld } from './helpers/storage.ts';

let db: Awaited<ReturnType<typeof openDb>>; let w: World; let s: StorageWorld; let CAP: number;
beforeAll(async () => { requireEnv(); db = await openDb(); await db.exec(resetSql()); w = await buildWorld(db); s = await seedStorageWorld(db, w); storageEnv(); CAP = Number(process.env.MAX_UPLOAD_BYTES); if (!Number.isSafeInteger(CAP) || CAP < 1) throw new Error('MAX_UPLOAD_BYTES must be set for the S5-A6 upload tests'); }, 180_000);
beforeEach(async () => { await db.exec('delete from public.rate_limit_hits'); });
afterAll(async () => { await db?.close(); });
const rest = (a: Pick<Actor, 'accessToken'>, path: string, init: RequestInit = {}) => fetch(`${SUPABASE_URL}/rest/v1/${path}`, { ...init, headers: { apikey: PUBLISHABLE_KEY, 'content-type': 'application/json', authorization: `Bearer ${a.accessToken}`, ...(init.headers as Record<string, string> | undefined) } });
const full = (profile: string, bytes = pdfBytes(600), extra: Record<string, unknown> = {}) => ({ ...uploadReq(profile, bytes), doc_type: 'lab_report', doc_date: '2026-06-14', lab_or_hospital: 'Synthetic Lab', doctor: 'Dr Synthetic', page_count: 3, removed_page_count: 2, labels: ['not_optimised'], is_handwritten: false, ...extra });

describe('STORY-057 R2 the new fields', () => {
  it('STORY-057 R2 every field is stored as sent, uploaded_by is the caller, and the row is uploading', async () => {
    const b = await readJson(await createUpload(w.M, full(s.pM, pdfBytes(600), { is_handwritten: true, labels: [] })));
    const row = (await db.rows(`select doc_type, doc_date::text, lab_or_hospital, doctor, page_count, removed_page_count, labels::text, is_handwritten, uploaded_by = '${w.M.userId}', status from public.documents where id = '${String(b.document_id)}'`))[0]!;
    expect(row).toEqual(['lab_report', '2026-06-14', 'Synthetic Lab', 'Dr Synthetic', '3', '2', '{}', 'true', 'true', 'uploading']);
  });
  it('STORY-006 AC10 the label not_optimised is stored; handwritten is never a label, even when asked: 400 invalid_labels and nothing written', async () => {
    const ok = await readJson(await createUpload(w.M, full(s.pM))); expect((await db.rows(`select labels::text from public.documents where id = '${String(ok.document_id)}'`))[0]![0]).toBe('{not_optimised}');
    const before = await db.rows('select count(*) from public.documents'); const res = await createUpload(w.M, full(s.pM, pdfBytes(600), { labels: ['handwritten'] }));
    expect(res.status).toBe(400); expect(await res.json()).toEqual({ error: 'invalid_labels' }); expect(await db.rows('select count(*) from public.documents')).toEqual(before);
  });
  it.each([
    ['doc_type', 'CANARY-doc_type', 'invalid_doc_type'], ['doc_date', '2999-01-01', 'invalid_doc_date'], ['lab_or_hospital', 'CANARY-lab\u202e', 'invalid_lab'], ['doctor', 'CANARY-doctor\u0000', 'invalid_doctor'],
    ['page_count', 0, 'invalid_page_count'], ['removed_page_count', -1, 'invalid_removed_page_count'], ['labels', ['CANARY-labels'], 'invalid_labels'], ['is_handwritten', 'CANARY-yes', 'invalid_is_handwritten'],
  ])('STORY-057 R2 a bad %s is 400 with the fixed code %s, no part of the value in the answer, and nothing written', async (field, value, code) => {
    const before = await db.rows('select count(*) from public.documents'); const res = await createUpload(w.M, full(s.pM, pdfBytes(600), { [field]: value }));
    const text = await res.text(); expect(res.status).toBe(400); expect(JSON.parse(text)).toEqual({ error: code }); expect(text).not.toMatch(/CANARY|2999/); expect(await db.rows('select count(*) from public.documents')).toEqual(before);
  });
  it('STORY-057 R2 an unknown key is 400 bad_request', async () => {
    const res = await createUpload(w.M, full(s.pM, pdfBytes(600), { uploaded_by: w.O.userId })); expect(res.status).toBe(400); expect(await res.json()).toEqual({ error: 'bad_request' });
  });
  it('STORY-057 R2 a viewer is 403 and another family 404 with the new body too, and nothing is written', async () => {
    const before = await db.rows('select count(*) from public.documents');
    expect((await createUpload(w.V, full(s.pV))).status).toBe(403); expect((await createUpload(w.O, full(s.pO2))).status).toBe(404); expect(await db.rows('select count(*) from public.documents')).toEqual(before);
  });
});

describe('STORY-006 R3 the cap', () => {
  it('STORY-006 R3 one byte over the cap is 400 too_large and writes nothing; exactly the cap is accepted', async () => {
    const before = await db.rows('select count(*) from public.documents'); const over = await createUpload(w.M, { ...full(s.pM), size: CAP + 1 });
    expect(over.status).toBe(400); expect(await over.json()).toEqual({ error: 'too_large' }); expect(await db.rows('select count(*) from public.documents')).toEqual(before);
    expect((await createUpload(w.M, { ...full(s.pM), size: CAP })).status).toBe(200);
  });
  it('STORY-006 R3 a PUT longer than the signed length is refused by the storage, and the document cannot be completed', async () => {
    const bytes = pdfBytes(600); const created = await readJson(await createUpload(w.M, full(s.pM, bytes)));
    const long = await fetch(String(created.url), { method: 'PUT', body: new Uint8Array(Buffer.concat([bytes, randomBytes(50)])), headers: { ...((created.headers ?? {}) as Record<string, string>), 'content-length': String(bytes.length + 50) } });
    expect(long.status).toBeGreaterThanOrEqual(400); const done = await completeUpload(w.M, created.document_id); expect(done.status).toBe(409); expect(await done.json()).toEqual({ error: 'upload_invalid' });
    expect((await db.rows(`select status from public.documents where id = '${String(created.document_id)}'`))[0]![0]).toBe('uploading');
  });
});

describe('STORY-006 R4 R5 the order: pages while uploading, bytes, complete', () => {
  it('STORY-006 R5 the caller writes the pages of an uploading document with their own token, in a POST body; after complete they cannot add another', async () => {
    const bytes = pdfBytes(700); const created = await readJson(await createUpload(w.M, full(s.pM, bytes))); const id = String(created.document_id);
    const page = (n: number, text: string) => rest(w.M, 'document_pages', { method: 'POST', headers: { prefer: 'return=minimal' }, body: JSON.stringify({ document_id: id, page_no: n, text, text_source: 'text_layer' }) });
    expect((await page(1, 'synthetic text of kept page one')).status).toBe(201); expect((await page(2, 'synthetic text of kept page two')).status).toBe(201);
    expect((await putFile(created, bytes)).status).toBeLessThan(300); const done = await completeUpload(w.M, id); expect(done.status).toBe(200); expect(await done.json()).toEqual({ status: 'ready' });
    expect((await page(3, 'too late')).status, 'nothing is added to a ready document').toBeGreaterThanOrEqual(400);
    expect(await db.rows(`select page_no, text_source from public.document_pages where document_id = '${id}' order by page_no`)).toEqual([['1', 'text_layer'], ['2', 'text_layer']]);
  });
  it('STORY-006 R4.5 the bytes whose hash was recorded complete; other bytes of the same length do not (409 upload_invalid), and the row stays uploading', async () => {
    const stripped = pdfBytes(800); const original = Buffer.from(stripped); original[original.length - 1] = original[original.length - 1]! ^ 0xff;
    const good = await readJson(await createUpload(w.M, full(s.pM, stripped))); expect((await putFile(good, stripped)).status).toBeLessThan(300); expect((await completeUpload(w.M, good.document_id)).status).toBe(200);
    const bad = await readJson(await createUpload(w.M, { ...full(s.pM, stripped) })); expect((await putFile(bad, original)).status).toBeLessThan(300);
    const refused = await completeUpload(w.M, bad.document_id); expect(refused.status).toBe(409); expect(await refused.json()).toEqual({ error: 'upload_invalid' });
    expect((await db.rows(`select status from public.documents where id = '${String(bad.document_id)}'`))[0]![0]).toBe('uploading'); expect(sha(stripped)).not.toBe(sha(original));
  });
  it('STORY-006 R4.4 an upload left uploading is invisible to file links: sign-download answers 404 until it is ready', async () => {
    const created = await readJson(await createUpload(w.M, full(s.pM))); const { signDownload } = await import('./helpers/storage.ts');
    expect((await signDownload(w.M, created.document_id)).status).toBe(404); expect((await signDownload(w.O, created.document_id)).status).toBe(404);
  });
});

describe('STORY-001 R6 the duplicate flag still works, for the same profile only', () => {
  it('STORY-001 R6 the same stored hash for the same profile answers duplicate true, a new hash false, the same hash for another profile false', async () => {
    const bytes = pdfBytes(900); const first = await readJson(await createUpload(w.M, full(s.pM, bytes))); expect(first.duplicate).toBe(false);
    await db.exec(`update public.documents set status = 'ready' where id = '${String(first.document_id)}'`);
    expect((await readJson(await createUpload(w.M, full(s.pM, bytes)))).duplicate).toBe(true); expect((await readJson(await createUpload(w.M, full(s.pM, pdfBytes(901))))).duplicate).toBe(false);
    expect((await readJson(await createUpload(w.O, { ...full(s.pO, bytes) }))).duplicate).toBe(false);
  });
  it('STORY-001 R6 the signed URL of the answer is the only URL that carries anything of the file: no hash is in it', async () => {
    const req = full(s.pM); const b = await readJson(await createUpload(w.M, req)); expect(parts(String(b.url)).href).not.toContain(req.sha256);
  });
});
