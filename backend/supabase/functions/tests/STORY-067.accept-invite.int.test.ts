// STORY-067 AC1-AC9 through the real functions and Supabase Auth (stand-in provider, OD-019). AC6 uses real concurrency.
// Contract (SLICE2_ACCEPTANCE.md section 5):
//   prepare-invite  POST {token, google_id_token, nonce}  -> 200 {"ok":true}; errors {"error": code}:
//                   invite_unusable 400 (unknown), invite_used 409, invite_expired 410, id_token_invalid 401 (any problem with the ID token)
//   redeem-invite   POST {token, consent:{privacy_notice:{text_version}, family_visibility:{text_version}}, method:'button'}
//                   with Authorization: Bearer <session access token> -> 200 {"ok":true}; 401 {"error":"unauthorized"};
//                   400 consent_missing / invite_unusable; 409 invite_used / already_member; 410 claim_expired / invite_expired
// User-facing texts ("This invite has expired; ask for a new one", ...) are mapped from these codes in the app (STORY-067 UI flows).
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createHmac } from 'node:crypto';
import { IDENTITIES, NOTHING_NEW, PUBLISHABLE_KEY, SUPABASE_URL, TEXT_VERSIONS, counts, fn, freshFamily, idToken, joinThroughFlow, newInvite, openDb, prepare, preview, randomToken, redeem, requireEnv, sha256hex, signIn } from './helpers/flow.ts';

let db: Awaited<ReturnType<typeof openDb>>;
beforeAll(async () => { requireEnv(); db = await openDb(); });
afterAll(async () => { await db?.close(); });
beforeEach(async () => { await freshFamily(db); });

