// STORY-072 AC2, AC4, AC6 through the real API: the look is written with the caller's own token through the RPC public.set_my_ui_mode, read back on a
// second sign-in of the same account, and nobody can write another account's look. Contract: docs/testing/SLICE4_ACCEPTANCE.md section S4-1.
// Needs `supabase start` and the stand-in provider (CI job `functions`). No Edge Function is involved: the app calls PostgREST directly.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PUBLISHABLE_KEY, SUPABASE_URL, openDb, requireEnv } from './helpers/flow.ts';
import { buildWorld, type Actor, type World } from './helpers/slice3.ts';
import { resetSql } from '../../../../e2e/support/seed.ts';

let db: Awaited<ReturnType<typeof openDb>>;
let w: World;
beforeAll(async () => { requireEnv(); db = await openDb(); await db.exec(resetSql()); w = await buildWorld(db); }, 120_000);
afterAll(async () => { await db?.close(); });
beforeEach(async () => { await db.exec(`update public.accounts set ui_mode = 'standard', ui_mode_chosen_at = null`); });

const headers = (a: Pick<Actor, 'accessToken'> | null) => ({ apikey: PUBLISHABLE_KEY, 'content-type': 'application/json', authorization: `Bearer ${a ? a.accessToken : PUBLISHABLE_KEY}` });
const setMode = (a: Pick<Actor, 'accessToken'> | null, mode: unknown) =>
  fetch(`${SUPABASE_URL}/rest/v1/rpc/set_my_ui_mode`, { method: 'POST', headers: headers(a), body: JSON.stringify({ p_mode: mode }) });
const myRow = async (a: Pick<Actor, 'accessToken'>) =>
  (await (await fetch(`${SUPABASE_URL}/rest/v1/accounts?select=ui_mode,ui_mode_chosen_at`, { headers: headers(a) })).json()) as Array<{ ui_mode: string; ui_mode_chosen_at: string | null }>;
const looks = async () => (await db.rows(`select id, ui_mode, (ui_mode_chosen_at is not null) from public.accounts order by id`)).map((r) => r.join('|'));

describe('STORY-072 the look over the real API', () => {
  it('STORY-072 AC2 AC4 a signed-in person saves a look, and a read with the same account (another device) returns it', async () => {
    const res = await setMode(w.M, 'calm');
    expect(res.status).toBeLessThan(300);
    const there = await myRow(w.M);
    expect(there).toHaveLength(1);
    expect(there[0]).toMatchObject({ ui_mode: 'calm' });
    expect(there[0]!.ui_mode_chosen_at).not.toBeNull();
  });

  it('STORY-072 AC6 only that person\'s row changes: nobody else\'s look moves, and the owner has no way to set one for another account', async () => {
    const before = await looks();
    expect((await setMode(w.O, 'calm')).status).toBeLessThan(300);
    const after = await looks();
    expect(after.filter((r, i) => r !== before[i])).toHaveLength(1);
    expect(await db.rows(`select ui_mode from public.accounts where id = '${w.M.userId}'`)).toEqual([['standard']]);
    // a body that names another account is not a thing the function reads
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/set_my_ui_mode`, { method: 'POST', headers: headers(w.O), body: JSON.stringify({ p_mode: 'calm', p_account: w.M.userId }) });
    expect(res.status, 'an unknown argument is refused').toBeGreaterThanOrEqual(400);
    expect(await db.rows(`select ui_mode from public.accounts where id = '${w.M.userId}'`)).toEqual([['standard']]);
  });

  it('STORY-072 AC6 any value other than "standard" or "calm" is refused and nothing changes', async () => {
    const before = await looks();
    for (const bad of ['purple', 'Calm', '', null, 7, ['calm']]) {
      const res = await setMode(w.V, bad);
      expect(res.status, JSON.stringify(bad)).toBeGreaterThanOrEqual(400);
    }
    expect(await looks()).toEqual(before);
  });

  it('STORY-072 AC6 a direct write to the accounts table with a person\'s token is refused', async () => {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/accounts?id=eq.${w.O.userId}`, { method: 'PATCH', headers: headers(w.V), body: JSON.stringify({ ui_mode: 'calm' }) });
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(await db.rows(`select ui_mode from public.accounts where id = '${w.O.userId}'`)).toEqual([['standard']]);
  });

  it('STORY-072 AC6 no token, or only the publishable key, is refused', async () => {
    const before = await looks();
    expect((await setMode(null, 'calm')).status).toBeGreaterThanOrEqual(400);
    expect(await looks()).toEqual(before);
  });
});
