// STORY-086 AC1, AC2, AC3, AC4, AC6, AC7 end to end through real Supabase Auth: the Before User Created hook decides who may
// become a user. The exact 10-minute boundary is proved in pgTAP (STORY-086_invite_only.test.sql, injected clock); here the
// margins are 20 seconds either side, because a live server's clock cannot be injected.
// UNVERIFIED: the shape of the hook-rejection response. This file only requires the marker `invite_only` somewhere in the
// response body (the client maps it to the invite-only screen, packages/core STORY-085.signin-flow.test.ts).
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { IDENTITIES, NOTHING_NEW, counts, freshFamily, idToken, joinThroughFlow, newInvite, openDb, prepare, randomToken, requireEnv, signIn } from './helpers/flow.ts';

let db: Awaited<ReturnType<typeof openDb>>;
beforeAll(async () => { requireEnv(); db = await openDb(); });
afterAll(async () => { await db?.close(); });
beforeEach(async () => { await freshFamily(db); });

const who = (k: keyof typeof IDENTITIES) => IDENTITIES[k]!.email;
async function expectInviteOnly(res: Response) {
  const text = await res.text();
  expect(res.status, text).toBeGreaterThanOrEqual(400);
  expect(text).toContain('invite_only');
}

describe('STORY-086 sign-up by invitation only', () => {
  it('STORY-086 AC1 a Google identity with no account and no claim is rejected; no auth user, account, profile or membership is created', async () => {
    const nonce = randomToken();
    await expectInviteOnly(await signIn(await idToken('stranger', nonce), nonce));
    expect(await counts(db, who('stranger'))).toEqual([...NOTHING_NEW]);
  });

  it('STORY-086 AC2 a claim for email A does not let email B sign up', async () => {
    const token = await newInvite(db);
    const nA = randomToken();
    expect((await prepare(token, await idToken('sister', nA), nA)).status).toBe(200);
    const nB = randomToken();
    await expectInviteOnly(await signIn(await idToken('brother', nB), nB));
    expect((await counts(db, who('brother')))[0]).toBe(0);
    // A's claim is untouched and still works
    const s = await signIn(await idToken('sister', nA), nA);
    expect(s.status, await s.clone().text()).toBe(200);
  });

  it('STORY-086 AC3 a claim with 20 seconds left allows sign-up; one that expired 1 second ago does not', async () => {
    for (const [offset, allowed] of [['+ interval \'20 seconds\'', true], ['- interval \'1 second\'', false]] as const) {
      await freshFamily(db);
      const token = await newInvite(db);
      await db.exec(`insert into public.invite_claims (email, invite_id, expires_at, display_name) select '${who('sister')}', id, now() ${offset}, 'Sita' from public.invites where token_hash = sha256(convert_to('${token}', 'UTF8'))`);
      const nonce = randomToken();
      const res = await signIn(await idToken('sister', nonce), nonce);
      if (allowed) expect(res.status, await res.clone().text()).toBe(200);
      else { await expectInviteOnly(res); expect((await counts(db, who('sister')))[0]).toBe(0); }
    }
  });

  it.each([
    ['expired', { expiresAt: `now() - interval '1 second'` }],
    ['already used', { used: true }],
  ])('STORY-086 AC4 an %s invite: prepare-invite writes no claim, so sign-up is rejected', async (_n, seed) => {
    const token = await newInvite(db, seed);
    const nonce = randomToken();
    const id = await idToken('sister', nonce);
    expect((await prepare(token, id, nonce)).status).toBeGreaterThanOrEqual(400);
    expect((await counts(db, who('sister')))[4]).toBe(0); // invite_claims
    await expectInviteOnly(await signIn(id, nonce));
  });

  it('STORY-086 AC4 an unknown invite: prepare-invite writes no claim, so sign-up is rejected', async () => {
    const nonce = randomToken();
    const id = await idToken('sister', nonce);
    expect((await prepare(randomToken(), id, nonce)).status).toBeGreaterThanOrEqual(400);
    expect((await counts(db, who('sister')))[4]).toBe(0);
    await expectInviteOnly(await signIn(id, nonce));
  });

  it('STORY-086 AC6 an existing member signs in again with no claim', async () => {
    const joined = await joinThroughFlow(db, 'sister');
    expect((await counts(db, who('sister')))[4]).toBe(0); // the claim was consumed
    const nonce = randomToken();
    const res = await signIn(await idToken('sister', nonce), nonce);
    expect(res.status, await res.clone().text()).toBe(200);
    expect(((await res.json()) as { user: { id: string } }).user.id).toBe(joined.userId);
  });

  it('STORY-086 AC7 if the hook errors, sign-up fails closed: no user is created, even with a live claim', async () => {
    const token = await newInvite(db);
    await db.exec(`insert into public.invite_claims (email, invite_id, expires_at, display_name) select '${who('sister')}', id, now() + interval '5 minutes', 'Sita' from public.invites where token_hash = sha256(convert_to('${token}', 'UTF8'))`);
    const def = ((await db.client.query(`select pg_get_functiondef('public.hook_before_user_created(jsonb)'::regprocedure) as def`)).rows[0] as { def: string }).def;
    try {
      await db.exec(`create or replace function public.hook_before_user_created(event jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$ begin raise exception 'simulated hook failure'; end $$`);
      const nonce = randomToken();
      const res = await signIn(await idToken('sister', nonce), nonce);
      expect(res.status).toBeGreaterThanOrEqual(400);
      expect((await counts(db, who('sister')))[0]).toBe(0);
    } finally {
      await db.exec(def);
    }
    // restored: the same claim now works, so the failure above was the simulated error and nothing else
    const nonce2 = randomToken();
    expect((await signIn(await idToken('sister', nonce2), nonce2)).status).toBe(200);
  });
});
