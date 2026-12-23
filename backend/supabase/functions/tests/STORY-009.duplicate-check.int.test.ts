// STORY-009 AC-2 and SEC-A9-08 (S5-A9) over HTTP, as the fixture users, through PostgREST: POST /rest/v1/rpc/find_duplicate_documents with the hashes in the body gives the matches the caller may see and never a hash;
// every URL recorded here is free of any 64-hex string. (The story names this file without the ".int" suffix; the runner picks up *.int.test.ts only.)
// Needs the stack of the other *.int tests (`pnpm test:int`); UNRUN until the functions job runs it. Synthetic data only; a failure message never prints a hash.
import { createHash, randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PUBLISHABLE_KEY, SUPABASE_URL, openDb, requireEnv } from './helpers/flow.ts';
import { resetSql } from '../../../../e2e/support/seed.ts';
import { buildWorld, type Actor, type World } from './helpers/slice3.ts';
import { seedStorageWorld, type StorageWorld } from './helpers/storage.ts';

let db: Awaited<ReturnType<typeof openDb>>; let w: World; let s: StorageWorld;
const sha = (b: Uint8Array | string) => createHash('sha256').update(b).digest('hex');
const H = { owner: sha('owner-file'), ownerSrc: sha('owner-source'), member: sha('member-file'), memberSrc: sha('member-source'), trash: sha('trash-file'), other: sha('other-family-file'), nowhere: sha('exists-nowhere') };
const recorded: string[] = [];
const docs = { owner: '', member: '', trash: '', other: '' };

beforeAll(async () => {
  requireEnv(); db = await openDb(); await db.exec(resetSql()); w = await buildWorld(db); s = await seedStorageWorld(db, w);
  const ins = async (profile: string, by: string, sh: string, src: string, extra = '') => (await db.rows(`insert into public.documents (profile_id, uploaded_by, sha256, source_sha256, mime_type, size_bytes, status, doc_date ${extra ? ', deleted_at, deleted_by' : ''}) values ('${profile}', '${by}', '${sh}', '${src}', 'application/pdf', 10, 'ready', '2026-06-14' ${extra} ) returning id`))[0]![0]!;
  docs.owner = await ins(s.pO, w.O.userId, H.owner, H.ownerSrc); docs.member = await ins(s.pM, w.M.userId, H.member, H.memberSrc);
  docs.trash = await ins(s.pM, w.M.userId, H.trash, sha('trash-source'), `, '2026-12-13T10:00:00+00', '${w.M.userId}'`); docs.other = await ins(s.pO2, w.O2.userId, H.other, sha('other-source'));
});
afterAll(async () => { await db?.close(); });

const url = `${SUPABASE_URL}/rest/v1/rpc/find_duplicate_documents`;
const headers = (a: Pick<Actor, 'accessToken'>) => ({ apikey: PUBLISHABLE_KEY, 'content-type': 'application/json', authorization: `Bearer ${a.accessToken}` });
async function call(a: Pick<Actor, 'accessToken'>, hashes: unknown) { recorded.push(url); return fetch(url, { method: 'POST', headers: headers(a), body: JSON.stringify({ p_hashes: hashes }) }); }
type M = { document_id: string; profile_id: string; doc_date: string | null; saved_on: string; in_trash: boolean; deleted_at: string | null };
const matches = async (r: Response): Promise<M[]> => { expect(r.status).toBe(200); return ((await r.json()) as { matches: M[] }).matches; };

