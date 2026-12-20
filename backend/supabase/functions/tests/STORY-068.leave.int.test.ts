// STORY-068 AC1, AC2, AC7, AC8 and the cells 11-16 through the real Edge Functions (docs/testing/SLICE4_ACCEPTANCE.md section S4-5).
//   POST request-leave {}                           -> 200 {request_id}; 409 {error:'owner_must_transfer'} for the owner; 404 not_found if in no family; 401 without a session
//   POST decide-leave {request_id, approve: bool}   -> 200 {status:'approved'|'declined'}; 403 forbidden; 404 not_found; 409 not_pending; 400 bad_request for any other body
//   the owner and the requester read `leave_requests` with their own token (REST); nobody else sees a row.
// Needs `supabase start`, `supabase functions serve`, the stand-in provider (CI job `functions`).
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { PUBLISHABLE_KEY, SUPABASE_URL, openDb, requireEnv } from './helpers/flow.ts';
import { resetSql } from '../../../../e2e/support/seed.ts';
import { addMember, buildWorld, call, confirmAdult, type Actor, type World } from './helpers/slice3.ts';

let db: Awaited<ReturnType<typeof openDb>>;
let w: World;
beforeAll(async () => { requireEnv(); db = await openDb(); await db.exec(resetSql()); w = await buildWorld(db); }, 180_000);
afterAll(async () => { await db?.close(); });
let n = 0;
afterEach(async () => { await db.exec(`delete from public.leave_requests where status = 'pending'`); });

const rest = async (who: Pick<Actor, 'accessToken'>, path: string) =>
  (await (await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { headers: { apikey: PUBLISHABLE_KEY, authorization: `Bearer ${who.accessToken}` } })).json()) as Array<Record<string, unknown>>;
const requestLeave = (who: Pick<Actor, 'accessToken'> | null) => call('request-leave', who, {});
const decide = (who: Pick<Actor, 'accessToken'> | null, id: unknown, approve: unknown) => call('decide-leave', who, { request_id: id, approve });
const idOf = async (r: Response) => ((await r.json()) as { request_id: string }).request_id;
const freshMember = async (role: 'member' | 'viewer' | 'caregiver' = 'member') => {
  n++;
  const a = await addMember(db, { groupId: w.g1, owner: w.O }, { email: `leaver${n}@example.test`, name: `Leaver ${n}`, sub: `slice4-sub-leaver-${n}` }, role);
  await confirmAdult(db, a);
  return a;
};

