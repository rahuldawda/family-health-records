// STORY-086 AC9 through the real Supabase Auth: nobody gets into a member's login with another Google account. The Before User Created hook is not asked in these cases, because no user is made.
// Each refusal has a control: with the trigger's function emptied for a moment the same request gets in, so the refusal is the trigger's and the way in is real.
// The SQL of the operator's page (docs/ops/NEW_GOOGLE_ACCOUNT.md) is READ FROM THE PAGE and run.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { IDENTITIES, PUBLISHABLE_KEY, SUPABASE_URL, freshFamily, idToken, joinThroughFlow, openDb, randomToken, requireEnv, signIn } from './helpers/flow.ts';

const page = readFileSync(fileURLToPath(new URL('../../../../docs/ops/NEW_GOOGLE_ACCOUNT.md', import.meta.url)), 'utf8').replaceAll('\r\n', '\n');
/** The n-th ```sql block of the operator's page, with its placeholders filled in as the page says. */
function block(n: number, fill: Record<string, string> = {}): string {
  let sql = [...page.matchAll(/^```sql\n([\s\S]*?)^```/gm)][n]![1]!;
  for (const [name, value] of Object.entries(fill)) sql = sql.replaceAll(`<${name}>`, value);
  const left = /<[A-Z][^>\n]*>/.exec(sql);
  if (left) throw new Error(`placeholder left in: ${left[0]}`);
  return sql;
}
const FIND = 0, SWITCH = 1, TWO_ACCOUNTS = 2, RULE_IS_ON = 3;

let db: Awaited<ReturnType<typeof openDb>>;
let real: string;
beforeAll(async () => {
  requireEnv();
  db = await openDb();
  real = ((await db.client.query(`select pg_get_functiondef('app.one_identity_per_user()'::regprocedure) as def`)).rows[0] as { def: string }).def;
});
afterAll(async () => { await db?.close(); });
beforeEach(async () => { await freshFamily(db); });
afterEach(async () => { await db.exec(real); });

