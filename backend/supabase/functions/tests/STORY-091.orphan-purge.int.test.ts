// STORY-091 / STORY-086 / THREAT_MODEL S5: a person who signs in with Google but never completes redeem leaves an auth user and a claim; the privacy
// text promises they are removed after 24 hours, and this test is what that promise rests on. remove-orphan-auth-users is a stub in slice 1
// (STORY-082.purge-stubs, protected, still holds on an empty database: {"processed":0}); this file fails until it is implemented.
// Contract: POST with x-job-secret; removes every auth user with NO membership whose created_at is more than 24 h old, together with their
// invite_claims row; keeps younger ones and every member whatever their age; answers 200 {"processed": <number removed>}.
// Needs `supabase start` and `supabase functions serve`. Env: SUPABASE_URL, JOB_SECRET (plus the helpers' env).
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { IDS, freshFamily, newInvite, openDb, requireEnv, SUPABASE_URL } from './helpers/flow.ts';

const jobSecret = process.env.JOB_SECRET ?? '';
let db: Awaited<ReturnType<typeof openDb>>;
beforeAll(async () => { requireEnv(); if (!jobSecret) throw new Error('JOB_SECRET must be set'); db = await openDb(); });
afterAll(async () => { await db?.close(); });
beforeEach(async () => { await freshFamily(db); });

const run = () => fetch(`${SUPABASE_URL}/functions/v1/remove-orphan-auth-users`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-job-secret': jobSecret }, body: '{}' });
async function orphan(email: string, ageHours: number, withClaim = true) {
  const id = crypto.randomUUID();
  await db.exec(`insert into auth.users (id, email, created_at) values ('${id}', '${email}', now() - interval '${ageHours} hours')`);
  if (withClaim) {
    const token = await newInvite(db);
    await db.exec(`insert into public.invite_claims (email, invite_id, expires_at, display_name) select '${email}', id, now() + interval '5 minutes', 'Orphan' from public.invites where token_hash = sha256(convert_to('${token}', 'UTF8'))`);
  }
  return id;
}
const exists = async (id: string) => (await db.rows(`select count(*) from auth.users where id = '${id}'`))[0]![0] === '1';
const claims = async (email: string) => (await db.rows(`select count(*) from public.invite_claims where email = '${email}'`))[0]![0];

describe('STORY-091 orphan auth users are purged after 24 hours', () => {
  it('STORY-091 an auth user with no membership, older than 24 hours, is removed together with their claim', async () => {
    const id = await orphan('old-orphan@example.test', 25);
    const res = await run();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ processed: 1 });
    expect(await exists(id)).toBe(false);
    expect(await claims('old-orphan@example.test')).toBe('0');
  });

  it('STORY-091 an orphan younger than 24 hours is kept, with their claim, so a join in progress is never cut off', async () => {
    const id = await orphan('young-orphan@example.test', 23);
    const res = await run();
    expect(await res.json()).toEqual({ processed: 0 });
    expect(await exists(id)).toBe(true);
    expect(await claims('young-orphan@example.test')).toBe('1');
  });

  it('STORY-091 a member is never removed, however old the sign-in is', async () => {
    await db.exec(`update auth.users set created_at = now() - interval '400 days' where id = '${IDS.owner}'`);
    const res = await run();
    expect(await res.json()).toEqual({ processed: 0 });
    expect(await exists(IDS.owner)).toBe(true);
    expect(await db.rows(`select count(*) from public.accounts where id = '${IDS.owner}'`)).toEqual([['1']]);
  });

  it('STORY-091 in one run only the old orphans go: old orphan removed, young orphan and member kept, and the count is exact', async () => {
    const oldA = await orphan('old-a@example.test', 30);
    const oldB = await orphan('old-b@example.test', 100, false);
    const young = await orphan('young@example.test', 1);
    await db.exec(`update auth.users set created_at = now() - interval '48 hours' where id = '${IDS.owner}'`);
    const res = await run();
    expect(await res.json()).toEqual({ processed: 2 });
    expect(await exists(oldA)).toBe(false);
    expect(await exists(oldB)).toBe(false);
    expect(await exists(young)).toBe(true);
    expect(await exists(IDS.owner)).toBe(true);
  });

  it('STORY-091 a second run removes nothing more', async () => {
    await orphan('old-orphan@example.test', 30);
    await run();
    expect(await (await run()).json()).toEqual({ processed: 0 });
  });

  it('STORY-091 the function is secret-gated: no secret, no purge', async () => {
    const id = await orphan('old-orphan@example.test', 30);
    const res = await fetch(`${SUPABASE_URL}/functions/v1/remove-orphan-auth-users`, { method: 'POST', body: '{}' });
    expect(res.status).toBe(401);
    expect(await exists(id)).toBe(true);
  });
});
