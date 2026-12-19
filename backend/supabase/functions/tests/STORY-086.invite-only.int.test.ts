// STORY-086 AC1, AC2, AC3, AC4, AC6, AC7 end to end through real Supabase Auth: the Before User Created hook decides who may
// become a user. The exact 10-minute boundary is proved in pgTAP (STORY-086_invite_only.test.sql, injected clock); here the
// margins are 20 seconds either side, because a live server's clock cannot be injected.
// Settled by the backend spike (GoTrue v2.199.0, 19 Dec 2026): a hook rejection {"error":{"http_code":403,"message":"invite_only"}} reaches the client
// as HTTP 403 {"code":403,"error_code":"unknown","msg":"invite_only"}. Tests assert the status and `msg`, never `error_code`. A hook error object
// without http_code makes Auth answer 500 (so the hook always sets it) and still creates no user. enable_signup must be true (false answers 422
// signup_disabled before the hook); the other ways in (password, OTP, phone, anonymous, other providers, OAuth redirect) must all be closed (H1).
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { IDENTITIES, NOTHING_NEW, PUBLISHABLE_KEY, SUPABASE_URL, counts, freshFamily, idToken, joinThroughFlow, newInvite, openDb, prepare, randomToken, requireEnv, signIn } from './helpers/flow.ts';

let db: Awaited<ReturnType<typeof openDb>>;
beforeAll(async () => { requireEnv(); db = await openDb(); });
afterAll(async () => { await db?.close(); });
beforeEach(async () => { await freshFamily(db); });

const who = (k: keyof typeof IDENTITIES) => IDENTITIES[k]!.email;
async function expectInviteOnly(res: Response) {
  const text = await res.text();
  expect(res.status, text).toBe(403);
  expect((JSON.parse(text) as { msg?: string }).msg).toContain('invite_only');
}
const auth = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  fetch(`${SUPABASE_URL}/auth/v1${path}`, { method: 'POST', headers: { 'content-type': 'application/json', apikey: PUBLISHABLE_KEY, ...headers }, body: JSON.stringify(body) });
/** A refused attempt leaves no trace: no auth user for that email, no anonymous user, nothing new in our tables. */
async function expectNothingCreated(email: string, claimsSeeded = 0) {
  // index 4 is invite_claims: a test that seeds a live claim by hand starts with that many, and the refused attempt must not add or consume any
  expect(await counts(db, email)).toEqual(NOTHING_NEW.map((n, i) => (i === 4 ? claimsSeeded : n)));
  expect(await db.rows(`select count(*) from auth.users where is_anonymous or email = '${email}' or phone is not null`)).toEqual([['0']]);
}
async function liveClaimFor(email: string) {
  const token = await newInvite(db);
  await db.exec(`insert into public.invite_claims (email, invite_id, expires_at, display_name, google_sub) select '${email}', id, now() + interval '5 minutes', 'Sita', 'standin-sub-' || split_part('${email}', '@', 1) from public.invites where token_hash = sha256(convert_to('${token}', 'UTF8'))`);
}

