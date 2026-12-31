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
const FIND = 0, SWITCH = 1, CLOSE = 2, TWO_ACCOUNTS = 3, RULE_IS_ON = 4, RULE_WORKS = 5;
const REFUSED = 'a login has one Google account';

let db: Awaited<ReturnType<typeof openDb>>;
let real: string;
beforeAll(async () => {
  requireEnv();
  db = await openDb();
  real = ((await db.client.query(`select pg_get_functiondef('app.one_identity_per_user()'::regprocedure) as def`)).rows[0] as { def: string }).def;
  // a run that was killed may have left the emptied function behind; it must not be put back as the real one
  if (!real.includes(REFUSED)) throw new Error('app.one_identity_per_user() is not the one of the migration: start with a fresh stack');
});
afterAll(async () => { await db?.close(); });
beforeEach(async () => { await freshFamily(db); });
afterEach(async () => {
  await db.exec('rollback');
  await db.exec(real);
  await db.exec(`update auth.users set email = id || '@example.test' where email like '%@closed.invalid'`); // the shared clean-up refuses to run when it sees any other address
});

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
      let answered = false;
      void waiting.then(() => { answered = true; });
      const blocked = async () => Number((await db.rows(`select count(*) from pg_locks where locktype = 'advisory' and not granted`))[0]![0]) > 0;
      while (!answered && !(await blocked())) await new Promise((done) => setTimeout(done, 20)); // without the lock the second one is in at once
      expect(answered, 'the second one waits for the first').toBe(false);
      await db.exec('commit');
      expect(await waiting).toBe(REFUSED);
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

  it('STORY-086 AC9 Auth does not take an address as confirmed by itself, and has no passkeys (the two names the deploy check reads)', async () => {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: PUBLISHABLE_KEY } });
    expect(await res.json()).toMatchObject({ mailer_autoconfirm: false, passkeys_enabled: false });
  });
});

