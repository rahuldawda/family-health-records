// STORY-091 / STORY-086 / THREAT_MODEL S5: a person who signs in with Google but never completes redeem leaves an auth user and a claim; the privacy
// text promises they are removed after 24 hours, and this test is what that promise rests on. remove-orphan-auth-users is a stub in slice 1
// (STORY-082.purge-stubs, protected, still holds on an empty database: {"processed":0}); this file fails until it is implemented.
// Contract: POST with x-job-secret; an orphan is an auth user with NO public.accounts row (ADR-003, THREAT_MODEL S5) whose created_at is more than
// 24 h old. The job removes every orphan together with their invite_claims row and answers 200 {"processed": <number removed>}. It keeps younger
// ones and anyone with an accounts row, whatever their age and even with no membership: a member removed by the owner (STORY-069) keeps their
// accounts row and is deleted only through STORY-088 with a tombstone, never by this job.
// Needs `supabase start` and `supabase functions serve`. Env: SUPABASE_URL, JOB_SECRET (plus the helpers' env).
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { IDS, freshFamily, newInvite, openDb, requireEnv, SUPABASE_URL } from './helpers/flow.ts';

const jobSecret = process.env.JOB_SECRET ?? '';
let db: Awaited<ReturnType<typeof openDb>>;
beforeAll(async () => { requireEnv(); if (!jobSecret) throw new Error('JOB_SECRET must be set'); db = await openDb(); });
afterAll(async () => { await db?.close(); });
beforeEach(async () => { await freshFamily(db); });

const run = () => fetch(`${SUPABASE_URL}/functions/v1/remove-orphan-auth-users`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-job-secret': jobSecret }, body: '{}' });
// A claim lives 10 minutes, so its age is expires_at + 10 min back from now: 'fresh' was made seconds ago (expires in about 10 minutes),
// 'old' was made about 25 hours ago (expired about 24 h 50 min ago). There is no created_at column in the contract.
async function orphan(email: string, ageHours: number, claim: 'none' | 'fresh' | 'old' = 'fresh') {
  const id = crypto.randomUUID();
  await db.exec(`insert into auth.users (id, email, created_at) values ('${id}', '${email}', now() - interval '${ageHours} hours')`);
  if (claim !== 'none') {
    const token = await newInvite(db);
    const expires = claim === 'fresh' ? `now() + interval '5 minutes'` : `now() - interval '25 hours'`;
    await db.exec(`insert into public.invite_claims (email, invite_id, expires_at, display_name, google_sub) select '${email}', id, ${expires}, 'Orphan', 'standin-sub-' || split_part('${email}', '@', 1) from public.invites where token_hash = sha256(convert_to('${token}', 'UTF8'))`);
  }
  return id;
}
const exists = async (id: string) => (await db.rows(`select count(*) from auth.users where id = '${id}'`))[0]![0] === '1';
const claims = async (email: string) => (await db.rows(`select count(*) from public.invite_claims where email = '${email}'`))[0]![0];

describe('STORY-091 orphan auth users are purged after 24 hours', () => {
  it('STORY-091 an orphan older than 24 hours is removed together with its claims that are older than 24 hours', async () => {
    const id = await orphan('old-orphan@example.test', 25, 'old');
    const res = await run();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ processed: 1 });
    expect(await exists(id)).toBe(false);
    expect(await claims('old-orphan@example.test')).toBe('0');
  });

  it('STORY-091 L10 a claim younger than 24 hours survives the purge even when its auth user is an old orphan (the person may be retrying the join)', async () => {
    const id = await orphan('retrying@example.test', 25, 'fresh');
    const res = await run();
    expect(await res.json()).toEqual({ processed: 1 });
    expect(await exists(id)).toBe(false);
    expect(await claims('retrying@example.test')).toBe('1');
  });

  it('STORY-091 an orphan younger than 24 hours is kept, with their claim, so a join in progress is never cut off', async () => {
    const id = await orphan('young-orphan@example.test', 23);
    const res = await run();
    expect(await res.json()).toEqual({ processed: 0 });
    expect(await exists(id)).toBe(true);
    expect(await claims('young-orphan@example.test')).toBe('1');
  });

  it('STORY-091 an auth user aged 48 hours with an accounts row and no membership (a removed member) is kept, and processed is 0', async () => {
    const id = crypto.randomUUID();
    await db.exec(`insert into auth.users (id, email, created_at) values ('${id}', 'removed-member@example.test', now() - interval '48 hours');
      insert into public.accounts (id, display_name) values ('${id}', 'Removed Member')`);
    const res = await run();
    expect(await res.json()).toEqual({ processed: 0 });
    expect(await exists(id)).toBe(true);
    expect(await db.rows(`select count(*) from public.accounts where id = '${id}'`)).toEqual([['1']]);
  });

  it('STORY-091 a member (accounts row and membership) is never removed, however old the sign-in is', async () => {
    await db.exec(`update auth.users set created_at = now() - interval '400 days' where id = '${IDS.owner}'`);
    const res = await run();
    expect(await res.json()).toEqual({ processed: 0 });
    expect(await exists(IDS.owner)).toBe(true);
    expect(await db.rows(`select count(*) from public.accounts where id = '${IDS.owner}'`)).toEqual([['1']]);
  });

  it('STORY-091 in one run only the old orphans go: old orphan removed, young orphan and member kept, and the count is exact', async () => {
    const oldA = await orphan('old-a@example.test', 30);
    const oldB = await orphan('old-b@example.test', 100, 'none');
    const young = await orphan('young@example.test', 1);
    await db.exec(`update auth.users set created_at = now() - interval '48 hours' where id = '${IDS.owner}'`);
    const removedMember = crypto.randomUUID();
    await db.exec(`insert into auth.users (id, email, created_at) values ('${removedMember}', 'removed-member@example.test', now() - interval '72 hours');
      insert into public.accounts (id, display_name) values ('${removedMember}', 'Removed Member')`);
    const res = await run();
    expect(await res.json()).toEqual({ processed: 2 });
    expect(await exists(removedMember)).toBe(true);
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

  it('STORY-091 the function is secret-gated: no secret or a wrong secret gives 401 and purges nothing', async () => {
    const id = await orphan('old-orphan@example.test', 30);
    for (const headers of [{}, { 'x-job-secret': 'wrong' }] as Record<string, string>[]) {
      const res = await fetch(`${SUPABASE_URL}/functions/v1/remove-orphan-auth-users`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: '{}' });
      expect(res.status, JSON.stringify(headers)).toBe(401);
      expect(await res.json()).toEqual({ error: 'unauthorized' });
    }
    expect(await exists(id)).toBe(true);
  });
});
