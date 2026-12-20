// STORY-069 AC1, AC3, AC4, AC5, AC6 and the cells 7-12 through the real Edge Function (docs/testing/SLICE4B_ACCEPTANCE.md section S4-6).
//   POST remove-member {account_id} -> 200 {ok: true}; 403 forbidden; 404 not_found; 400 invalid_target (the owner removing themself); 400 bad_request for any other body; 401 without a session
// A removed person keeps a valid sign-in: their next request for any row of the old family returns 0 rows (STORY-058 cell 12), and they own a new family with their own profile.
// Needs `supabase start`, `supabase functions serve`, the stand-in provider (CI job `functions`).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PUBLISHABLE_KEY, SUPABASE_URL, openDb, requireEnv } from './helpers/flow.ts';
import { resetSql } from '../../../../e2e/support/seed.ts';
import { addMember, buildWorld, call, confirmAdult, type Actor, type World } from './helpers/slice3.ts';

let db: Awaited<ReturnType<typeof openDb>>;
let w: World;
beforeAll(async () => { requireEnv(); db = await openDb(); await db.exec(resetSql()); w = await buildWorld(db); }, 180_000);
afterAll(async () => { await db?.close(); });

let n = 0;
const fresh = async (role: 'member' | 'viewer' | 'caregiver' = 'member') => {
  n++;
  const a = await addMember(db, { groupId: w.g1, owner: w.O }, { email: `removed${n}@example.test`, name: `Removed ${n}`, sub: `slice4-sub-removed-${n}` }, role);
  await confirmAdult(db, a);
  return a;
};
const remove = (who: Pick<Actor, 'accessToken'> | null, target: unknown) => call('remove-member', who, { account_id: target });
const rest = async (who: Pick<Actor, 'accessToken'>, path: string) =>
  (await (await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { headers: { apikey: PUBLISHABLE_KEY, authorization: `Bearer ${who.accessToken}` } })).json()) as Array<Record<string, unknown>>;
const profileOf = async (a: Actor) => (await db.rows(`select own_profile_id from public.memberships where account_id = '${a.userId}'`))[0]![0]!;

