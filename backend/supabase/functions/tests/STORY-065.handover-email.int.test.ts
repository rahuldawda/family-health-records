// STORY-065 / security review R13 (team lead 20 Dec 2026): a handover invite is bound to the email of the person it is for, through the real Edge Functions.
//   POST create-invite {group_id, role, confirmed_adult, claim_profile_id, handover_email}: `handover_email` is REQUIRED with claim_profile_id (trimmed, email-shaped, at most 254
//        characters) and FORBIDDEN without it: both are 400 {"error":"invalid_email"} and write nothing. The function stores only HMAC-SHA256(RATE_LIMIT_HMAC_KEY as UTF-8,
//        'handover-email:' || lower(trim(email))) in invites.handover_email_hmac (32 bytes). This is the only client route to a handover invite, so a client can never make an unbound one.
//   POST prepare-invite for a handover invite: a Google email whose hash does not match answers 400 {"error":"invite_unusable"}, exactly what an unknown token answers, writes no claim
//        and hints nothing. The typed email is in no table and no log; ordinary invites hold no hash; the hash is cleared when the invite is used and, if it expires unused, by the
//        nightly purge-rate-limit-hits. (A missing RATE_LIMIT_HMAC_KEY gives 503 service_unavailable; that needs the key unset in the functions' environment and is not tested here.)
// The SQL half is STORY-065_handover_email.test.sql. Needs `supabase start`, `supabase functions serve`, the stand-in provider, and RATE_LIMIT_HMAC_KEY, JOB_SECRET,
// FUNCTIONS_LOG_FILE in the test's environment (the same values the functions serve with).
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { SUPABASE_URL, mint, openDb, prepare, randomToken, redeem, requireEnv, sha256hex, signIn } from './helpers/flow.ts';
import { resetSql } from '../../../../e2e/support/seed.ts';
import { buildWorld, call, restoreWorld, type Person, type World } from './helpers/slice3.ts';

const key = process.env.RATE_LIMIT_HMAC_KEY ?? '';
const jobSecret = process.env.JOB_SECRET ?? '';
let db: Awaited<ReturnType<typeof openDb>>;
let w: World;
beforeAll(async () => {
  requireEnv();
  if (!key || !jobSecret) throw new Error('RATE_LIMIT_HMAC_KEY and JOB_SECRET must be set to the values the functions run with');
  db = await openDb(); await db.exec(resetSql()); w = await buildWorld(db);
}, 120_000);
afterAll(async () => { await db?.close(); });
beforeEach(async () => { await db.exec(`delete from public.rate_limit_hits`); });
afterEach(async () => {
  await db.exec(`delete from public.invite_claims; delete from public.profiles where full_name like 'Bound %' or account_id in (select id from auth.users where email like 'bound-%@example.test'); delete from auth.users where email like 'bound-%@example.test'`);
  await restoreWorld(db, w);
});

const hmac = (email: string) => createHmac('sha256', key).update(`handover-email:${email.trim().toLowerCase()}`).digest('hex');
let n = 0;
const person = (label: string): Person => { n += 1; return { email: `bound-${label}-${n}-${Date.now() % 100000}@example.test`, name: `Bound ${label} ${n}`, sub: `slice3-sub-bound-${label}-${n}-${Date.now() % 100000}` }; };
const managed = async (name = 'Bound Elder') => (await db.rows(`insert into public.profiles (group_id, full_name, date_of_birth, managed_by, relationship) values ('${w.g1}', '${name}', '1950-03-12', '${w.C.userId}', 'parent') returning id`))[0]![0]!;
const invite = (who: Parameters<typeof call>[1], body: Record<string, unknown>) => call('create-invite', who, { group_id: w.g1, role: 'member', confirmed_adult: true, ...body });
const handover = (profile: string, email: unknown) => invite(w.O, { claim_profile_id: profile, handover_email: email });
const tokenOf = (link: string) => link.split('#t=')[1]!;
const hashOf = async (id: string) => (await db.rows(`select encode(handover_email_hmac, 'hex') from public.invites where id = '${id}'`))[0]![0]!;
const prep = async (token: string, p: Person) => { const nonce = randomToken(); return prepare(token, await mint({ email: p.email, name: p.name, sub: p.sub, nonce: sha256hex(nonce) }), nonce); };
const claims = async () => Number((await db.rows(`select count(*) from public.invite_claims`))[0]![0]);

