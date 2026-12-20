// STORY-062 cells 1-12 through the real Edge Functions (docs/testing/SLICE3_ACCEPTANCE.md section 3.3 and 5): change a member's role and transfer
// ownership. Real sessions for O (owner), C (caregiver), M (member), V (viewer) of family one and O2 (owner), M2 (member) of family two.
//   POST change-role         {target_account_id, role}   -> 200 {ok:true}
//   POST transfer-ownership  {target_account_id}         -> 200 {ok:true}
// Bearer access token required (401 {error:'unauthorized'} otherwise). Errors are {error: <code>} and nothing else: 403 forbidden, 404 not_found,
// 400 invalid_role / invalid_target / bad_request (a body that is not exactly the documented keys, or an id that is not a uuid). The account comes
// from the verified session; no body field can name the actor. Both functions set verify_jwt = false in config.toml and check the token themselves.
// Needs `supabase start`, `supabase functions serve` and the stand-in provider (CI job `functions`).
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { openDb, requireEnv } from './helpers/flow.ts';
import { resetSql } from '../../../../e2e/support/seed.ts';
import { buildWorld, call, readJson, restoreWorld, uuidRe, type World } from './helpers/slice3.ts';

let db: Awaited<ReturnType<typeof openDb>>;
let w: World;
beforeAll(async () => { requireEnv(); db = await openDb(); await db.exec(resetSql()); w = await buildWorld(db); }, 120_000);
afterAll(async () => { await db?.close(); });
beforeEach(async () => { await restoreWorld(db, w); });

const roleOf = async (id: string) => (await db.rows(`select role from public.memberships where account_id = '${id}'`))[0]?.[0];
const roles = async () => (await db.rows(`select account_id, role from public.memberships order by account_id`)).map((r) => r.join(':')).join('|');
const log = async () => db.rows(`select action, actor_account_id, target_account_id, group_id, old_role, new_role, profile_id, invite_id, document_id from public.activity_log order by at, id`);
const changeRole = (who: Parameters<typeof call>[1], target: string, role: unknown) => call('change-role', who, { target_account_id: target, role });
const transfer = (who: Parameters<typeof call>[1], target: string) => call('transfer-ownership', who, { target_account_id: target });

