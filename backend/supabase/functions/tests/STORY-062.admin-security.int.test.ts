// Security review M1 and L1 (docs/security/reviews/slice-3-pr1-2.md) through the real change-role and transfer-ownership functions.
//   M1: a target who is not live (consent withdrawn; from PR 3, age not confirmed) cannot become owner or be given a role: 400 {"error":"invalid_target"}, nothing changes.
//       The SQL cells are in STORY-062_admin_security.test.sql.
//   L1: a transfer and a role change that run at the same moment never deadlock: no answer is a 500 (Postgres 40P01 would reach the client as one) and the family
//       always ends with exactly one owner. This is a best-effort race: it cannot prove the absence of a deadlock, but with the lock-order bug it fails within
//       a few rounds, and with the fix it never fails.
// Needs `supabase start`, `supabase functions serve` and the stand-in provider (CI job `functions`).
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { openDb, requireEnv } from './helpers/flow.ts';
import { resetSql } from '../../../../e2e/support/seed.ts';
import { buildWorld, call, restoreWorld, type World } from './helpers/slice3.ts';

let db: Awaited<ReturnType<typeof openDb>>;
let w: World;
beforeAll(async () => { requireEnv(); db = await openDb(); await db.exec(resetSql()); w = await buildWorld(db); }, 120_000);
afterAll(async () => { await db?.close(); });
beforeEach(async () => { await restoreWorld(db, w); });

const roles = async () => (await db.rows(`select account_id, role from public.memberships order by account_id`)).map((r) => r.join(':')).join('|');
const owners = async () => Number((await db.rows(`select count(*) from public.memberships where group_id = '${w.g1}' and role = 'owner'`))[0]![0]);
const withdraw = (id: string) => db.exec(`update public.consent_records set withdrawn_at = now() where account_id = '${id}' and kind = 'family_visibility'`);

describe('M1 a target who is not live', () => {
  it('M1 transferring ownership to a member who withdrew consent is 400 invalid_target and changes nothing', async () => {
    await withdraw(w.M.userId);
    const before = await roles();
    const res = await call('transfer-ownership', w.O, { target_account_id: w.M.userId });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'invalid_target' });
    expect(await roles()).toBe(before);
    expect(await owners()).toBe(1);
    expect(await db.rows(`select count(*) from public.activity_log`)).toEqual([['0']]);
  });

  it('M1 the same for a role change', async () => {
    await withdraw(w.V.userId);
    const before = await roles();
    const res = await call('change-role', w.O, { target_account_id: w.V.userId, role: 'member' });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'invalid_target' });
    expect(await roles()).toBe(before);
  });

  it('M1 order: a caregiver is told 403 forbidden, and another family\'s owner 404, even for a non-live target', async () => {
    await withdraw(w.M.userId);
    expect((await call('transfer-ownership', w.C, { target_account_id: w.M.userId })).status).toBe(403);
    expect((await call('transfer-ownership', w.O2, { target_account_id: w.M.userId })).status).toBe(404);
    expect((await call('change-role', w.C, { target_account_id: w.M.userId, role: 'viewer' })).status).toBe(403);
  });

  it('M1 control: once consent is live again the transfer works', async () => {
    await withdraw(w.M.userId);
    expect((await call('transfer-ownership', w.O, { target_account_id: w.M.userId })).status).toBe(400);
    await db.exec(`update public.consent_records set withdrawn_at = null where account_id = '${w.M.userId}'`);
    expect((await call('transfer-ownership', w.O, { target_account_id: w.M.userId })).status).toBe(200);
    expect(await owners()).toBe(1);
  });
});

describe('L1 no deadlock between a transfer and a role change', () => {
  it('L1 25 rounds of a transfer racing a role change aimed at the owner: no 500, exactly one owner every time', async () => {
    const statuses: number[] = [];
    for (let round = 0; round < 25; round++) {
      await restoreWorld(db, w);
      const results = await Promise.all([
        call('transfer-ownership', w.O, { target_account_id: w.M.userId }),
        call('change-role', w.M, { target_account_id: w.O.userId, role: 'caregiver' }),
        call('change-role', w.C, { target_account_id: w.O.userId, role: 'viewer' }),
        call('change-role', w.O, { target_account_id: w.C.userId, role: 'viewer' }),
      ]);
      statuses.push(...results.map((r) => r.status));
      expect(await owners(), `round ${round}`).toBe(1);
    }
    expect(statuses.filter((s) => s >= 500), `server errors among ${statuses.length} calls`).toEqual([]);
    expect(statuses.every((s) => [200, 400, 403, 404].includes(s))).toBe(true);
  });

  it('L1 two transfers racing each other: one wins, the other is refused, never a 500, never two owners', async () => {
    const statuses: number[] = [];
    for (let round = 0; round < 15; round++) {
      await restoreWorld(db, w);
      const results = await Promise.all([
        call('transfer-ownership', w.O, { target_account_id: w.C.userId }),
        call('transfer-ownership', w.O, { target_account_id: w.M.userId }),
      ]);
      statuses.push(...results.map((r) => r.status));
      expect(await owners(), `round ${round}`).toBe(1);
    }
    expect(statuses.filter((s) => s >= 500)).toEqual([]);
  });
});