describe('STORY-086 sign-up by invitation only', () => {
  it('STORY-086 AC1 a Google identity with no account and no claim is rejected; no auth user, account, profile or membership is created', async () => {
    const nonce = randomToken();
    await expectInviteOnly(await signIn(await idToken('stranger', nonce), nonce));
    expect(await counts(db, who('stranger'))).toEqual([...NOTHING_NEW]);
  });

  it('STORY-086 AC1 a Google sign-in with no claim is exactly 403 and leaves no trace', async () => {
    const nonce = randomToken();
    await expectInviteOnly(await signIn(await idToken('stranger', nonce), nonce));
    await expectNothingCreated(who('stranger'));
  });

  it.each([
    ['a used invite', { used: true }],
    ['an expired invite', { expiresAt: `now() + interval '1 second'` }],
  ])('STORY-086 AC4 a claim seeded directly whose invite is %s is refused at the live hook', async (_n, seed) => {
    const token = await newInvite(db, seed);
    await db.exec(`insert into public.invite_claims (email, invite_id, expires_at, display_name, google_sub) select '${who('sister')}', id, now() + interval '5 minutes', 'Sita', 'standin-sub-' || split_part('${who('sister')}', '@', 1) from public.invites where token_hash = sha256(convert_to('${token}', 'UTF8'))`);
    if ('expiresAt' in seed) await db.exec(`select pg_sleep(1.5)`);
    const nonce = randomToken();
    await expectInviteOnly(await signIn(await idToken('sister', nonce), nonce));
    expect((await counts(db, who('sister')))[0]).toBe(0);
  });

  it('STORY-086 H1 with a live claim, no other way in works: password sign-up, email OTP, phone sign-up and anonymous sign-up are all refused', async () => {
    await liveClaimFor(who('sister'));
    const attempts: Array<[string, Response]> = [
      ['password signup', await auth('/signup', { email: who('sister'), password: 'a-long-test-password-1' })],
      ['email otp with create_user', await auth('/otp', { email: who('sister'), create_user: true })],
      ['phone signup', await auth('/signup', { phone: '+910000000000', password: 'a-long-test-password-1' })],
      ['anonymous signup', await auth('/signup', {})],
    ];
    for (const [name, res] of attempts) expect(res.status, `${name}: ${await res.clone().text()}`).toBeGreaterThanOrEqual(400);
    await expectNothingCreated(who('sister'), 1);
  });

  it('STORY-086 H1 a Google ID token sent as provider "apple" is refused, and the OAuth redirect for github is not offered', async () => {
    await liveClaimFor(who('sister'));
    const nonce = randomToken();
    const apple = await auth('/token?grant_type=id_token', { provider: 'apple', id_token: await idToken('sister', nonce), nonce });
    expect(apple.status).toBeGreaterThanOrEqual(400);
    const gh = await fetch(`${SUPABASE_URL}/auth/v1/authorize?provider=github`, { redirect: 'manual', headers: { apikey: PUBLISHABLE_KEY } });
    expect(gh.status, 'a redirect to GitHub would mean the provider is on').toBeGreaterThanOrEqual(400);
    await expectNothingCreated(who('sister'), 1);
  });

  it('STORY-086 H1 a Google ID token with no email claim is refused and creates no user', async () => {
    await liveClaimFor(who('sister'));
    const nonce = randomToken();
    const res = await signIn(await idToken('sister', nonce, { omitEmail: true }), nonce);
    expect(res.status).toBeGreaterThanOrEqual(400);
    await expectNothingCreated(who('sister'), 1);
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

  it('STORY-086 E the same email with a different Google subject is rejected by the hook (403 invite_only) and creates no user', async () => {
    const token = await newInvite(db);
    const nonce = randomToken();
    expect((await prepare(token, await idToken('sister', nonce), nonce)).status).toBe(200);
    const nonce2 = randomToken();
    await expectInviteOnly(await signIn(await idToken('sister', nonce2, { sub: 'standin-sub-another-person' }), nonce2));
    expect((await counts(db, who('sister')))[0]).toBe(0);
    const ok = await signIn(await idToken('sister', nonce), nonce);
    expect(ok.status, 'the real subject still works (control)').toBe(200);
  });

  it('STORY-086 AC3 a claim with 20 seconds left allows sign-up; one that expired 1 second ago does not', async () => {
    for (const [offset, allowed] of [['+ interval \'20 seconds\'', true], ['- interval \'1 second\'', false]] as const) {
      await freshFamily(db);
      const token = await newInvite(db);
      await db.exec(`insert into public.invite_claims (email, invite_id, expires_at, display_name, google_sub) select '${who('sister')}', id, now() ${offset}, 'Sita', 'standin-sub-' || split_part('${who('sister')}', '@', 1) from public.invites where token_hash = sha256(convert_to('${token}', 'UTF8'))`);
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

  it('STORY-086 AC7 a hook that returns an error object WITHOUT http_code still creates no user (Auth answers 500)', async () => {
    await liveClaimFor(who('sister'));
    const def = ((await db.client.query(`select pg_get_functiondef('public.hook_before_user_created(jsonb)'::regprocedure) as def`)).rows[0] as { def: string }).def;
    try {
      await db.exec(`create or replace function public.hook_before_user_created(event jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$ begin return '{"error":{"message":"invite_only"}}'::jsonb; end $$`);
      const nonce = randomToken();
      const res = await signIn(await idToken('sister', nonce), nonce);
      expect(res.status).toBe(500);
      expect((await counts(db, who('sister')))[0]).toBe(0);
    } finally {
      await db.exec(def);
    }
  });

  it('STORY-086 AC7 if the hook errors, sign-up fails closed: no user is created, even with a live claim', async () => {
    const token = await newInvite(db);
    await db.exec(`insert into public.invite_claims (email, invite_id, expires_at, display_name, google_sub) select '${who('sister')}', id, now() + interval '5 minutes', 'Sita', 'standin-sub-' || split_part('${who('sister')}', '@', 1) from public.invites where token_hash = sha256(convert_to('${token}', 'UTF8'))`);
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
