// Security review L5 and L6 (docs/security/reviews/slice-3-pr1-2.md, team-lead decision 20 Dec 2026) through the real create-invite function.
//   L5: 20 invites an hour per account and at most 20 open invites per group; the database codes `rate_limited` and `too_many_open_invites` reach the client as
//       429 {"error":"rate_limited"} and 409 {"error":"too_many_open_invites"}. The SQL behaviour is in STORY-066_invite_limits.test.sql.
//   L6: the 200 response of create-invite carries `Cache-Control: no-store` (its body holds the invite link, a bearer secret).
// Contract: docs/testing/SLICE3_ACCEPTANCE.md section 3.4 as amended by docs/testing/s3-protected-amendments/amend-security.mjs.
// Needs `supabase start`, `supabase functions serve` and the stand-in provider (CI job `functions`). Env as STORY-066.create-invite.int.test.ts (WEB_ORIGIN, ...).
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { openDb, requireEnv } from './helpers/flow.ts';
import { resetSql } from '../../../../e2e/support/seed.ts';
import { buildWorld, call, restoreWorld, type World } from './helpers/slice3.ts';

let db: Awaited<ReturnType<typeof openDb>>;
let w: World;
beforeAll(async () => { requireEnv(); if (!process.env.WEB_ORIGIN) throw new Error('WEB_ORIGIN must be set'); db = await openDb(); await db.exec(resetSql()); w = await buildWorld(db); }, 120_000);
afterAll(async () => { await db?.close(); });
beforeEach(async () => { await restoreWorld(db, w); await db.exec(`delete from public.rate_limit_hits`); });

const create = (who: Parameters<typeof call>[1], group = w.g1) => call('create-invite', who, { group_id: group, role: 'member', confirmed_adult: true });
const openCount = async (group: string) => Number((await db.rows(`select count(*) from public.invites where group_id = '${group}' and used_at is null and expires_at > now()`))[0]![0]);

describe('L6 the link is never cached', () => {
  it('L6 the 200 response of create-invite carries Cache-Control: no-store', async () => {
    const res = await create(w.O);
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(((await res.json()) as { link: string }).link).toMatch(/\/join#t=[A-Za-z0-9_-]{43}$/);
  });
});

describe('L5 the hourly limit', () => {
  it('L5 the owner can create 20 invites in an hour; the 21st is 429 rate_limited and writes nothing', async () => {
    const base = Number((await db.rows(`select count(*) from public.invites`))[0]![0]); // the world's own invites are already there
    for (let i = 1; i <= 20; i++) {
      const res = await create(w.O);
      expect(res.status, `invite ${i}`).toBe(200);
      await db.exec(`update public.invites set used_at = now() where used_at is null`); // keep the group cap out of this test
    }
    const res = await create(w.O);
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: 'rate_limited' });
    expect(await db.rows(`select count(*) from public.invites`)).toEqual([[String(base + 20)]]);
    expect(await db.rows(`select count(*) from public.activity_log where action = 'invite'`)).toEqual([['20']]);
  });

  it('L5 the limit is per account: the owner of the other family can still invite', async () => {
    for (let i = 1; i <= 20; i++) { await create(w.O); await db.exec(`update public.invites set used_at = now() where used_at is null`); }
    expect((await create(w.O)).status).toBe(429);
    expect((await create(w.O2, w.g2)).status).toBe(200);
  });

  it('L5 refused requests do not use up the hour: 25 forbidden calls by a member, then the owner still creates one', async () => {
    for (let i = 0; i < 25; i++) expect((await create(w.M)).status).toBe(403);
    expect((await create(w.O)).status).toBe(200);
  });

  it('L5 the limiter keeps no account id or token: only an HMAC key', async () => {
    await create(w.O);
    const dump = (await db.rows(`select string_agg(r::text, ' ') from public.rate_limit_hits r`))[0]![0] ?? '';
    expect(dump).not.toContain(w.O.userId);
    expect(dump).not.toContain(w.O.email);
  });
});

describe('L5 the cap of 20 open invites per group', () => {
  const fill = (n: number) => db.exec(`insert into public.invites (group_id, token_hash, role, created_by, expires_at)
    select '${w.g1}', sha256(convert_to('cap-' || i || '-' || gen_random_uuid(), 'UTF8')), 'member', '${w.O.userId}', now() + interval '3 days' from generate_series(1, ${n}) i`);

  it('L5 with 20 open invites the next one is 409 too_many_open_invites and nothing is written', async () => {
    await fill(20);
    expect(await openCount(w.g1)).toBe(20);
    const res = await create(w.O);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'too_many_open_invites' });
    expect(await openCount(w.g1)).toBe(20);
    expect(await db.rows(`select count(*) from public.activity_log where action = 'invite'`)).toEqual([['0']]);
  });

  it('L5 with 19 open invites one more is accepted, and then the cap holds', async () => {
    await fill(19);
    expect((await create(w.O)).status).toBe(200);
    expect((await create(w.O)).status).toBe(409);
  });

  it('L5 the cap is per group: the other family is not affected', async () => {
    await fill(20);
    expect((await create(w.O2, w.g2)).status).toBe(200);
  });

  it('L5 used and expired invites do not count', async () => {
    await fill(20);
    await db.exec(`update public.invites set used_at = now() where id in (select id from public.invites where used_at is null limit 10);
      update public.invites set expires_at = now() - interval '1 minute' where used_at is null`);
    expect(await openCount(w.g1)).toBe(0);
    expect((await create(w.O)).status).toBe(200);
  });

  it('L5 authorisation comes before the cap: a member still gets 403 and another family\'s owner 404 at the cap', async () => {
    await fill(20);
    expect((await create(w.M)).status).toBe(403);
    expect((await create(w.O2, w.g1)).status).toBe(404);
  });

  it('L5 the owner can still read the open invites at the cap, and the list shows them', async () => {
    await fill(20);
    const res = await call('list-invites', w.O, { group_id: w.g1 });
    expect(res.status).toBe(200);
    expect(((await res.json()) as { invites: unknown[] }).invites).toHaveLength(20);
  });
});