describe('STORY-062 change role (cells 1-7)', () => {
  it('STORY-062 cell 1 the owner changes a member to caregiver and a caregiver to viewer', async () => {
    const a = await changeRole(w.O, w.M.userId, 'caregiver');
    expect(a.status).toBe(200);
    expect(await a.json()).toEqual({ ok: true });
    expect(await roleOf(w.M.userId)).toBe('caregiver');
    const b = await changeRole(w.O, w.C.userId, 'viewer');
    expect(b.status).toBe(200);
    expect(await roleOf(w.C.userId)).toBe('viewer');
    expect(await roleOf(w.O.userId)).toBe('owner');
    expect(await roleOf(w.V.userId)).toBe('viewer');
  });

  it('STORY-062 cells 2-4 caregiver, member and viewer are denied with 403 and a generic body, and nothing changes', async () => {
    const before = await roles();
    const attempts: Array<[string, Response]> = [
      ['C self to owner', await changeRole(w.C, w.C.userId, 'owner')],
      ['C member to viewer', await changeRole(w.C, w.M.userId, 'viewer')],
      ['M self to caregiver', await changeRole(w.M, w.M.userId, 'caregiver')],
      ['V self to member', await changeRole(w.V, w.V.userId, 'member')],
      ['V demotes M', await changeRole(w.V, w.M.userId, 'viewer')],
    ];
    for (const [name, res] of attempts) {
      expect(res.status, name).toBe(403);
      expect(await res.json(), name).toEqual({ error: 'forbidden' });
    }
    expect(await roles()).toBe(before);
    expect(await log()).toEqual([]);
  });

  it('STORY-062 cell 5 nobody can set the owner role, and the owner cannot demote themselves', async () => {
    const before = await roles();
    const toOwner = await changeRole(w.O, w.M.userId, 'owner');
    expect(toOwner.status).toBe(400);
    expect(await toOwner.json()).toEqual({ error: 'invalid_role' });
    const unknown = await changeRole(w.O, w.M.userId, 'admin');
    expect(unknown.status).toBe(400);
    expect(await unknown.json()).toEqual({ error: 'invalid_role' });
    const self = await changeRole(w.O, w.O.userId, 'caregiver');
    expect(self.status).toBe(400);
    expect(await self.json()).toEqual({ error: 'invalid_target' });
    expect(await roles()).toBe(before);
  });

  it('STORY-062 cell 6 cross-group is 404 for every role in both directions, with the same body as an id that does not exist', async () => {
    const before = await roles();
    const nobody = '00000000-0000-0000-0000-0000000000f9';
    const attempts: Array<[string, Response]> = [
      ['O to M2', await changeRole(w.O, w.M2.userId, 'viewer')],
      ['C to M2', await changeRole(w.C, w.M2.userId, 'viewer')],
      ['M to M2', await changeRole(w.M, w.M2.userId, 'viewer')],
      ['V to M2', await changeRole(w.V, w.M2.userId, 'viewer')],
      ['O2 to M', await changeRole(w.O2, w.M.userId, 'viewer')],
      ['O2 to O', await changeRole(w.O2, w.O.userId, 'viewer')],
      ['O to nobody', await changeRole(w.O, nobody, 'viewer')],
    ];
    for (const [name, res] of attempts) {
      expect(res.status, name).toBe(404);
      expect(await res.json(), name).toEqual({ error: 'not_found' });
    }
    expect(await roles()).toBe(before);
    expect(await log()).toEqual([]);
  });

  it('STORY-062 cell 7 / STORY-070 AC12 a role change writes one role_change entry with ids and the two roles only', async () => {
    await changeRole(w.O, w.M.userId, 'caregiver');
    expect(await log()).toEqual([['role_change', w.O.userId, w.M.userId, w.g1, 'member', 'caregiver', '', '', '']]);
  });

  it('STORY-062 the request is validated: missing, wrong-typed or extra fields are 400 bad_request and change nothing', async () => {
    const before = await roles();
    const bodies: unknown[] = [
      {}, { target_account_id: w.M.userId }, { role: 'viewer' }, { target_account_id: 'not-a-uuid', role: 'viewer' },
      { target_account_id: w.M.userId, role: 5 }, { target_account_id: w.M.userId, role: 'viewer', actor_account_id: w.O.userId },
      { target_account_id: w.M.userId, role: 'viewer', group_id: w.g1 }, 'not json', [],
    ];
    for (const b of bodies) {
      const res = await call('change-role', w.O, b);
      expect(res.status, JSON.stringify(b)).toBe(400);
      expect(await res.json(), JSON.stringify(b)).toEqual({ error: 'bad_request' });
    }
    expect(await roles()).toBe(before);
  });

  it('STORY-062 the actor is the verified session, never a body field: a member who names the owner as actor is still a member', async () => {
    const res = await call('change-role', w.M, { target_account_id: w.V.userId, role: 'member', actor: w.O.userId });
    expect([400, 403]).toContain(res.status);
    expect(await roleOf(w.V.userId)).toBe('viewer');
  });

  it('STORY-062 no, garbage or publishable-key-only bearer is 401 unauthorized and changes nothing', async () => {
    const before = await roles();
    for (const who of [null, { accessToken: 'garbage' }, { accessToken: process.env.SUPABASE_PUBLISHABLE_KEY ?? 'x' }]) {
      const res = await changeRole(who, w.M.userId, 'viewer');
      expect(res.status).toBe(401);
      expect(await res.json()).toEqual({ error: 'unauthorized' });
      const res2 = await transfer(who, w.C.userId);
      expect(res2.status).toBe(401);
    }
    expect(await roles()).toBe(before);
  });

  it('STORY-062 answers never carry membership data: no email, name, id or role in any response body', async () => {
    const bodies: string[] = [];
    for (const res of [await changeRole(w.O, w.M.userId, 'caregiver'), await changeRole(w.C, w.M.userId, 'viewer'), await changeRole(w.O, w.M2.userId, 'viewer'), await changeRole(w.O, w.M.userId, 'owner')]) bodies.push(await res.text());
    for (const text of bodies) {
      expect(text).not.toMatch(/@example\.test|Mina|Olive|Carol|Vik|Max|Ola/);
      expect(text).not.toMatch(uuidRe.source.replace(/^\^|\$$/g, ''));
    }
  });
});

