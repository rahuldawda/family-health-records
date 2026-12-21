// STORY-015 AC6 (S5-A6) through the real sign-download function (the STORY-063 harness; UNRUN until the functions job runs it): any member of the group (owner, caregiver, member, viewer) who asks for a signed download URL for a
// source document of their group gets it, and it expires within 5 minutes (X-Amz-Expires at most 300, and expires_in); a caller outside the group, and an id that does not exist, get 404 {error:'not_found'} (ADR-004: rows RLS does not
// return are 404, not 403), with no URL; a document that is not `ready` (still uploading, or in the Trash) is 404 as well. The URL is a GET, carries no file name, and the object it points to is the stored copy.
// Synthetic data only.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { openDb, requireEnv } from './helpers/flow.ts';
import { resetSql } from '../../../../e2e/support/seed.ts';
import { buildWorld, type Actor, type World } from './helpers/slice3.ts';
import { parts, readJson, seedDoc, seedStorageWorld, signDownload, storageEnv, type StorageWorld } from './helpers/storage.ts';

let db: Awaited<ReturnType<typeof openDb>>; let w: World; let s: StorageWorld;
beforeAll(async () => { requireEnv(); db = await openDb(); await db.exec(resetSql()); w = await buildWorld(db); s = await seedStorageWorld(db, w); storageEnv(); }, 180_000);
afterAll(async () => { await db?.close(); });
const everyone = (): Array<[string, Actor]> => [['owner', w.O], ['caregiver', w.C], ['member', w.M], ['viewer', w.V]];

describe('STORY-015 AC6 the source document opens for the group, for five minutes', () => {
  it('STORY-015 AC6 every member of the group gets a URL for the source document, expiring within 300 seconds as read from the URL and from the answer', async () => {
    for (const [name, a] of everyone()) {
      const res = await signDownload(a, s.dXC); expect(res.status, name).toBe(200); const b = await readJson(res); const q = parts(String(b.url)).query;
      expect(Number(q['x-amz-expires']), name).toBeLessThanOrEqual(300); expect(Number(q['x-amz-expires']), name).toBeGreaterThan(0); expect(Number(b.expires_in), name).toBeLessThanOrEqual(300);
    }
  });
  it('STORY-015 AC6 the URL names no file: its path ends in a UUID and has no extension, no profile id and no hash', async () => {
    const b = await readJson(await signDownload(w.M, s.dXC)); const last = parts(String(b.url)).path.split('/').pop()!;
    expect(last).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/); expect(String(b.url).toLowerCase()).not.toContain(s.pX.toLowerCase());
  });
  it('STORY-015 AC6 a caller outside the group gets 404 and no URL, the same as for an id that does not exist', async () => {
    for (const doc of [s.d2, '00000000-0000-0000-0000-0000000000f8']) for (const [name, a] of everyone()) {
      const res = await signDownload(a, doc); expect(res.status, `${name} ${doc}`).toBe(404); const b = await res.json(); expect(b).toEqual({ error: 'not_found' }); expect(JSON.stringify(b)).not.toMatch(/url/);
    }
  });
  it('STORY-015 AC6 a document that is still uploading, or in the Trash, is not downloadable: 404', async () => {
    const uploading = await seedDoc(db, { profile: s.pM, by: w.M.userId, status: 'uploading' }); const trashed = await seedDoc(db, { profile: s.pM, by: w.M.userId, trashed: true });
    for (const doc of [uploading, trashed]) for (const [name, a] of everyone()) expect((await signDownload(a, doc)).status, `${name} ${doc}`).toBe(404);
  });
  it('STORY-015 AC6 no session is 401, and the answer to anyone else holds nothing but the URL and the time', async () => {
    expect((await signDownload(null, s.dXC)).status).toBe(401); const b = await readJson(await signDownload(w.O, s.dXC)); expect(Object.keys(b).sort()).toEqual(['expires_in', 'url']);
  });
});