describe('STORY-009 AC-2 the check over HTTP', () => {
  it('STORY-009 AC-2 a POST with the stored copy\'s hash gives 200, the document id and the profile; the same with the original\'s hash (source_sha256)', async () => {
    const a = await matches(await call(w.O, [H.owner])); expect(a).toHaveLength(1); expect(a[0]!.document_id).toBe(docs.owner); expect(a[0]!.profile_id).toBe(s.pO);
    const b = await matches(await call(w.O, [H.ownerSrc])); expect(b.map((m) => m.document_id)).toEqual([docs.owner]);
    const both = await matches(await call(w.O, [H.owner, H.ownerSrc])); expect(both).toHaveLength(1);
  });
  it('STORY-009 AC-2 a member finds a document of another person in the group (the match is group-wide), and the owner finds the member\'s', async () => {
    expect((await matches(await call(w.M, [H.owner]))).map((m) => m.profile_id)).toEqual([s.pO]); expect((await matches(await call(w.O, [H.member]))).map((m) => m.profile_id)).toEqual([s.pM]);
  });
  it('STORY-009 AC-2 every role that can read the family gets the same answer: owner, caregiver, member and (called by hand) viewer', async () => {
    for (const a of [w.O, w.C, w.M, w.V]) expect((await matches(await call(a, [H.owner]))).map((m) => m.document_id), a.userId).toEqual([docs.owner]);
  });
  it('STORY-009 AC-2 an unknown hash gives 200 and an empty list', async () => {
    const r = await call(w.O, [H.nowhere]); expect(r.status).toBe(200); expect(await r.json()).toEqual({ matches: [] });
  });
  it('STORY-009 AC-2 a document in the Trash matches with in_trash true and its Trash date (the app turns it into "deleted permanently on ...")', async () => {
    const m = (await matches(await call(w.O, [H.trash])))[0]!; expect(m.document_id).toBe(docs.trash); expect(m.in_trash).toBe(true); expect(new Date(m.deleted_at!).toISOString()).toBe('2026-12-13T10:00:00.000Z');
  });
  it('STORY-009 AC-2 another family\'s file is no match for this family, and this family\'s file is none for the other', async () => {
    expect(await matches(await call(w.O, [H.other]))).toEqual([]); expect(await matches(await call(w.O2, [H.owner, H.member]))).toEqual([]); expect((await matches(await call(w.O2, [H.other]))).map((m) => m.document_id)).toEqual([docs.other]);
  });
  it('STORY-009 AC-2 SEC-A9-04 the answer holds exactly the six keys and no hash, for every match', async () => {
    const r = await call(w.O, [H.owner, H.ownerSrc]); const text = await r.text(); const j = JSON.parse(text) as { matches: M[] };
    expect(Object.keys(j)).toEqual(['matches']); for (const m of j.matches) expect(Object.keys(m).sort()).toEqual(['deleted_at', 'doc_date', 'document_id', 'in_trash', 'profile_id', 'saved_on']);
    for (const h of Object.values(H)) expect(text.includes(h), 'a hash is in the answer').toBe(false); expect(text).not.toMatch(/[0-9a-f]{64}/);
  });
  it('STORY-009 AC-2 three hashes are refused with 400 and no hash in the answer; two are fine; non-hex entries are ignored', async () => {
    const r = await call(w.O, [H.owner, H.member, H.trash]); const text = await r.text(); expect(r.status).toBe(400); for (const h of [H.owner, H.member, H.trash]) expect(text.includes(h), 'a hash is in the error').toBe(false);
    expect((await call(w.O, [H.owner, H.member])).status).toBe(200); const junk = await call(w.O, ['not-a-hash', 'x'.repeat(64)]); expect(junk.status).toBe(200); expect(await junk.json()).toEqual({ matches: [] });
  });
  it('STORY-009 AC-2 SEC-A9-06 anon (the publishable key with no session) is refused; a broken token is refused', async () => {
    recorded.push(url); const anon = await fetch(url, { method: 'POST', headers: { apikey: PUBLISHABLE_KEY, 'content-type': 'application/json', authorization: `Bearer ${PUBLISHABLE_KEY}` }, body: JSON.stringify({ p_hashes: [H.owner] }) });
    expect([401, 403]).toContain(anon.status); expect(await anon.text()).not.toContain(H.owner);
    expect([401, 403]).toContain((await call({ accessToken: 'broken' }, [H.owner])).status);
  });
});

// POST only is a CLIENT rule (team lead, 22 Dec 2026): the function is STABLE, so PostgREST also serves it over GET with the arguments in the query string (observed on the local stack, 22 Dec 2026). The rule is kept by
// the app's one call site (packages/core/test/STORY-009.duplicate-request.test.ts, apps/web/test/STORY-009.repeat-no-leak.test.ts) and by the recorded URLs of the browser run (e2e/web/STORY-009-duplicate-file.spec.ts).
// If the function is made VOLATILE (PostgREST then serves it over POST only), add the GET refusal here and change the "STABLE" case of backend/supabase/tests/STORY-009_duplicate_check.test.sql together.

describe('STORY-009 SEC-A9-08 no recorded URL holds a hash', () => {
  it('STORY-009 SEC-A9-08 every URL of the calls above is free of any 64-hex string, and the checker catches a planted one (self-test)', () => {
    const hex = /[0-9a-f]{64}/i; expect(recorded.length).toBeGreaterThan(5); for (const u of recorded) expect(hex.test(u), 'a recorded URL holds a hash').toBe(false);
    expect(hex.test(`${url}?p_hashes=${H.owner}`)).toBe(true); expect(randomBytes(1).length).toBe(1);
  });
});