describe('STORY-062 transfer ownership (cells 8-12)', () => {
  it('STORY-062 cell 8 the owner transfers to the caregiver: C is owner, O is caregiver, the group has one owner', async () => {
    const res = await transfer(w.O, w.C.userId);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(await roleOf(w.C.userId)).toBe('owner');
    expect(await roleOf(w.O.userId)).toBe('caregiver');
    expect(await roleOf(w.M.userId)).toBe('member');
    expect(await roleOf(w.V.userId)).toBe('viewer');
    expect(await db.rows(`select count(*) from public.memberships where group_id = '${w.g1}' and role = 'owner'`)).toEqual([['1']]);
    expect(await roleOf(w.O2.userId)).toBe('owner');
  });

  it('STORY-062 cell 8 afterwards the new owner can act and the former owner is denied with the same tokens (no stale rights)', async () => {
    await transfer(w.O, w.C.userId);
    expect((await changeRole(w.C, w.M.userId, 'viewer')).status).toBe(200);
    const denied = await changeRole(w.O, w.M.userId, 'member');
    expect(denied.status).toBe(403);
    expect((await transfer(w.O, w.M.userId)).status).toBe(403);
  });

  it('STORY-062 cell 9 caregiver, member and viewer are denied with 403', async () => {
    const before = await roles();
    for (const [who, name] of [[w.C, 'C'], [w.M, 'M'], [w.V, 'V']] as const) {
      const res = await transfer(who, who.userId);
      expect(res.status, name).toBe(403);
      expect(await res.json(), name).toEqual({ error: 'forbidden' });
    }
    expect((await transfer(w.C, w.M.userId)).status).toBe(403);
    expect(await roles()).toBe(before);
  });

  it('STORY-062 cell 10 a target without an account is refused and nothing changes', async () => {
    const [x] = await db.rows(`insert into public.profiles (group_id, full_name) values ('${w.g1}', 'Xavier Xtra') returning id`);
    const before = await roles();
    for (const target of [x![0]!, '00000000-0000-0000-0000-0000000000f9']) {
      const res = await transfer(w.O, target);
      expect([400, 404]).toContain(res.status);
      const body = await readJson(res);
      expect(['not_found', 'invalid_target']).toContain(body.error);
    }
    expect((await transfer(w.O, w.O.userId)).status).toBe(400);
    expect(await roles()).toBe(before);
    expect(await log()).toEqual([]);
  });

  it('STORY-062 cell 11 cross-group transfers are 404 in both directions', async () => {
    const before = await roles();
    for (const res of [await transfer(w.O, w.M2.userId), await transfer(w.O2, w.M.userId), await transfer(w.M, w.M2.userId)]) {
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({ error: 'not_found' });
    }
    expect(await roles()).toBe(before);
  });

  it('STORY-062 cell 12 / STORY-070 AC12 a transfer writes a role_change entry for each of the two accounts, ids and roles only', async () => {
    await transfer(w.O, w.C.userId);
    const entries = (await log()).map((r) => r.join(','));
    expect(entries).toHaveLength(2);
    expect(entries).toContain(['role_change', w.O.userId, w.C.userId, w.g1, 'caregiver', 'owner', '', '', ''].join(','));
    expect(entries).toContain(['role_change', w.O.userId, w.O.userId, w.g1, 'owner', 'caregiver', '', '', ''].join(','));
  });

  it('STORY-062 the transfer request takes exactly {target_account_id}: anything else is 400 bad_request', async () => {
    const before = await roles();
    for (const b of [{}, { target_account_id: 'x' }, { target_account_id: w.C.userId, role: 'owner' }, { target_account_id: w.C.userId, actor_account_id: w.O.userId }]) {
      const res = await call('transfer-ownership', w.O, b);
      expect(res.status, JSON.stringify(b)).toBe(400);
      expect(await res.json()).toEqual({ error: 'bad_request' });
    }
    expect(await roles()).toBe(before);
  });
});

describe('STORY-062 / compliance logs', () => {
  it('STORY-062 / STORY-070 AC12 no email, display name or account id appears in the function logs after these calls', async () => {
    const logFile = process.env.FUNCTIONS_LOG_FILE;
    if (!logFile) throw new Error('FUNCTIONS_LOG_FILE must name the file the functions server output is written to');
    const startAt = readFileSync(logFile, 'utf8').length;
    await changeRole(w.O, w.M.userId, 'caregiver');
    await changeRole(w.C, w.M.userId, 'viewer');
    await changeRole(w.O, w.M2.userId, 'viewer');
    await transfer(w.O, w.C.userId);
    await transfer(w.O, w.C.userId);
    await new Promise((r) => setTimeout(r, 1500));
    const text = readFileSync(logFile, 'utf8').slice(startAt);
    expect(text.length, 'the functions produced no log output: is FUNCTIONS_LOG_FILE the right file?').toBeGreaterThan(0);
    for (const a of [w.O, w.C, w.M, w.V, w.M2, w.O2]) {
      for (const secret of [a.email, a.name, a.userId, a.accessToken]) expect(text.includes(secret), `a value of ${a.name} found in function logs`).toBe(false);
    }
  });
});