const email = (k: keyof typeof IDENTITIES) => IDENTITIES[k]!.email;
const claims = async () => db.rows(`select email, extract(epoch from (expires_at - now()))::int from public.invite_claims order by email`);
const err = async (r: Response) => ((await r.json()) as { error: string }).error;
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
const rawBody = (name: string, body: string) => fetch(`${SUPABASE_URL}/functions/v1/${name}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body });

async function signedIn(who: keyof typeof IDENTITIES, token: string) {
  const nonce = randomToken();
  const id = await idToken(who, nonce);
  expect((await prepare(token, id, nonce)).status).toBe(200);
  const s = await signIn(id, nonce);
  expect(s.status, await s.clone().text()).toBe(200);
  return (await s.json()) as { access_token: string; user: { id: string } };
}

describe('STORY-067 accept an invite: claim, sign-in, redeem', () => {
  it('STORY-067 AC1 the preview step and the order of the flow create no auth user, account, profile, membership or claim until prepare-invite', async () => {
    const token = await newInvite(db);
    expect((await preview(token)).status).toBe(200);
    expect(await counts(db, email('sister'))).toEqual([...NOTHING_NEW]);
  });

  it('STORY-067 AC2 prepare-invite with a valid ID token writes one claim for that email that lives about 10 minutes', async () => {
    const token = await newInvite(db);
    const nonce = randomToken();
    const res = await prepare(token, await idToken('sister', nonce), nonce);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    const got = await claims();
    expect(got).toHaveLength(1);
    expect(got[0]![0]).toBe(email('sister'));
    expect(Number(got[0]![1])).toBeGreaterThan(9 * 60 + 40);
    expect(Number(got[0]![1])).toBeLessThanOrEqual(10 * 60);
  });

  it.each([
    ['a wrong audience', { aud: 'some-other-app' }],
    ['an expired token', { ttlSeconds: -60 }],
    ['a wrong issuer', { iss: 'https://evil.example.test' }],
    ['an unverified email', { emailVerified: false }],
    ['a bad signature', { badSignature: true }],
  ])('STORY-067 AC2 / F6 prepare-invite with %s writes nothing and answers id_token_invalid', async (_n, extra) => {
    const token = await newInvite(db);
    const nonce = randomToken();
    const res = await prepare(token, await idToken('sister', nonce, extra), nonce);
    expect(res.status).toBe(401);
    expect(await err(res)).toBe('id_token_invalid');
    expect(await claims()).toEqual([]);
  });

  it('STORY-067 AC2 / F6 an ID token whose nonce is not the nonce the app sent writes nothing', async () => {
    const token = await newInvite(db);
    const res = await prepare(token, await idToken('sister', randomToken()), randomToken());
    expect(res.status).toBe(401);
    expect(await claims()).toEqual([]);
  });

  it('STORY-067 AC2 a garbage ID token writes nothing', async () => {
    const res = await prepare(await newInvite(db), 'not.a.jwt', randomToken());
    expect(res.status).toBe(401);
    expect(await claims()).toEqual([]);
  });

  it('STORY-067 AC3 after sign-in, redeem-invite creates the account, own profile, membership with the invite\'s role, two consent records, and marks the invite used', async () => {
    const token = await newInvite(db, { role: 'caregiver' });
    const session = await signedIn('sister', token);
    const res = await redeem(session.access_token, token);
    expect(res.status, await res.clone().text()).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    const [m] = await db.rows(`select m.role, m.account_id = '${session.user.id}', p.full_name, p.account_id = '${session.user.id}', a.display_name from public.memberships m join public.profiles p on p.id = m.own_profile_id join public.accounts a on a.id = m.account_id where m.account_id = '${session.user.id}'`);
    expect(m).toEqual(['caregiver', 'true', IDENTITIES.sister!.name, 'true', IDENTITIES.sister!.name]);
    const kinds = await db.rows(`select kind, capacity, text_version, method from public.consent_records where account_id = '${session.user.id}' order by kind`);
    expect(kinds).toEqual([
      ['family_visibility', 'self', TEXT_VERSIONS.family_visibility, 'button'],
      ['privacy_notice', 'self', TEXT_VERSIONS.privacy_notice, 'button'],
    ]);
    expect(await db.rows(`select used_by = '${session.user.id}' from public.invites where used_at is not null`)).toEqual([['true']]);
    expect(await claims()).toEqual([]); // consumed
  });

  it('STORY-067 AC3 the role comes from the invite, not from the request: extra fields in the body are ignored', async () => {
    const token = await newInvite(db, { role: 'viewer' });
    const session = await signedIn('sister', token);
    const res = await fetch(`${process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321'}/functions/v1/redeem-invite`, {
      method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify({ token, role: 'owner', group_id: '00000000-0000-0000-0000-0000000000ff', consent: { privacy_notice: { text_version: TEXT_VERSIONS.privacy_notice }, family_visibility: { text_version: TEXT_VERSIONS.family_visibility } }, method: 'button' }),
    });
    expect(res.status, await res.clone().text()).toBe(200);
    expect(await db.rows(`select role from public.memberships where account_id = '${session.user.id}'`)).toEqual([['viewer']]);
  });

  it('STORY-067 AC4 an invite that expired 1 second ago: prepare-invite answers invite_expired and writes no claim', async () => {
    const token = await newInvite(db, { expiresAt: `now() - interval '1 second'` });
    const nonce = randomToken();
    const res = await prepare(token, await idToken('sister', nonce), nonce);
    expect(res.status).toBe(410);
    expect(await err(res)).toBe('invite_expired');
    expect(await claims()).toEqual([]);
  });

  it('STORY-067 AC4 an invite with 30 seconds left still works (the expiry check is on time, not on a day count)', async () => {
    const token = await newInvite(db, { expiresAt: `now() + interval '30 seconds'` });
    const nonce = randomToken();
    expect((await prepare(token, await idToken('sister', nonce), nonce)).status).toBe(200);
  });

  it('STORY-067 AC5 a used invite: prepare-invite and redeem-invite both answer invite_used', async () => {
    const token = await newInvite(db);
    const session = await signedIn('sister', token);
    expect((await redeem(session.access_token, token)).status).toBe(200);
    const nonce = randomToken();
    const p = await prepare(token, await idToken('brother', nonce), nonce);
    expect(p.status).toBe(409);
    expect(await err(p)).toBe('invite_used');
    const r = await redeem(session.access_token, token);
    expect(r.status).toBe(409);
    expect(['invite_used', 'already_member']).toContain(await err(r));
  });

  it('STORY-067 AC6 two simultaneous redeems for one invite: exactly one succeeds, one family member is added', async () => {
    const token = await newInvite(db);
    const a = await signedIn('sister', token);
    const b = await signedIn('brother', token);
    const [ra, rb] = await Promise.all([redeem(a.access_token, token), redeem(b.access_token, token)]);
    expect([ra.status, rb.status].sort()).toEqual([200, 409]);
    expect(await db.rows(`select count(*) from public.memberships where account_id <> '00000000-0000-0000-0000-0000000000a1'`)).toEqual([['1']]);
    expect(await db.rows(`select count(*) from public.invites where used_at is not null`)).toEqual([['1']]);
  });

  it('STORY-067 AC7 a token that matches no hash answers invite_unusable at prepare-invite and redeem-invite (no hint it ever existed)', async () => {
    const token = await newInvite(db);
    const session = await signedIn('sister', token);
    const p = await prepare(randomToken(), await idToken('brother', 'n'), 'n');
    expect(p.status).toBe(400);
    expect(await err(p)).toBe('invite_unusable');
    const r = await redeem(session.access_token, randomToken());
    expect(r.status).toBe(400);
    expect(await err(r)).toBe('invite_unusable');
  });

  it('STORY-067 AC8 a claim older than 10 minutes is refused by redeem-invite and creates nothing; the invite stays unused', async () => {
    const token = await newInvite(db);
    const session = await signedIn('sister', token);
    await db.exec(`update public.invite_claims set expires_at = now() - interval '1 second'`);
    const r = await redeem(session.access_token, token);
    expect(r.status).toBe(410);
    expect(await err(r)).toBe('claim_expired');
    expect(await db.rows(`select count(*) from public.accounts where id = '${session.user.id}'`)).toEqual([['0']]);
    expect(await db.rows(`select count(*) from public.invites where used_at is not null`)).toEqual([['0']]);
  });

  it('STORY-067 AC9 a member who tries to redeem a second invite gets already_member and the invite stays unused', async () => {
    const joined = await joinThroughFlow(db, 'sister');
    const second = await newInvite(db);
    const r = await redeem(joined.accessToken, second);
    expect(r.status).toBe(409);
    expect(await err(r)).toBe('already_member');
    expect(await db.rows(`select count(*) from public.invites where used_at is not null`)).toEqual([['1']]);
    expect(await db.rows(`select count(*) from public.memberships where account_id = '${joined.userId}'`)).toEqual([['1']]);
  });

  it('STORY-067 redeem-invite needs a signed-in user: no Authorization, a garbage token, or the publishable key alone answer 401', async () => {
    const token = await newInvite(db);
    for (const bearer of [null, 'garbage', process.env.SUPABASE_PUBLISHABLE_KEY ?? 'x']) {
      const r = await redeem(bearer, token);
      expect(r.status, String(bearer)).toBe(401);
      expect(await r.json()).toEqual({ error: 'unauthorized' });
    }
    expect(await db.rows(`select count(*) from public.invites where used_at is not null`)).toEqual([['0']]);
  });

  it('STORY-067 AC3 a signed-in user without a live claim (a sign-in the hook should not have allowed) still cannot redeem', async () => {
    // Defence in depth (ADR-003): even if an auth user exists, redeem needs the claim made for this invite.
    const token = await newInvite(db);
    const session = await signedIn('sister', token);
    await db.exec(`delete from public.invite_claims`);
    const r = await redeem(session.access_token, token);
    expect(r.status).toBe(410);
    expect(await db.rows(`select count(*) from public.memberships where account_id = '${session.user.id}'`)).toEqual([['0']]);
  });

  it('STORY-086 E prepare-invite writes the verified token subject into the claim (google_sub)', async () => {
    const token = await newInvite(db);
    const raw = randomToken();
    expect((await prepare(token, await idToken('sister', raw), raw)).status).toBe(200);
    expect(await db.rows(`select google_sub from public.invite_claims`)).toEqual([[IDENTITIES.sister!.sub]]);
  });

  it('STORY-086 E / SR-04 redeem-invite compares the claim with auth.identities, never with user_metadata: a user who edits user_metadata still cannot redeem a claim for another subject (403 claim_mismatch)', async () => {
    const token = await newInvite(db);
    const session = await signedIn('sister', token);
    await db.exec(`update public.invite_claims set google_sub = 'standin-sub-someone-else'`);
    const edit = await fetch(`${SUPABASE_URL}/auth/v1/user`, { method: 'PUT', headers: { 'content-type': 'application/json', apikey: PUBLISHABLE_KEY, authorization: `Bearer ${session.access_token}` }, body: JSON.stringify({ data: { provider_id: 'standin-sub-someone-else', sub: 'standin-sub-someone-else' } }) });
    expect(edit.status, 'users can edit their own user_metadata; the test needs that edit to succeed').toBe(200);
    const r = await redeem(session.access_token, token);
    expect(r.status).toBe(403);
    expect(await err(r)).toBe('claim_mismatch');
    expect(await db.rows(`select count(*) from public.memberships where account_id = '${session.user.id}'`)).toEqual([['0']]);
    expect(await db.rows(`select count(*) from public.invites where used_at is not null`)).toEqual([['0']]);
  });

  it('STORY-067 AC2 / F6 (nonce) the hash copied from the token payload is refused: the app must send the RAW nonce, the token carries its hash', async () => {
    const token = await newInvite(db);
    const raw = randomToken();
    const id = await idToken('sister', raw);
    const payloadNonce = (JSON.parse(Buffer.from(id.split('.')[1]!, 'base64url').toString()) as { nonce: string }).nonce;
    expect(payloadNonce).toBe(sha256hex(raw));
    const res = await prepare(token, id, payloadNonce);
    expect(res.status).toBe(401);
    expect(await err(res)).toBe('id_token_invalid');
    expect(await claims()).toEqual([]);
    expect((await prepare(token, id, raw)).status, 'the raw nonce works').toBe(200);
  });

  it('STORY-067 AC2 / F6 (nonce) a token with no nonce claim is refused at prepare-invite', async () => {
    const token = await newInvite(db);
    const raw = randomToken();
    const res = await prepare(token, await idToken('sister', raw, { omitNonce: true }), raw);
    expect(res.status).toBe(401);
    expect(await err(res)).toBe('id_token_invalid');
    expect(await claims()).toEqual([]);
  });

  it('STORY-067 AC2 / F6 (nonce) neither the request nor the token has a nonce: refused at prepare-invite (Auth would accept such a sign-in, token_oidc.go:296-300, so this is the only enforcement)', async () => {
    const token = await newInvite(db);
    const idNoNonce = await idToken('sister', 'unused', { omitNonce: true });
    const withoutNonceField = await fn('prepare-invite', { token, google_id_token: idNoNonce });
    expect(withoutNonceField.status).toBe(401);
    expect(await err(withoutNonceField)).toBe('id_token_invalid');
    const emptyNonce = await prepare(token, idNoNonce, '');
    expect(emptyNonce.status).toBe(401);
    expect(await claims()).toEqual([]);
  });

  it('STORY-067 M1 the ID token is checked before the invite state: an expired invite with a bad-signature token answers 401 id_token_invalid, a used invite with not.a.jwt answers 401', async () => {
    const expired = await newInvite(db, { expiresAt: `now() - interval '1 second'` });
    const used = await newInvite(db, { used: true });
    const raw = randomToken();
    const a = await prepare(expired, await idToken('sister', raw, { badSignature: true }), raw);
    expect(a.status).toBe(401);
    expect(await err(a)).toBe('id_token_invalid');
    const b = await prepare(used, 'not.a.jwt', raw);
    expect(b.status).toBe(401);
    expect(await claims()).toEqual([]);
  });

  it('STORY-067 M1 a malformed body answers 400 invite_unusable and writes nothing', async () => {
    for (const body of ['{not json', '{}', JSON.stringify({ token: 5, google_id_token: 6, nonce: 7 }), JSON.stringify({ token: 'x'.repeat(43) })]) {
      const r = await rawBody('prepare-invite', body);
      expect(r.status, body).toBe(400);
      expect(await err(r)).toBe('invite_unusable');
    }
    expect(await claims()).toEqual([]);
  });

  it('STORY-067 M12 prepare-invite is rate limited like the preview: a 429 appears within 60 calls and carries no claim', async () => {
    const token = await newInvite(db);
    const raw = randomToken();
    const id = await idToken('sister', raw);
    let limited: Response | undefined;
    for (let i = 0; i < 60 && !limited; i++) {
      const r = await prepare(token, id, raw);
      if (r.status === 429) limited = r; else expect(r.status).toBe(200);
    }
    expect(limited, 'no 429 within 60 calls').toBeDefined();
    expect(await limited!.json()).toEqual({ error: 'rate_limited' });
  });

  it('STORY-067 H2 forged or damaged session tokens are refused by redeem-invite with 401 unauthorized: no membership, no used_at', async () => {
    const token = await newInvite(db);
    const session = await signedIn('sister', token);
    const [h, p, sig] = session.access_token.split('.') as [string, string, string];
    const payload = JSON.parse(Buffer.from(p, 'base64url').toString()) as Record<string, unknown>;
    const flipped = `${h}.${p.slice(0, 10)}${p[10] === 'A' ? 'B' : 'A'}${p.slice(11)}.${sig}`;
    const forged: Array<[string, string]> = [
      ['alg none with the real sub', `${b64({ alg: 'none', typ: 'JWT' })}.${b64(payload)}.`],
      ['HS256 signed with a random secret', (() => { const hh = b64({ alg: 'HS256', typ: 'JWT' }); const pp = b64(payload); return `${hh}.${pp}.${createHmac('sha256', randomToken()).update(`${hh}.${pp}`).digest('base64url')}`; })()],
      ['one payload character changed', flipped],
    ];
    for (const [name, jwt] of forged) {
      const r = await redeem(jwt, token);
      expect(r.status, name).toBe(401);
      expect(await r.json(), name).toEqual({ error: 'unauthorized' });
    }
    expect(await db.rows(`select count(*) from public.memberships where account_id = '${session.user.id}'`)).toEqual([['0']]);
    expect(await db.rows(`select count(*) from public.invites where used_at is not null`)).toEqual([['0']]);
  });

  it('STORY-067 H2 (UNVERIFIED: whether Auth invalidates a short-lived access token at logout) after sign-out the old access token cannot redeem', async () => {
    const token = await newInvite(db);
    const session = await signedIn('sister', token);
    await fetch(`${SUPABASE_URL}/auth/v1/logout`, { method: 'POST', headers: { apikey: PUBLISHABLE_KEY, authorization: `Bearer ${session.access_token}` } });
    const r = await redeem(session.access_token, token);
    expect(r.status).toBe(401);
  });

  it('STORY-067 M4 the account and email come from the verified session: body fields email and account_id are ignored', async () => {
    const token = await newInvite(db);
    const session = await signedIn('sister', token);
    const res = await fn('redeem-invite', {
      token, email: IDENTITIES.brother!.email, account_id: '00000000-0000-0000-0000-0000000000a1', role: 'owner',
      consent: { privacy_notice: { text_version: TEXT_VERSIONS.privacy_notice }, family_visibility: { text_version: TEXT_VERSIONS.family_visibility } }, method: 'button',
    }, { authorization: `Bearer ${session.access_token}` });
    expect(res.status, await res.clone().text()).toBe(200);
    expect(await db.rows(`select account_id = '${session.user.id}' from public.memberships where account_id <> '00000000-0000-0000-0000-0000000000a1'`)).toEqual([['true']]);
    expect(await db.rows(`select count(*) from public.memberships where account_id = '00000000-0000-0000-0000-0000000000a1'`)).toEqual([['1']]);
  });

  it('STORY-067 M11 after logout the old refresh token is refused (400): the session cannot be revived', async () => {
    const joined = await joinThroughFlow(db, 'sister');
    const out = await fetch(`${SUPABASE_URL}/auth/v1/logout`, { method: 'POST', headers: { apikey: PUBLISHABLE_KEY, authorization: `Bearer ${joined.accessToken}` } });
    expect(out.status).toBeLessThan(300);
    const again = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, { method: 'POST', headers: { 'content-type': 'application/json', apikey: PUBLISHABLE_KEY }, body: JSON.stringify({ refresh_token: joined.refreshToken }) });
    expect(again.status).toBe(400);
  });

  it('STORY-067 M8 no raw invite token, ID token, ID-token payload, raw nonce or nonce hash is stored in any table the flow writes', async () => {
    const token = await newInvite(db);
    const raw = randomToken();
    const id = await idToken('sister', raw);
    expect((await prepare(token, id, raw)).status).toBe(200);
    const s = (await (await signIn(id, raw)).json()) as { access_token: string };
    expect((await redeem(s.access_token, token)).status).toBe(200);
    await preview(token);
    const [[dump]] = await db.rows(`select coalesce((select string_agg(t::text, ' ') from public.invites t), '') || coalesce((select string_agg(t::text, ' ') from public.invite_claims t), '')
      || coalesce((select string_agg(t::text, ' ') from public.accounts t), '') || coalesce((select string_agg(t::text, ' ') from public.consent_records t), '')
      || coalesce((select string_agg(t::text, ' ') from public.profiles t), '') || coalesce((select string_agg(t::text, ' ') from public.rate_limit_hits t), '')`) as [[string]];
    for (const [name, secret] of Object.entries({ 'invite token': token, 'ID token': id, 'ID token payload': id.split('.')[1]!, 'raw nonce': raw, 'nonce hash': sha256hex(raw), 'access token': s.access_token })) {
      expect(dump.includes(secret), `${name} found at rest`).toBe(false);
    }
  });
});