describe('R13 creating a handover invite needs the person\'s email', () => {
  it('R13 the owner types the email; only its keyed hash is stored: 32 bytes, equal to HMAC-SHA256 of lower(trim(email)) with the key, and the same for any case or spacing', async () => {
    const a = await managed('Bound A');
    const b = await managed('Bound B');
    const res = await handover(a, 'Elder.Person@Example.test');
    expect(res.status).toBe(200);
    const ia = ((await res.json()) as { invite_id: string }).invite_id;
    expect(await hashOf(ia)).toBe(hmac('elder.person@example.test'));
    const ib = ((await (await handover(b, '  elder.person@example.test ')).json()) as { invite_id: string }).invite_id;
    expect(await hashOf(ib)).toBe(await hashOf(ia));
    const ic = ((await (await handover(await managed('Bound C'), 'someone.else@example.test')).json()) as { invite_id: string }).invite_id;
    expect(await hashOf(ic)).not.toBe(await hashOf(ia));
    expect(await db.rows(`select octet_length(handover_email_hmac) from public.invites where id = '${ia}'`)).toEqual([['32']]);
  });

  it('R13 handover_email is required with claim_profile_id: missing, not a string, blank, not email-shaped or over 254 characters is 400 invalid_email and writes nothing', async () => {
    const x = await managed();
    const before = Number((await db.rows(`select count(*) from public.invites`))[0]![0]);
    const bad: unknown[] = [undefined, null, 7, '', '   ', 'abc', 'a@b', '@example.test', 'a@.test', 'a b@example.test', `${'a'.repeat(250)}@example.test`];
    for (const e of bad) {
      const res = await invite(w.O, { claim_profile_id: x, ...(e === undefined ? {} : { handover_email: e }) });
      expect(res.status, JSON.stringify(e)?.slice(0, 40)).toBe(400);
      expect(await res.json(), JSON.stringify(e)?.slice(0, 40)).toEqual({ error: 'invalid_email' });
    }
    expect(Number((await db.rows(`select count(*) from public.invites`))[0]![0])).toBe(before);
    expect(await db.rows(`select count(*) from public.activity_log where action = 'invite'`)).toEqual([['0']]);
  });

  it('R13 handover_email is forbidden without claim_profile_id: 400 invalid_email, nothing written; so a client can never make an unbound handover invite', async () => {
    const res = await invite(w.O, { handover_email: 'someone@example.test' });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'invalid_email' });
    const noEmail = await invite(w.O, { claim_profile_id: await managed() });
    expect(noEmail.status).toBe(400);
    expect(await noEmail.json()).toEqual({ error: 'invalid_email' });
    expect(await db.rows(`select count(*) from public.invites where claim_profile_id is not null and used_at is null`)).toEqual([['0']]);
  });

  it('R13 the other checks still come with it: a member is 403, another family 404, a child 403 under_18, a profile with an account 409, and a good email does not change that', async () => {
    const x = await managed();
    expect((await call('create-invite', w.M, { group_id: w.g1, role: 'member', confirmed_adult: true, claim_profile_id: x, handover_email: 'a@example.test' })).status).toBe(403);
    expect((await call('create-invite', w.O2, { group_id: w.g1, role: 'member', confirmed_adult: true, claim_profile_id: x, handover_email: 'a@example.test' })).status).toBe(404);
    const own = (await db.rows(`select id from public.profiles where account_id = '${w.C.userId}'`))[0]![0]!;
    const r = await handover(own, 'a@example.test');
    expect(r.status).toBe(409);
    expect(await r.json()).toEqual({ error: 'handover_invalid' });
    const kid = (await db.rows(`select id from public.profiles where full_name = 'Bound Kid'`))[0]?.[0] ?? (await db.rows(`insert into public.profiles (group_id, full_name, date_of_birth, managed_by, relationship) values ('${w.g1}', 'Bound Kid', current_date - interval '5 years', '${w.C.userId}', 'child') returning id`))[0]![0]!;
    expect((await handover(kid, 'a@example.test')).status).toBe(403);
    expect(await db.rows(`select count(*) from public.invites where claim_profile_id is not null and used_at is null`)).toEqual([['0']]);
  });
});

