// STORY-001 AC5, AC6, AC7 (S5-A6) through the real create-upload function against the S3-compatible emulator (the STORY-063 harness: see helpers/storage.ts; UNRUN until the functions job runs it).
//   AC5: a member asking for an upload URL for another person's profile gets 403 {error:'forbidden'} and NO url; for their own profile a URL valid for at most 5 minutes (X-Amz-Expires and expires_in at most 300).
//   AC6: a viewer gets 403 for every profile (no url); anyone asking for a profile outside their group gets 404 {error:'not_found'} (never 403) and nothing is written.
//   AC7: the object key is a random UUID with no name, date or type in it: the path of the signed URL ends in the key of the row, the key is a UUID v4 that differs on every upload, and nothing else of the file (the profile,
//        the hash, the type, the date, a file name or an extension) is in the path.
// The same requests carry the new fields of S5-A6 (docs/testing/s5/S5-A6.md): the answers do not change. Synthetic data only.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { openDb, requireEnv } from './helpers/flow.ts';
import { resetSql } from '../../../../e2e/support/seed.ts';
import { buildWorld, type World } from './helpers/slice3.ts';
import { createUpload, parts, readJson, seedStorageWorld, storageEnv, uploadReq, type StorageWorld } from './helpers/storage.ts';

let db: Awaited<ReturnType<typeof openDb>>; let w: World; let s: StorageWorld;
beforeAll(async () => { requireEnv(); db = await openDb(); await db.exec(resetSql()); w = await buildWorld(db); s = await seedStorageWorld(db, w); storageEnv(); }, 180_000);
beforeEach(async () => { await db.exec('delete from public.rate_limit_hits'); });
afterAll(async () => { await db?.close(); });
const UUID4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const withFields = (profile: string) => ({ ...uploadReq(profile), doc_type: 'lab_report', doc_date: '2026-06-14', lab_or_hospital: 'Synthetic Lab', doctor: 'Dr Synthetic', page_count: 3, removed_page_count: 2, labels: ['not_optimised'], is_handwritten: false });

describe('STORY-001 AC5 a member uploads for themselves only', () => {
  it('STORY-001 AC5 a member asking for another person\'s profile gets 403 and no URL, the owner\'s and a caregiver\'s alike', async () => {
    for (const p of [s.pO, s.pC, s.pV, s.pX]) { const res = await createUpload(w.M, withFields(p)); expect(res.status, p).toBe(403); const b = await res.json(); expect(b).toEqual({ error: 'forbidden' }); expect(JSON.stringify(b)).not.toMatch(/url|http/); }
  });
  it('STORY-001 AC5 for their own profile a member gets a URL valid for at most 300 seconds, in the URL and in the answer', async () => {
    const res = await createUpload(w.M, withFields(s.pM)); expect(res.status).toBe(200); const b = await readJson(res); const q = parts(String(b.url)).query;
    expect(Number(q['x-amz-expires'])).toBeGreaterThan(0); expect(Number(q['x-amz-expires'])).toBeLessThanOrEqual(300); expect(Number(b.expires_in)).toBeLessThanOrEqual(300);
  });
});

describe('STORY-001 AC6 viewers and other families', () => {
  it('STORY-001 AC6 a viewer gets 403 and no URL for every profile of the family, their own included', async () => {
    for (const p of [s.pO, s.pC, s.pM, s.pV, s.pX]) { const res = await createUpload(w.V, withFields(p)); expect(res.status, p).toBe(403); expect(await res.json()).toEqual({ error: 'forbidden' }); }
  });
  it('STORY-001 AC6 a profile outside the caller\'s group is 404 for everyone, the owner included, and nothing is written', async () => {
    const before = await db.rows('select count(*) from public.documents');
    for (const a of [w.O, w.C, w.M, w.V]) { const res = await createUpload(a, withFields(s.pO2)); expect(res.status).toBe(404); expect(await res.json()).toEqual({ error: 'not_found' }); }
    expect(await db.rows('select count(*) from public.documents')).toEqual(before);
  });
  it('STORY-001 AC6 an id that does not exist is the same 404 as a profile of another family', async () => {
    const res = await createUpload(w.O, withFields('00000000-0000-0000-0000-0000000000f9')); expect(res.status).toBe(404); expect(await res.json()).toEqual({ error: 'not_found' });
  });
});

describe('STORY-001 AC7 the object key says nothing about the file', () => {
  it('STORY-001 AC7 the path ends in the key of the row, a UUID v4, and holds nothing else about the file; every upload has its own', async () => {
    const keys = new Set<string>();
    for (let i = 0; i < 3; i++) {
      const req = withFields(s.pM); const b = await readJson(await createUpload(w.M, req)); const p = parts(String(b.url));
      const key = (await db.rows(`select object_key from public.documents where id = '${String(b.document_id)}'`))[0]![0]!;
      expect(key).toMatch(UUID4); expect(p.path.endsWith(`/${key}`)).toBe(true); keys.add(key);
      const last = p.path.split('/').pop()!; expect(last).toBe(key); expect(last).not.toMatch(/\./);
      for (const secret of [s.pM, req.sha256, req.source_sha256, 'application/pdf', 'pdf', 'lab_report', '2026-06-14', 'Synthetic', 'Lab']) expect(p.path.toLowerCase(), secret).not.toContain(secret.toLowerCase());
    }
    expect(keys.size).toBe(3);
  });
});
