// STORY-085 AC2 (server side, OD-019). Needs: `supabase start`, `supabase functions serve`, and the stand-in provider running
// (`node e2e/support/standin-oidc.ts`) with local Supabase Auth and the functions configured to trust its issuer
// (SLICE2_ACCEPTANCE.md section 5). This file is the SPIKE: if Supabase Auth cannot be made to accept the stand-in's tokens for
// provider google, the first test fails with the real reason and the team lead picks another option (section 9, question Q2).
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { counts, freshFamily, idToken, joinThroughFlow, newInvite, openDb, randomToken, requireEnv, sha256hex, signIn, SUPABASE_URL, PUBLISHABLE_KEY, IDENTITIES } from './helpers/flow.ts';

let db: Awaited<ReturnType<typeof openDb>>;
beforeAll(async () => { requireEnv(); db = await openDb(); });
afterAll(async () => { await db?.close(); });
beforeEach(async () => { await freshFamily(db); });

/** Give an email a live claim the way prepare-invite would, so the hook is not what we are testing. */
async function liveClaim(email: string): Promise<void> {
  const token = await newInvite(db);
  await db.exec(`insert into public.invite_claims (email, invite_id, expires_at, display_name, google_sub)
                 select '${email}', id, now() + interval '5 minutes', 'Test Person', 'standin-sub-' || split_part('${email}', '@', 1) from public.invites where token_hash = sha256(convert_to('${token}', 'UTF8'))`);
}

describe('STORY-085 Supabase Auth accepts the stand-in provider and rejects bad ID tokens (OD-019)', () => {
  it('STORY-085 AC2 a valid stand-in ID token for a person with a live claim signs in and returns a session', async () => {
    await liveClaim(IDENTITIES.sister!.email);
    const nonce = randomToken();
    const res = await signIn(await idToken('sister', nonce), nonce);
    expect(res.status, await res.clone().text()).toBe(200);
    const body = (await res.json()) as { access_token?: string; refresh_token?: string; user?: { email?: string } };
    expect(body.access_token).toBeTruthy();
    expect(body.refresh_token).toBeTruthy();
    expect(body.user?.email).toBe(IDENTITIES.sister!.email);
  });

  it.each([
    ['wrong audience', { aud: 'some-other-app' }],
    ['expired', { ttlSeconds: -60 }],
    ['wrong issuer', { iss: 'https://evil.example.test' }],
    ['tampered signature', { badSignature: true }],
  ])('STORY-085 AC2 an ID token with %s is refused and creates no user, even when a live claim exists', async (_name, extra) => {
    await liveClaim(IDENTITIES.sister!.email);
    const nonce = randomToken();
    const res = await signIn(await idToken('sister', nonce, extra), nonce);
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect((await counts(db, IDENTITIES.sister!.email))[0]).toBe(0);
  });

  it('STORY-085 AC2 a token whose nonce does not match the nonce sent to Supabase Auth is refused', async () => {
    await liveClaim(IDENTITIES.sister!.email);
    const res = await signIn(await idToken('sister', randomToken()), randomToken());
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect((await counts(db, IDENTITIES.sister!.email))[0]).toBe(0);
  });

  it('STORY-085 AC2 / F6 the hash copied from the token payload is refused as the nonce, a token with no nonce claim is refused, the raw nonce works', async () => {
    await liveClaim(IDENTITIES.sister!.email);
    const raw = randomToken();
    const id = await idToken('sister', raw);
    expect((await signIn(id, sha256hex(raw))).status).toBeGreaterThanOrEqual(400);
    expect((await signIn(await idToken('sister', raw, { omitNonce: true }), raw)).status).toBeGreaterThanOrEqual(400);
    expect((await counts(db, IDENTITIES.sister!.email))[0]).toBe(0);
    const ok = await signIn(id, raw);
    expect(ok.status, await ok.clone().text()).toBe(200);
  });

  it('STORY-085 / F6 a token that carries a nonce, sent to Auth with NO nonce, is refused and creates no user (spike: 400 "Passed nonce and nonce in id_token should either both exist or not")', async () => {
    await liveClaim(IDENTITIES.sister!.email);
    const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=id_token`, {
      method: 'POST', headers: { 'content-type': 'application/json', apikey: PUBLISHABLE_KEY },
      body: JSON.stringify({ provider: 'google', id_token: await idToken('sister', randomToken()) }),
    });
    expect(res.status, await res.clone().text()).toBe(400);
    expect((await counts(db, IDENTITIES.sister!.email))[0]).toBe(0);
  });

  it('STORY-085 M2 a member of one family reads nothing of a second family through the API', async () => {
    const joined = await joinThroughFlow(db, 'sister');
    await db.exec(`insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a9', 'other-owner@example.test');
      insert into public.accounts (id, display_name) values ('00000000-0000-0000-0000-0000000000a9', 'Other Owner');
      insert into public.groups (id, name, created_by) values ('00000000-0000-0000-0000-0000000000b2', 'Second family', '00000000-0000-0000-0000-0000000000a9');
      insert into public.profiles (group_id, account_id, full_name) values ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000a9', 'Other Owner'), ('00000000-0000-0000-0000-0000000000b2', null, 'Other Child');`);
    const get = (path: string) => fetch(`${SUPABASE_URL}/rest/v1/${path}`, { headers: { apikey: PUBLISHABLE_KEY, authorization: `Bearer ${joined.accessToken}` } });
    const profiles = (await (await get('profiles?select=full_name')).json()) as Array<{ full_name: string }>;
    expect(profiles.map((p) => p.full_name).sort()).toEqual([IDENTITIES.sister!.name, 'Olive Owner'].sort());
    expect(await (await get('groups?select=name')).json()).toEqual([{ name: 'Test family' }]);
    const insert = await fetch(`${SUPABASE_URL}/rest/v1/profiles`, { method: 'POST', headers: { apikey: PUBLISHABLE_KEY, authorization: `Bearer ${joined.accessToken}`, 'content-type': 'application/json' }, body: JSON.stringify({ group_id: '00000000-0000-0000-0000-0000000000b2', full_name: 'Planted' }) });
    expect(insert.status).toBeGreaterThanOrEqual(400);
    expect(await db.rows(`select count(*) from public.profiles where full_name = 'Planted'`)).toEqual([['0']]);
  });

  it('STORY-085 AC2 a signed-in member can read the family through the API with the session, an outsider with no membership sees nothing', async () => {
    const joined = await joinThroughFlow(db, 'sister');
    const rest = (key: string) => fetch(`${SUPABASE_URL}/rest/v1/profiles?select=id`, { headers: { apikey: PUBLISHABLE_KEY, authorization: `Bearer ${key}` } });
    const own = await rest(joined.accessToken);
    expect(own.status).toBe(200);
    expect((await own.json() as unknown[]).length).toBe(2); // the owner's profile and her own
    const anon = await fetch(`${SUPABASE_URL}/rest/v1/profiles?select=id`, { headers: { apikey: PUBLISHABLE_KEY } });
    expect([200, 401, 403]).toContain(anon.status);
    if (anon.status === 200) expect(await anon.json()).toEqual([]);
  });

  it('STORY-085 AC4 the refresh token returns a new session (silent refresh works against the real server)', async () => {
    const joined = await joinThroughFlow(db, 'sister');
    const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, { method: 'POST', headers: { 'content-type': 'application/json', apikey: PUBLISHABLE_KEY }, body: JSON.stringify({ refresh_token: joined.refreshToken }) });
    expect(res.status, await res.clone().text()).toBe(200);
    expect(((await res.json()) as { access_token?: string }).access_token).toBeTruthy();
  });
});