describe('R13 the binding on prepare-invite', () => {
  it('R13 the right Google account gets through and takes over the profile; the hash is gone once the invite is used', async () => {
    const x = await managed();
    const right = person('right');
    const made = (await (await handover(x, right.email.toUpperCase())).json()) as { invite_id: string; link: string };
    const token = tokenOf(made.link);
    expect(await hashOf(made.invite_id)).toBe(hmac(right.email));
    const nonce = randomToken();
    const idTok = await mint({ email: right.email, name: right.name, sub: right.sub, nonce: sha256hex(nonce) });
    expect((await prepare(token, idTok, nonce)).status).toBe(200);
    const session = (await (await signIn(idTok, nonce)).json()) as { access_token: string; user: { id: string } };
    expect((await redeem(session.access_token, token)).status).toBe(200);
    expect(await db.rows(`select own_profile_id from public.memberships where account_id = '${session.user.id}'`)).toEqual([[x]]);
    expect(await db.rows(`select handover_email_hmac is null from public.invites where id = '${made.invite_id}'`)).toEqual([['true']]);
  });

  it('R13 a different Google account is answered 400 invite_unusable, exactly like an unknown token, with no claim written and no hint', async () => {
    const x = await managed();
    const right = person('right');
    const wrong = person('wrong');
    const token = tokenOf(((await (await handover(x, right.email)).json()) as { link: string }).link);
    const res = await prep(token, wrong);
    const unknown = await prep(randomToken(), wrong);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'invite_unusable' });
    expect(res.status).toBe(unknown.status);
    expect(await claims()).toBe(0);
    expect(await db.rows(`select count(*) from public.invite_claims where email = '${wrong.email}'`)).toEqual([['0']]);
  });

  it('R13 a wrong attempt leaves nothing behind: the right person can still join afterwards, and the profile stays managed in between', async () => {
    const x = await managed();
    const right = person('right');
    const wrong = person('wrong');
    const token = tokenOf(((await (await handover(x, right.email)).json()) as { link: string }).link);
    expect((await prep(token, wrong)).status).toBe(400);
    expect(await db.rows(`select account_id is null from public.profiles where id = '${x}'`)).toEqual([['true']]);
    expect((await prep(token, right)).status).toBe(200);
  });

  it('R13 near misses do not match: the same name at another domain, a plus-address, and the hash is of the whole address', async () => {
    const x = await managed();
    const right = person('right');
    const token = tokenOf(((await (await handover(x, right.email)).json()) as { link: string }).link);
    const [local, domain] = right.email.split('@') as [string, string];
    for (const email of [`${local}@example.org`, `${local}+tag@${domain}`, `x${local}@${domain}`]) {
      const r = await prep(token, { email, name: 'Near Miss', sub: `near-${email}` });
      expect(r.status, email).toBe(400);
    }
    expect(await claims()).toBe(0);
  });

  it('R13 an ordinary invite holds no hash and takes any verified Google account, as before', async () => {
    const res = await invite(w.O, {});
    expect(res.status).toBe(200);
    const made = (await res.json()) as { invite_id: string; link: string };
    expect(await db.rows(`select handover_email_hmac is null from public.invites where id = '${made.invite_id}'`)).toEqual([['true']]);
    expect(await db.rows(`select count(*) from public.invites where claim_profile_id is null and handover_email_hmac is not null`)).toEqual([['0']]);
    expect((await prep(tokenOf(made.link), person('anyone'))).status).toBe(200);
  });

  it('R13 an invite that was used still answers as in slice 2 (invite_used), not as a mismatch', async () => {
    const x = await managed();
    const right = person('right');
    const token = tokenOf(((await (await handover(x, right.email)).json()) as { link: string }).link);
    const nonce = randomToken();
    const idTok = await mint({ email: right.email, name: right.name, sub: right.sub, nonce: sha256hex(nonce) });
    await prepare(token, idTok, nonce);
    const s = (await (await signIn(idTok, nonce)).json()) as { access_token: string };
    await redeem(s.access_token, token);
    const again = await prep(token, person('late'));
    expect(again.status).toBe(409);
    expect(await again.json()).toEqual({ error: 'invite_used' });
  });
});