describe('STORY-069 remove a member over the real API', () => {
  it('STORY-069 cell 7 AC1 AC5 the owner removes a member: 200, the membership in the family ends, the person owns a new family with their own profile and its documents', async () => {
    const m = await fresh();
    const profile = await profileOf(m);
    await db.exec(`insert into public.documents (profile_id, uploaded_by, sha256, source_sha256, mime_type, size_bytes) values ('${profile}', '${w.C.userId}', repeat('7', 64), repeat('8', 64), 'application/pdf', 10)`);
    const keys = await db.rows(`select object_key from public.documents where profile_id = '${profile}'`);
    const res = await remove(w.O, m.userId);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(await db.rows(`select count(*) from public.memberships where account_id = '${m.userId}' and group_id = '${w.g1}'`)).toEqual([['0']]);
    expect(await db.rows(`select role, own_profile_id = '${profile}', group_id <> '${w.g1}' from public.memberships where account_id = '${m.userId}'`)).toEqual([['owner', 'true', 'true']]);
    expect(await db.rows(`select object_key from public.documents where profile_id = '${profile}'`)).toEqual(keys);
    expect(await rest(w.C, `profiles?id=eq.${profile}`)).toEqual([]);
    expect(await rest(w.O, `documents?profile_id=eq.${profile}`)).toEqual([]);
  });

  it('STORY-058 cell 12 AC1 the next request of a removed person for any row of the old family returns 0 rows, with the same token', async () => {
    const m = await fresh();
    expect((await rest(m, `profiles?group_id=eq.${w.g1}`)).length).toBeGreaterThan(1);
    expect((await remove(w.O, m.userId)).status).toBe(200);
    for (const path of [`profiles?group_id=eq.${w.g1}`, 'documents', 'document_pages', 'lab_values', `memberships?group_id=eq.${w.g1}`, 'activity_log', `groups?id=eq.${w.g1}`]) {
      expect(await rest(m, path), path).toEqual([]);
    }
    expect((await rest(m, `profiles?id=eq.${await profileOf(m)}`)).length, 'their own profile is still readable').toBe(1);
  });

  it('STORY-069 cells 8-10 AC6 a caregiver, a member and a viewer get 403 forbidden and nothing changes', async () => {
    const m = await fresh();
    const v = await fresh('viewer');
    const before = await db.rows(`select account_id, group_id from public.memberships order by account_id`);
    for (const [who, target] of [[w.C, m.userId], [m, v.userId], [v, m.userId], [m, m.userId], [w.C, w.O.userId]] as const) {
      const res = await remove(who, target);
      expect(res.status, who.name).toBe(403);
      expect(await res.json()).toEqual({ error: 'forbidden' });
    }
    expect(await db.rows(`select account_id, group_id from public.memberships order by account_id`)).toEqual(before);
  });

  it('STORY-069 cell 11 another family, an unknown account and a second removal are all 404 not_found', async () => {
    const m = await fresh();
    for (const [who, target] of [[w.O, w.M2.userId], [w.C, w.M2.userId], [w.M, w.M2.userId], [w.V, w.M2.userId], [w.O2, m.userId], [w.O, '00000000-0000-0000-0000-0000000000f9']] as const) {
      const res = await remove(who, target);
      expect(res.status, who.name).toBe(404);
      expect(await res.json()).toEqual({ error: 'not_found' });
    }
    expect((await remove(w.O, m.userId)).status).toBe(200);
    expect((await remove(w.O, m.userId)).status, 'the person is no longer in this family').toBe(404);
  });

  it('STORY-069 AC3 the owner cannot remove themself: 400 invalid_target; no session is 401; any other body is 400', async () => {
    const res = await remove(w.O, w.O.userId);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'invalid_target' });
    expect(await db.rows(`select role from public.memberships where account_id = '${w.O.userId}'`)).toEqual([['owner']]);
    expect((await remove(null, w.M.userId)).status).toBe(401);
    for (const body of [{}, { account_id: 'x' }, { account_id: w.M.userId, extra: 1 }, { profile_id: w.M.userId }]) expect((await call('remove-member', w.O, body)).status, JSON.stringify(body)).toBe(400);
  });

  it('STORY-069 cell 12 AC4 one ids-only remove entry: the owner is the actor, the removed person the target, in the old family; a refused call writes none', async () => {
    const m = await fresh();
    await db.exec(`delete from public.activity_log`);
    await remove(w.C, m.userId);
    expect(await db.rows(`select count(*) from public.activity_log`)).toEqual([['0']]);
    await remove(w.O, m.userId);
    expect(await db.rows(`select action, actor_account_id, target_account_id, group_id, invite_id, document_id, old_role, new_role from public.activity_log`)).toEqual([['remove', w.O.userId, m.userId, w.g1, '', '', '', '']]);
    expect((await rest(w.C, 'activity_log?action=eq.remove')).length).toBe(1);
    expect(JSON.stringify(await db.rows(`select * from public.activity_log`))).not.toMatch(/Removed \d|removed\d@/);
  });

  it('STORY-069 AC5 a member who added documents for others: those stay in the family with uploaded_by unchanged', async () => {
    const m = await fresh();
    const other = (await db.rows(`select id from public.profiles where account_id = '${w.V.userId}'`))[0]![0]!;
    const docId = (await db.rows(`insert into public.documents (profile_id, uploaded_by, sha256, source_sha256, mime_type, size_bytes) values ('${other}', '${m.userId}', repeat('9', 64), repeat('a', 64), 'application/pdf', 10) returning id`))[0]![0]!;
    await remove(w.O, m.userId);
    expect(await db.rows(`select profile_id = '${other}', uploaded_by = '${m.userId}' from public.documents where id = '${docId}'`)).toEqual([['true', 'true']]);
    expect((await rest(w.O, `documents?id=eq.${docId}`)).length).toBe(1);
  });
});
