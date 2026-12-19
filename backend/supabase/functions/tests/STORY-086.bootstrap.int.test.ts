// STORY-086 AC8: the first owner of a new family is created by an admin script the owner runs, not by a public sign-up path.
// Proposed contract (SLICE2_ACCEPTANCE.md section 6, open question Q3 for the team lead):
//   node backend/supabase/scripts/bootstrap-owner.ts --family-name <n> --display-name <n>
//   env SUPABASE_DB_URL (admin connection), WEB_ORIGIN (default http://127.0.0.1:4173)
//   Creates one group, one profile with no account, and one owner invite that claims that profile (7 days, stores only the hash),
//   in one transaction, and prints exactly one line on stdout: <WEB_ORIGIN>/join#t=<43-char token>. The founder then joins
//   through the normal flow (preview, consent, Google, claim, hook, redeem) like everyone else, so they also consent.
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DB_URL, IDENTITIES, idToken, openDb, prepare, preview, randomToken, redeem, requireEnv, signIn } from './helpers/flow.ts';
import { resetSql, tokenHash } from '../../../../e2e/support/seed.ts';

const script = resolve(import.meta.dirname, '../../scripts/bootstrap-owner.ts');
let db: Awaited<ReturnType<typeof openDb>>;
beforeAll(async () => { requireEnv(); db = await openDb(); });
afterAll(async () => { await db?.close(); });
beforeEach(async () => { await db.exec(resetSql()); });

const run = (args: string[]) => spawnSync('node', [script, ...args], { encoding: 'utf8', env: { ...process.env, SUPABASE_DB_URL: DB_URL, WEB_ORIGIN: 'https://fhr.example.test' } });

describe('STORY-086 AC8 first owner is bootstrapped by an admin script', () => {
  it('STORY-086 AC8 the script creates a group, an account-less profile and an owner invite, and prints one invite link', () => {
    const r = run(['--family-name', 'Bootstrap family', '--display-name', 'Founder Person']);
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout.trim().split('\n')).toHaveLength(1);
    expect(r.stdout.trim()).toMatch(/^https:\/\/fhr\.example\.test\/join#t=[A-Za-z0-9_-]{43}$/);
  });

  it('STORY-086 AC8 only the token hash is stored, the invite is for the owner role, claims the new profile, and lasts 7 days', async () => {
    const token = run(['--family-name', 'Bootstrap family', '--display-name', 'Founder Person']).stdout.trim().split('#t=')[1]!;
    const [row] = await db.rows(`select role, encode(token_hash, 'hex'), claim_profile_id is not null, used_at is null, extract(epoch from (expires_at - now()))::int from public.invites`);
    expect(row![0]).toBe('owner');
    expect(row![1]).toBe(tokenHash(token).toString('hex'));
    expect(row![2]).toBe('true');
    expect(row![3]).toBe('true');
    expect(Number(row![4])).toBeGreaterThan(7 * 86400 - 120);
    expect(Number(row![4])).toBeLessThanOrEqual(7 * 86400);
    expect(await db.rows(`select count(*) from public.groups where name = 'Bootstrap family'`)).toEqual([['1']]);
    expect(await db.rows(`select count(*) from public.profiles where account_id is null and full_name = 'Founder Person'`)).toEqual([['1']]);
    // the raw token is not stored anywhere in the tables the script writes
    const dump = await db.rows(`select (select string_agg(g::text, ' ') from public.groups g) || (select string_agg(p::text, ' ') from public.profiles p)`);
    expect(dump[0]![0]).not.toContain(token);
  });

  it('STORY-086 AC8 the script creates no auth user, account or membership: nobody is the owner until they join through the invite', async () => {
    run(['--family-name', 'Bootstrap family', '--display-name', 'Founder Person']);
    expect(await db.rows(`select (select count(*) from auth.users), (select count(*) from public.accounts), (select count(*) from public.memberships)`)).toEqual([['0', '0', '0']]);
  });

  it('STORY-086 AC8 missing or unknown arguments fail with a non-zero exit and write nothing', async () => {
    for (const args of [[], ['--family-name', 'Only name'], ['--bogus', 'x']]) {
      expect(run(args).status, args.join(' ')).not.toBe(0);
    }
    expect(await db.rows(`select count(*) from public.groups`)).toEqual([['0']]);
  });

  it('STORY-086 AC8 the founder joins through the normal flow and ends up as the only owner, on the profile the script made', async () => {
    const link = run(['--family-name', 'Bootstrap family', '--display-name', 'Founder Person']).stdout.trim();
    const token = link.split('#t=')[1]!;
    expect((await preview(token)).status).toBe(200);
    const nonce = randomToken();
    const id = await idToken('owner', nonce);
    expect((await prepare(token, id, nonce)).status).toBe(200);
    const s = await signIn(id, nonce);
    expect(s.status, await s.clone().text()).toBe(200);
    const session = (await s.json()) as { access_token: string; user: { id: string } };
    const r = await redeem(session.access_token, token);
    expect(r.status, await r.clone().text()).toBe(200);
    expect(await db.rows(`select role, own_profile_id = (select id from public.profiles where full_name = 'Founder Person') from public.memberships where account_id = '${session.user.id}'`)).toEqual([['owner', 'true']]);
    expect(await db.rows(`select count(*) from public.profiles`)).toEqual([['1']]);
    expect(await db.rows(`select count(*) from public.consent_records where account_id = '${session.user.id}'`)).toEqual([['2']]);
  });

  it('STORY-086 AC8 a second use of the same link fails (one owner, one use)', async () => {
    const token = run(['--family-name', 'Bootstrap family', '--display-name', 'Founder Person']).stdout.trim().split('#t=')[1]!;
    const nonce = randomToken();
    const id = await idToken('owner', nonce);
    await prepare(token, id, nonce);
    const session = (await (await signIn(id, nonce)).json()) as { access_token: string };
    expect((await redeem(session.access_token, token)).status).toBe(200);
    const nonce2 = randomToken();
    const again = await prepare(token, await idToken('sister', nonce2), nonce2);
    expect(again.status).toBe(409);
    expect(IDENTITIES.sister).toBeDefined();
  });
});