describe('R13 the typed email is kept nowhere', () => {
  it('R13 it is in no table of public, only its hash is stored, and it is in no function log (the typed form, the hash, or the link)', async () => {
    const logFile = process.env.FUNCTIONS_LOG_FILE;
    if (!logFile) throw new Error('FUNCTIONS_LOG_FILE must name the file the functions server output is written to');
    const startAt = readFileSync(logFile, 'utf8').length;
    const typed = 'Typed.Only.Here@Example.test';
    const x = await managed();
    const made = (await (await handover(x, typed)).json()) as { link: string };
    await prep(tokenOf(made.link), person('wrong'));
    await handover(x, 'not-an-email');
    await new Promise((r) => setTimeout(r, 1500));
    const dump = (await db.rows(`select coalesce(string_agg(query_to_xml(format('select * from public.%I', c.relname), false, true, '')::text, ' '), '') from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r'`))[0]![0]!.toLowerCase();
    expect(dump).not.toContain('typed.only.here');
    const log = readFileSync(logFile, 'utf8').slice(startAt).toLowerCase();
    expect(log.length, 'the functions produced no log output: is FUNCTIONS_LOG_FILE the right file?').toBeGreaterThan(0);
    for (const secret of ['typed.only.here', hmac(typed), tokenOf(made.link).toLowerCase(), 'not-an-email']) expect(log.includes(secret), `${secret.slice(0, 14)} found in function logs`).toBe(false);
  });
});

describe('R13 the hash is cleared when the invite expires unused (nightly purge-rate-limit-hits)', () => {
  const nightly = (headers: Record<string, string>) => fetch(`${SUPABASE_URL}/functions/v1/purge-rate-limit-hits`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: '{}' });

  it('R13 the job clears the hash of an invite that expired and keeps the hash of one that has not', async () => {
    const gone = ((await (await handover(await managed('Bound Old'), 'old@example.test')).json()) as { invite_id: string }).invite_id;
    const live = ((await (await handover(await managed('Bound Live'), 'live@example.test')).json()) as { invite_id: string }).invite_id;
    await db.exec(`update public.invites set expires_at = now() - interval '1 minute' where id = '${gone}'`);
    expect(await hashOf(gone)).toBe(hmac('old@example.test'));
    const res = await nightly({ 'x-job-secret': jobSecret });
    expect(res.status).toBe(200);
    expect(await db.rows(`select handover_email_hmac is null from public.invites where id = '${gone}'`)).toEqual([['true']]);
    expect(await hashOf(live)).toBe(hmac('live@example.test'));
  });

  it('R13 no or a wrong secret gives 401 and clears nothing', async () => {
    const gone = ((await (await handover(await managed('Bound Old'), 'old@example.test')).json()) as { invite_id: string }).invite_id;
    await db.exec(`update public.invites set expires_at = now() - interval '1 minute' where id = '${gone}'`);
    for (const headers of [{} as Record<string, string>, { 'x-job-secret': 'wrong' }]) expect((await nightly(headers)).status).toBe(401);
    expect(await hashOf(gone)).toBe(hmac('old@example.test'));
  });
});