describe('STORY-086 AC9 the operator page for someone who moved to a new Google account', () => {
  /** Runs a block as the SQL Editor does; the answer is 'done' or the error's words. */
  const run = async (sql: string) => {
    try {
      await db.exec(sql);
      return 'done';
    } catch (e) {
      await db.exec('rollback');
      return (e as Error).message;
    }
  };
  const move = (account: string, old: string, to: string) => run(block(SWITCH, { 'ACCOUNT ID': account, 'OLD ADDRESS': old, 'ADDRESS OF THE NEW GOOGLE ACCOUNT': to }));
  const profileOf = async (userId: string) => (await db.rows(`select id from public.profiles where account_id = '${userId}'`))[0]![0]!;
  const find = async (userId: string) => (await db.rows(block(FIND, { 'PROFILE ID': await profileOf(userId) })))[0]!;
  const signInAs = async (sub: string, email: string) => {
    const nonce = randomToken();
    return signIn(await idToken('sister', nonce, { sub, email }), nonce);
  };

  it.each([
    ['the same address', SISTER.email],
    ['another address', 'sister.moved@example.test'],
  ])('STORY-086 AC9 a new Google account with %s gets in as the same person; the old account and the old session do not', async (_name, email) => {
    const { userId, accessToken } = await joinThroughFlow(db, 'sister');
    const [account, name, ...rest] = await find(userId);
    expect([account, ...rest]).toEqual([userId, 'member', SISTER.email, '1']);
    expect(name, 'the page shows whose login it is').toBe((await db.rows(`select full_name from public.profiles where account_id = '${userId}'`))[0]![0]);
    expect(await sessionStatus(accessToken), 'control: the session works before').toBe(200);
    // left open by whoever holds the old account: a sign-in that was begun, and a change of address that waits for its link
    await db.exec(`insert into auth.flow_state (id, user_id, auth_code, code_challenge_method, code_challenge, provider_type, authentication_method) values (gen_random_uuid(), '${userId}', 'code-86', 's256', 'challenge-86', 'google', 'oauth')`);
    await db.exec(`insert into auth.one_time_tokens (id, user_id, token_type, token_hash, relates_to) values (gen_random_uuid(), '${userId}', 'email_change_token_new', 'hash-86', 'someone@example.test')`);
    await db.exec(`update auth.users set email_change = 'someone@example.test', email_change_token_new = 'hash-86' where id = '${userId}'`);

    expect(await move(userId, ` ${SISTER.email.toUpperCase()} `, ` ${email.toUpperCase()} `)).toBe('done');
    expect(await subjects(userId)).toEqual([]);
    expect(await sessionStatus(accessToken), 'the old session is gone').toBeGreaterThanOrEqual(400);
    expect(await db.rows(`select (select count(*) from auth.sessions where user_id = u.id), (select count(*) from auth.refresh_tokens where user_id = u.id::text), (select count(*) from auth.flow_state where user_id = u.id),
      (select count(*) from auth.one_time_tokens where user_id = u.id), u.email_change, u.email_change_token_new from auth.users u where id = '${userId}'`)).toEqual([['0', '0', '0', '0', '', '']]);

    const res = await signInAs(OTHER, email);
    expect(res.status).toBe(200);
    expect(await userOf(res)).toBe(userId);
    expect(await find(userId)).toEqual([userId, name, 'member', email, '1']);

    await expectNoSession(await signInAs(SISTER.sub, SISTER.email));
    expect(await subjects(userId)).toEqual([OTHER]);
  });

  it('STORY-086 AC9 it changes nothing when the old address, the login or the new address is not right', async () => {
    const { userId, accessToken } = await joinThroughFlow(db, 'sister');
    const brother = await joinThroughFlow(db, 'brother');
    const BROTHER = IDENTITIES.brother!;
    const wrongOld = 'nothing changed: this account does not have that old address';
    expect(await move(brother.userId, SISTER.email, 'new@example.test'), 'the page of another member was sent').toBe(wrongOld);
    expect(await move('00000000-0000-0000-0000-0000000086ff', SISTER.email, 'new@example.test')).toBe(wrongOld);
    expect(await move(userId, SISTER.email, 'sister at example.test')).toBe('nothing changed: check the new address');
    expect(await move(userId, SISTER.email, BROTHER.email)).toBe('nothing changed: another login has the new address');
    await db.exec(`update auth.users set email = 'brother.before@example.test' where id = '${brother.userId}'`); // his Google account has the address, his login still an older one
    expect(await move(userId, SISTER.email, BROTHER.email)).toBe('nothing changed: another login has the new address');
    expect([await subjects(userId), await subjects(brother.userId)]).toEqual([[SISTER.sub], [BROTHER.sub]]);
    expect(await sessionStatus(accessToken)).toBe(200);
    await expectSisterGetsIn(userId);
  });

  it('STORY-086 AC9 a login that was closed lets nobody in, not even at the new address, until it is switched again', async () => {
    const { userId } = await joinThroughFlow(db, 'sister');
    const close = block(CLOSE, { 'ACCOUNT ID': userId });
    expect(await run(close), 'only after a switch').toBe('nothing changed: this login has a Google account');
    expect(await run(block(CLOSE, { 'ACCOUNT ID': '00000000-0000-0000-0000-0000000086ff' }))).toBe('nothing changed: check the account id');

    expect(await move(userId, SISTER.email, 'sister.typo@example.test')).toBe('done');
    expect(await run(close)).toBe('done');
    for (const [sub, email] of [[OTHER, 'sister.typo@example.test'], [SISTER.sub, SISTER.email]] as const) await expectNoSession(await signInAs(sub, email));
    const closed = (await find(userId))[3]!;
    expect(closed).toBe(`${userId}@closed.invalid`);

    expect(await move(userId, closed, 'sister.moved@example.test')).toBe('done');
    const res = await signInAs(OTHER, 'sister.moved@example.test');
    expect(res.status).toBe(200);
    expect(await userOf(res)).toBe(userId);
  });

  it('STORY-086 AC9 its three checks tell a login with two accounts, that the rule is on, and that it works', async () => {
    const { userId, accessToken } = await joinThroughFlow(db, 'sister');
    expect(await db.rows(block(TWO_ACCOUNTS))).toEqual([]);
    expect(await db.rows(block(RULE_IS_ON))).toEqual([['O']]);
    expect(await run(block(RULE_WORKS))).toBe(REFUSED);

    await withoutTheRule();
    expect(await run(block(RULE_WORKS)), 'control: it ends without an error when the rule does nothing').toBe('done');
    expect(await subjects(userId), 'and leaves nothing behind').toEqual([SISTER.sub]);
    const nonce = randomToken();
    expect((await link(accessToken, await idToken('stranger', nonce), nonce)).status).toBe(200);
    expect(await db.rows(block(TWO_ACCOUNTS))).toEqual([[userId, '2']]);
  });
});
