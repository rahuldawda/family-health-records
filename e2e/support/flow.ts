// The real HTTP flow (preview -> prepare-invite -> Supabase Auth sign-in -> redeem-invite) with fetch only, so both the
// integration tests (backend, with a pg-based Db) and the Playwright specs (with a psql-based Db) share it. Nothing here fakes
// our own code: only the Google step is replaced by the stand-in provider (OD-019).
//
// UNVERIFIED (official docs not reachable on 19 Dec 2026, see docs/testing/SLICE2_ACCEPTANCE.md section 9):
//  - POST {SUPABASE_URL}/auth/v1/token?grant_type=id_token with {provider:'google', id_token, nonce} is what supabase-js
//    signInWithIdToken sends, and the shape of the hook's rejection body;
//  - that local Supabase Auth can be configured to trust the stand-in's issuer for provider google (the spike in
//    backend/supabase/functions/tests/STORY-085.standin-signin.int.test.ts settles it first).
import { IDENTITIES, mintViaHttp, type MintOptions } from './standin-oidc.ts';
import { TEXT_VERSIONS, countsSql, randomToken, resetSql, seedFamilySql, seedInviteSql, type Db, type InviteSeed } from './seed.ts';

export const SUPABASE_URL = process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321';
export const DB_URL = process.env.SUPABASE_DB_URL ?? 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
export const STANDIN_URL = process.env.STANDIN_URL ?? 'http://127.0.0.1:54990';
export const PUBLISHABLE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY ?? '';

export async function freshFamily(db: Db): Promise<void> {
  await db.exec(resetSql());
  await db.exec(seedFamilySql());
}
export async function newInvite(db: Db, o: Partial<InviteSeed> = {}): Promise<string> {
  const token = randomToken();
  await db.exec(seedInviteSql({ token, ...o }));
  return token;
}
export const counts = async (db: Db, email: string) => (await db.rows(countsSql(email)))[0]!.map(Number);
export const NOTHING_NEW = [0, 0, 0, 0, 0, 0, 0] as const;

export const mint = (o: MintOptions) => mintViaHttp(STANDIN_URL, o);
export const idToken = (who: keyof typeof IDENTITIES, nonce: string, extra: Partial<MintOptions> = {}) =>
  mint({ email: IDENTITIES[who]!.email, name: IDENTITIES[who]!.name, sub: IDENTITIES[who]!.sub, nonce, ...extra });

const json = { 'content-type': 'application/json' };
export const fn = (name: string, body: unknown, headers: Record<string, string> = {}) =>
  fetch(`${SUPABASE_URL}/functions/v1/${name}`, { method: 'POST', headers: { ...json, ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });
export const preview = (token: string) => fn('invite-preview', { token });
export const prepare = (token: string, google_id_token: string, nonce: string) => fn('prepare-invite', { token, google_id_token, nonce });
export const redeem = (
  accessToken: string | null,
  token: string,
  consent: unknown = { privacy_notice: { text_version: TEXT_VERSIONS.privacy_notice }, family_visibility: { text_version: TEXT_VERSIONS.family_visibility } },
) => fn('redeem-invite', { token, consent, method: 'button' }, accessToken ? { authorization: `Bearer ${accessToken}` } : {});

/** What the app does after Google returns an ID token: Supabase Auth signInWithIdToken. */
export const signIn = (idTokenValue: string, nonce: string) =>
  fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=id_token`, {
    method: 'POST',
    headers: { ...json, apikey: PUBLISHABLE_KEY },
    body: JSON.stringify({ provider: 'google', id_token: idTokenValue, nonce }),
  });

export interface Joined { accessToken: string; refreshToken: string; userId: string; token: string }
export async function joinThroughFlow(db: Db, who: keyof typeof IDENTITIES, role: InviteSeed['role'] = 'member'): Promise<Joined> {
  const token = await newInvite(db, { role });
  const nonce = randomToken();
  const id = await idToken(who, nonce);
  const p = await prepare(token, id, nonce);
  if (p.status !== 200) throw new Error(`prepare-invite answered ${p.status}`);
  const s = await signIn(id, nonce);
  if (s.status !== 200) throw new Error(`sign-in answered ${s.status}`);
  const session = (await s.json()) as { access_token: string; refresh_token: string; user: { id: string } };
  const r = await redeem(session.access_token, token);
  if (r.status !== 200) throw new Error(`redeem-invite answered ${r.status}`);
  return { accessToken: session.access_token, refreshToken: session.refresh_token, userId: session.user.id, token };
}

export function requireEnv(): void {
  if (!PUBLISHABLE_KEY) throw new Error('SUPABASE_PUBLISHABLE_KEY must be set for the slice 2 integration and e2e tests');
}