const withoutTheRule = () => db.exec(`create or replace function app.one_identity_per_user() returns trigger language plpgsql security definer set search_path = '' as $$ begin return new; end $$`);
const subjects = async (userId: string) => (await db.rows(`select provider_id from auth.identities where user_id = '${userId}' order by provider_id`)).map((r) => r[0]);
const SISTER = IDENTITIES.sister!;
const OTHER = 'standin-sub-same-address';
/** /token as the app calls it, plus link_identity and the access token of someone who is signed in. */
const link = (accessToken: string, idTokenValue: string, nonce: string) => fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=id_token`, {
  method: 'POST', headers: { 'content-type': 'application/json', apikey: PUBLISHABLE_KEY, authorization: `Bearer ${accessToken}` },
  body: JSON.stringify({ provider: 'google', id_token: idTokenValue, nonce, link_identity: true }),
});
const sessionStatus = async (accessToken: string) => (await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: PUBLISHABLE_KEY, authorization: `Bearer ${accessToken}` } })).status;
async function expectNoSession(res: Response) {
  const text = await res.text();
  expect(res.status, 'refused').toBeGreaterThanOrEqual(400);
  expect(text.includes('access_token'), 'no session in the answer').toBe(false);
}
const userOf = async (res: Response) => ((await res.json()) as { user: { id: string } }).user.id;
async function expectSisterGetsIn(userId: string) {
  const nonce = randomToken();
  const res = await signIn(await idToken('sister', nonce), nonce);
  expect(res.status).toBe(200);
  expect(await userOf(res)).toBe(userId);
}

describe('STORY-086 AC9 a login has exactly one Google account', () => {
  it('STORY-086 AC9 another Google account with the email address of a member does not get in; the member still does', async () => {
    const { userId } = await joinThroughFlow(db, 'sister');
    const nonce = randomToken();
    await expectNoSession(await signIn(await idToken('sister', nonce, { sub: OTHER }), nonce));
    expect(await subjects(userId)).toEqual([SISTER.sub]);
    await expectSisterGetsIn(userId);

    await withoutTheRule();
    const nonce2 = randomToken();
    const res = await signIn(await idToken('sister', nonce2, { sub: OTHER }), nonce2);
    expect(res.status, 'control: without the rule Auth signs the other account in as the member').toBe(200);
    expect(await userOf(res)).toBe(userId);
  });

  it('STORY-086 AC9 nor does one whose address Google has not verified, with the rule and without it', async () => {
    const { userId } = await joinThroughFlow(db, 'sister');
    for (const rule of ['with the rule', 'without it']) {
      if (rule === 'without it') await withoutTheRule();
      const nonce = randomToken();
      await expectNoSession(await signIn(await idToken('sister', nonce, { sub: OTHER, emailVerified: false }), nonce));
      expect(await subjects(userId), rule).toEqual([SISTER.sub]);
    }
    await expectSisterGetsIn(userId);
  });

  it('STORY-086 AC9 a session of the member cannot be used to add another Google account to the login', async () => {
    const { userId, accessToken } = await joinThroughFlow(db, 'sister');
    const nonce = randomToken();
    await expectNoSession(await link(accessToken, await idToken('stranger', nonce), nonce));
    expect(await subjects(userId)).toEqual([SISTER.sub]);
    const nonce2 = randomToken();
    expect((await signIn(await idToken('stranger', nonce2), nonce2)).status, 'and the stranger alone is not invited').toBe(403);

    await withoutTheRule();
    const nonce3 = randomToken();
    expect((await link(accessToken, await idToken('stranger', nonce3), nonce3)).status, 'control: without the rule the account is added').toBe(200);
    expect(await subjects(userId)).toEqual([SISTER.sub, IDENTITIES.stranger!.sub].sort());
  });

  it('STORY-086 AC9 two sign-ins at the same moment do not get two Google accounts in', async () => {
    const { userId } = await joinThroughFlow(db, 'sister');
    await db.exec(`delete from auth.identities where user_id = '${userId}'`);
    const add = (sub: string) => `insert into auth.identities (provider_id, user_id, identity_data, provider) values ('${sub}', '${userId}', '{}'::jsonb, 'google')`;
    const second = await openDb();
    try {
      await db.exec('begin');
      await db.exec(add('standin-sub-first'));
      const waiting = second.exec(add('standin-sub-second')).then(() => 'in', (e: Error) => e.message);
      await new Promise((done) => setTimeout(done, 500)); // without the lock the second one is in by now
      await db.exec('commit');
      expect(await waiting).toBe('a login has one Google account');
    } finally {
      await second.close();
    }
    expect(await subjects(userId)).toEqual(['standin-sub-first']);
  });

  it('STORY-086 AC6 the same Google account with a new email address still gets in, as the same person', async () => {
    const { userId } = await joinThroughFlow(db, 'sister');
    const nonce = randomToken();
    const res = await signIn(await idToken('sister', nonce, { email: 'sister.new@example.test' }), nonce);
    expect(res.status).toBe(200);
    expect(await userOf(res)).toBe(userId);
  });

  it('STORY-086 AC9 Auth does not take an address as confirmed by itself', async () => {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: PUBLISHABLE_KEY } });
    expect(((await res.json()) as { mailer_autoconfirm?: boolean }).mailer_autoconfirm).toBe(false);
  });
});

describe('STORY-086 AC9 the operator page for someone who moved to a new Google account', () => {
  it.each([
    ['the same address', SISTER.email],
    ['another address', 'sister.moved@example.test'],
  ])('STORY-086 AC9 a new Google account with %s gets in as the same person; the old account and the old session do not', async (_name, email) => {
    const { userId, accessToken } = await joinThroughFlow(db, 'sister');
    const profile = (await db.rows(`select id from public.profiles where account_id = '${userId}'`))[0]![0]!;
    expect(await db.rows(block(FIND, { 'PROFILE ID': profile }))).toEqual([[userId, '1']]);
    expect(await sessionStatus(accessToken), 'control: the session works before').toBe(200);

    await db.exec(block(SWITCH, { 'ACCOUNT ID': userId, 'ADDRESS OF THE NEW GOOGLE ACCOUNT': ` ${email.toUpperCase()} ` }));
    expect(await subjects(userId)).toEqual([]);
    expect(await sessionStatus(accessToken), 'the old session is gone').toBeGreaterThanOrEqual(400);

    const nonce = randomToken();
    const res = await signIn(await idToken('sister', nonce, { sub: OTHER, email }), nonce);
    expect(res.status).toBe(200);
    expect(await userOf(res)).toBe(userId);
    expect(await db.rows(block(FIND, { 'PROFILE ID': profile }))).toEqual([[userId, '1']]);

    const nonce2 = randomToken();
    await expectNoSession(await signIn(await idToken('sister', nonce2), nonce2));
    expect(await subjects(userId)).toEqual([OTHER]);
  });

  it('STORY-086 AC9 it changes nothing for an unknown login, an address that is none, or the address of someone else', async () => {
    const { userId } = await joinThroughFlow(db, 'sister');
    const brother = await joinThroughFlow(db, 'brother');
    const run = async (account: string, address: string) => {
      try {
        await db.exec(block(SWITCH, { 'ACCOUNT ID': account, 'ADDRESS OF THE NEW GOOGLE ACCOUNT': address }));
        return 'done';
      } catch (e) {
        await db.exec('rollback');
        return (e as Error).message;
      }
    };
    expect(await run('00000000-0000-0000-0000-0000000086ff', 'new@example.test')).toBe('nothing changed: check the account id');
    expect(await run(userId, 'sister at example.test')).toBe('nothing changed: check the address');
    expect(await run(userId, IDENTITIES.brother!.email)).toBe('nothing changed: another login has that address');
    expect([await subjects(userId), await subjects(brother.userId)]).toEqual([[SISTER.sub], [IDENTITIES.brother!.sub]]);
    await expectSisterGetsIn(userId);
  });

  it('STORY-086 AC9 its two checks tell a login with two accounts, and that the rule is on', async () => {
    const { userId, accessToken } = await joinThroughFlow(db, 'sister');
    expect(await db.rows(block(TWO_ACCOUNTS))).toEqual([]);
    expect(await db.rows(block(RULE_IS_ON))).toEqual([['O']]);
    await withoutTheRule();
    const nonce = randomToken();
    expect((await link(accessToken, await idToken('stranger', nonce), nonce)).status).toBe(200);
    expect(await db.rows(block(TWO_ACCOUNTS))).toEqual([[userId, '2']]);
  });
});