describe('STORY-068 request and decide over the real API', () => {
  it('STORY-068 AC1 a member asks to leave: 200 with a request id, a pending row, the owner reads it, the caregiver and another family do not', async () => {
    const leaver = await freshMember();
    const res = await requestLeave(leaver);
    expect(res.status).toBe(200);
    const id = await idOf(res);
    expect(await db.rows(`select status, account_id, group_id from public.leave_requests where id = '${id}'`)).toEqual([['pending', leaver.userId, w.g1]]);
    expect((await rest(w.O, `leave_requests?id=eq.${id}`)).map((r) => r.id)).toEqual([id]);
    expect((await rest(leaver, 'leave_requests')).map((r) => r.id)).toEqual([id]);
    expect(await rest(w.C, `leave_requests?id=eq.${id}`)).toEqual([]);
    expect(await rest(w.O2, `leave_requests?id=eq.${id}`)).toEqual([]);
    expect(await idOf(await requestLeave(leaver)), 'asking again returns the same request').toBe(id);
    expect(await db.rows(`select count(*) from public.leave_requests where account_id = '${leaver.userId}'`)).toEqual([['1']]);
  });

  it('STORY-068 AC8 the owner is refused with 409 owner_must_transfer and no row; no session is 401', async () => {
    const res = await requestLeave(w.O);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'owner_must_transfer' });
    expect(await db.rows(`select count(*) from public.leave_requests where account_id = '${w.O.userId}'`)).toEqual([['0']]);
    expect((await requestLeave(null)).status).toBe(401);
    expect((await decide(null, '00000000-0000-0000-0000-0000000000f8', true)).status).toBe(401);
  });

  it('STORY-068 cells 12-14 a caregiver, the requester and a viewer cannot decide: 403 forbidden, and the request stays pending', async () => {
    const m = await freshMember();
    const id = await idOf(await requestLeave(m));
    for (const [who, approve] of [[w.C, true], [w.C, false], [m, true], [m, false], [w.V, true]] as const) {
      const res = await decide(who, id, approve);
      expect(res.status, `${who.name} ${approve}`).toBe(403);
      expect(await res.json()).toEqual({ error: 'forbidden' });
    }
    expect(await db.rows(`select status from public.leave_requests where id = '${id}'`)).toEqual([['pending']]);
  });

  it('STORY-068 cell 15 another family gets 404 not_found for both directions and for an unknown id, never 403', async () => {
    const m = await freshMember();
    const id = await idOf(await requestLeave(m));
    const f2 = await requestLeave(w.M2);
    const id2 = await idOf(f2);
    for (const [who, target] of [[w.O2, id], [w.O, id2], [w.C, id2], [w.M, id2], [w.V, id2], [w.O, '00000000-0000-0000-0000-0000000000f8']] as const) {
      const res = await decide(who, target, true);
      expect(res.status, `${who.name}`).toBe(404);
      expect(await res.json()).toEqual({ error: 'not_found' });
    }
    expect(await db.rows(`select status from public.leave_requests where id in ('${id}', '${id2}') order by id`)).toEqual([['pending'], ['pending']]);
  });

  it('STORY-068 cell 11 AC3 AC5 AC6 the owner approves: 200 approved, the person is out of G1 with their own profile and its documents, owner of a new group, and G1 cannot read them any more', async () => {
    const m = await freshMember();
    const profile = (await db.rows(`select own_profile_id from public.memberships where account_id = '${m.userId}'`))[0]![0]!;
    await db.exec(`insert into public.documents (profile_id, uploaded_by, sha256, source_sha256, mime_type, size_bytes) values ('${profile}', '${w.C.userId}', repeat('1', 64), repeat('2', 64), 'application/pdf', 10)`);
    const keys = await db.rows(`select object_key from public.documents where profile_id = '${profile}'`);
    const id = await idOf(await requestLeave(m));
    const res = await decide(w.O, id, true);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: 'approved' });
    expect(await db.rows(`select status, decided_by from public.leave_requests where id = '${id}'`)).toEqual([['approved', w.O.userId]]);
    expect(await db.rows(`select role, own_profile_id = '${profile}', group_id <> '${w.g1}' from public.memberships where account_id = '${m.userId}'`)).toEqual([['owner', 'true', 'true']]);
    expect(await db.rows(`select object_key from public.documents where profile_id = '${profile}'`)).toEqual(keys);
    expect(await rest(w.C, `profiles?id=eq.${profile}`)).toEqual([]);
    expect(await rest(w.O, `documents?profile_id=eq.${profile}`)).toEqual([]);
    expect((await rest(m, `profiles?id=eq.${profile}`)).length).toBe(1);
    expect((await rest(m, `profiles?group_id=eq.${w.g1}`))).toEqual([]);
    expect((await decide(w.O, id, true)).status, 'deciding twice').toBe(409);
  });

  it('STORY-068 AC7 the owner declines: 200 declined, nothing moves, and the requester can read the answer on their own row', async () => {
    const v = await freshMember('viewer');
    const id = await idOf(await requestLeave(v));
    const res = await decide(w.O, id, false);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: 'declined' });
    expect(await db.rows(`select group_id = '${w.g1}' from public.memberships where account_id = '${v.userId}'`)).toEqual([['true']]);
    expect((await rest(v, `leave_requests?id=eq.${id}`))[0]!.status).toBe('declined');
  });

  it('STORY-068 AC9 an approval writes one ids-only leave entry in the old family, and G1 reads it; a refused call writes none', async () => {
    const m = await freshMember();
    await db.exec(`delete from public.activity_log`);
    const id = await idOf(await requestLeave(m));
    await decide(w.C, id, true);
    expect(await db.rows(`select count(*) from public.activity_log`)).toEqual([['0']]);
    await decide(w.O, id, true);
    expect(await db.rows(`select action, actor_account_id, group_id, target_account_id, invite_id, document_id, old_role, new_role from public.activity_log`)).toEqual([['leave', m.userId, w.g1, '', '', '', '', '']]);
    expect((await rest(w.O, 'activity_log?action=eq.leave')).length).toBe(1);
  });

  it('STORY-068 any body other than {request_id, approve: true|false} is a 400 and changes nothing', async () => {
    const m = await freshMember();
    const id = await idOf(await requestLeave(m));
    for (const body of [{ request_id: id }, { request_id: id, approve: 'yes' }, { request_id: 'x', approve: true }, { request_id: id, approve: true, extra: 1 }, {}]) {
      expect((await call('decide-leave', w.O, body)).status, JSON.stringify(body)).toBe(400);
    }
    expect(await db.rows(`select status from public.leave_requests where id = '${id}'`)).toEqual([['pending']]);
  });
});
