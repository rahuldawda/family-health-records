// STORY-085 AC2 (server side, OD-019). Needs: `supabase start`, `supabase functions serve`, and the stand-in provider running
// (`node e2e/support/standin-oidc.ts`) with local Supabase Auth and the functions configured to trust its issuer
// (SLICE2_ACCEPTANCE.md section 5). This file is the SPIKE: if Supabase Auth cannot be made to accept the stand-in's tokens for
// provider google, the first test fails with the real reason and the team lead picks another option (section 9, question Q2).
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { counts, freshFamily, idToken, joinThroughFlow, newInvite, openDb, randomToken, requireEnv, signIn, SUPABASE_URL, PUBLISHABLE_KEY, IDENTITIES } from './helpers/flow.ts';

let db: Awaited<ReturnType<typeof openDb>>;
beforeAll(async () => { requireEnv(); db = await openDb(); });
afterAll(async () => { await db?.close(); });
beforeEach(async () => { await freshFamily(db); });

/** Give an email a live claim the way prepare-invite would, so the hook is not what we are testing. */
async function liveClaim(email: string): Promise<void> {
  const token = await newInvite(db);
  await db.exec(`insert into public.invite_claims (email, invite_id, expires_at, display_name)
                 select '${email}', id, now() + interval '5 minutes', 'Test Person' from public.invites where token_hash = sha256(convert_to('${token}', 'UTF8'))`);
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
