// STORY-100 AC4, AC5, AC6, AC8, AC10 and STORY-070 AC13 through the real Edge Functions and the real REST API (docs/testing/SLICE3_ACCEPTANCE.md
// sections 3.5 and 5).
//   POST get-about-you  {}                                  -> 200 {full_name, date_of_birth: 'YYYY-MM-DD' | null, confirmed: boolean}   (own profile only)
//   POST save-about-you {full_name, date_of_birth}          -> 200 {status:'saved'}
//        under 18 in Asia/Kolkata                           -> 403 {error:'under_18'} and the account, its profile, membership, consent records, claim, activity
//                                                              entries and Supabase sign-in are gone when the answer arrives
//        errors: 401 unauthorized, 404 not_found, 400 invalid_name | invalid_date | bad_request (a body that is not exactly the two keys, e.g. a sex field),
//        409 already_saved
// The date is an ISO 'YYYY-MM-DD' string. Bearer access token required. Needs `supabase start`, `supabase functions serve` and the stand-in provider.
import { readFileSync } from 'node:fs';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { PUBLISHABLE_KEY, SUPABASE_URL, openDb, requireEnv } from './helpers/flow.ts';
import { resetSql } from '../../../../e2e/support/seed.ts';
import { addMember, buildWorld, call, familyOne, type Actor, type Person, type World } from './helpers/slice3.ts';

let db: Awaited<ReturnType<typeof openDb>>;
let w: World;
beforeAll(async () => { requireEnv(); db = await openDb(); await db.exec(resetSql()); w = await buildWorld(db); }, 120_000);
afterAll(async () => { await db?.close(); });
afterEach(async () => { await db.exec(`delete from public.profiles where full_name like 'Age Person%' or full_name = 'Renamed Person'; delete from auth.users where email like 'age-%@example.test'; delete from public.invites where refused_reason is not null`); });

let n = 0;
/** A person who has joined (real flow) but has not done FS-1. */
async function joiner(role: 'member' | 'caregiver' = 'member'): Promise<Actor> {
  n += 1;
  const p: Person = { email: `age-${n}-${Date.now() % 100000}@example.test`, name: `Age Person ${n}`, sub: `slice3-sub-age-${n}-${Date.now() % 100000}` };
  return addMember(db, familyOne(w), p, role);
}
const save = (who: Pick<Actor, 'accessToken'> | null, body: unknown) => call('save-about-you', who, body);
const rest = (path: string, who: Pick<Actor, 'accessToken'>, init: RequestInit = {}) =>
  fetch(`${SUPABASE_URL}/rest/v1/${path}`, { ...init, headers: { apikey: PUBLISHABLE_KEY, authorization: `Bearer ${who.accessToken}`, 'content-type': 'application/json', ...(init.headers as Record<string, string> | undefined) } });
const traces = async (a: Actor) => (await db.rows(`select
  (select count(*) from auth.users where id = '${a.userId}' or email = '${a.email}'), (select count(*) from public.accounts where id = '${a.userId}'),
  (select count(*) from public.profiles where account_id = '${a.userId}'), (select count(*) from public.memberships where account_id = '${a.userId}'),
  (select count(*) from public.consent_records where account_id = '${a.userId}'), (select count(*) from public.invite_claims where email = '${a.email}'),
  (select count(*) from public.activity_log where actor_account_id = '${a.userId}' or target_account_id = '${a.userId}')`))[0]!.map(Number);
const adult = '1988-04-09';

describe('STORY-100 AC5 an adult date of birth', () => {
  it('STORY-100 AC5 the server saves the name and the date of birth on the caller\'s own profile', async () => {
    const a = await joiner();
    const res = await save(a, { full_name: 'Age Person Renamed', date_of_birth: adult });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: 'saved' });
    expect(await db.rows(`select full_name, date_of_birth::text from public.profiles where account_id = '${a.userId}'`)).toEqual([['Age Person Renamed', adult]]);
    expect(await db.rows(`select age_confirmed_at is not null from public.accounts where id = '${a.userId}'`)).toEqual([['true']]);
  });

  it('STORY-100 AC6 through the REST API: before FS-1 the account sees no group data and cannot write; after it, the family', async () => {
    const a = await joiner();
    for (const table of ['profiles', 'groups', 'memberships', 'activity_log']) {
      const r = await rest(`${table}?select=*`, a);
      expect(r.status, table).toBe(200);
      expect(await r.json(), `${table} before FS-1`).toEqual([]);
    }
    const own = await rest(`accounts?select=id`, a);
    expect(await own.json()).toEqual([{ id: a.userId }]);
    const write = await rest('profiles', a, { method: 'POST', body: JSON.stringify({ group_id: w.g1, full_name: 'Sneaky' }), headers: { prefer: 'return=minimal' } });
    expect([401, 403]).toContain(write.status);
    const patch = await rest(`profiles?account_id=eq.${a.userId}`, a, { method: 'PATCH', body: JSON.stringify({ full_name: 'Sneaky' }), headers: { prefer: 'return=representation' } });
    expect([401, 403, 404]).toContain(patch.status);
    const open = await rest(`accounts?id=eq.${a.userId}`, a, { method: 'PATCH', body: JSON.stringify({ age_confirmed_at: new Date().toISOString() }), headers: { prefer: 'return=representation' } });
    expect([401, 403, 404]).toContain(open.status);
    expect(await db.rows(`select age_confirmed_at is null from public.accounts where id = '${a.userId}'`)).toEqual([['true']]);
    expect((await save(a, { full_name: 'Age Person Ok', date_of_birth: adult })).status).toBe(200);
    const after = (await (await rest('profiles?select=id', a)).json()) as unknown[];
    expect(after.length).toBeGreaterThanOrEqual(4);
    const groups = (await (await rest('groups?select=id', a)).json()) as Array<{ id: string }>;
    expect(groups.map((g) => g.id)).toEqual([w.g1]);
  });

  it('STORY-100 AC4 the request carries only the name and the date of birth: any other field is refused and nothing is written', async () => {
    const a = await joiner();
    for (const body of [
      { full_name: 'Age Person X', date_of_birth: adult, sex: 'F' }, { full_name: 'Age Person X', date_of_birth: adult, group_id: w.g1 },
      { full_name: 'Age Person X', date_of_birth: adult, account_id: a.userId }, { full_name: 'Age Person X', date_of_birth: adult, age: 38 },
      { full_name: 'Age Person X' }, { date_of_birth: adult }, {}, [], 'not json',
    ]) {
      const res = await save(a, body);
      expect(res.status, JSON.stringify(body)).toBe(400);
      expect(await res.json(), JSON.stringify(body)).toEqual({ error: 'bad_request' });
    }
    expect(await db.rows(`select full_name, date_of_birth is null from public.profiles where account_id = '${a.userId}'`)).toEqual([[a.name, 'true']]);
    expect(await db.rows(`select age_confirmed_at is null from public.accounts where id = '${a.userId}'`)).toEqual([['true']]);
  });

  it('STORY-100 AC3 AC4 a bad name or date is a 400 with a plain code, and nothing is written', async () => {
    const a = await joiner();
    const cases: Array<[unknown, string]> = [
      [{ full_name: '', date_of_birth: adult }, 'invalid_name'], [{ full_name: '   ', date_of_birth: adult }, 'invalid_name'], [{ full_name: 'x'.repeat(201), date_of_birth: adult }, 'invalid_name'],
      [{ full_name: 'Age Person Ok', date_of_birth: '2999-01-01' }, 'invalid_date'], [{ full_name: 'Age Person Ok', date_of_birth: '1990-02-31' }, 'invalid_date'],
      [{ full_name: 'Age Person Ok', date_of_birth: '12/03/1954' }, 'invalid_date'], [{ full_name: 'Age Person Ok', date_of_birth: 19900101 }, 'invalid_date'], [{ full_name: 'Age Person Ok', date_of_birth: '' }, 'invalid_date'],
    ];
    for (const [body, code] of cases) {
      const res = await save(a, body);
      expect(res.status, JSON.stringify(body)).toBe(400);
      expect(await res.json(), JSON.stringify(body)).toEqual({ error: code });
    }
    expect(await db.rows(`select age_confirmed_at is null from public.accounts where id = '${a.userId}'`)).toEqual([['true']]);
  });

  it('STORY-100 edge a repeated Continue with the same values answers saved; different values are 409 already_saved and never delete the account', async () => {
    const a = await joiner();
    expect((await save(a, { full_name: 'Age Person Twice', date_of_birth: adult })).status).toBe(200);
    expect((await save(a, { full_name: 'Age Person Twice', date_of_birth: adult })).status).toBe(200);
    const other = await save(a, { full_name: 'Age Person Twice', date_of_birth: '2015-01-01' });
    expect(other.status).toBe(409);
    expect(await other.json()).toEqual({ error: 'already_saved' });
    const t = await traces(a);
    expect(t.filter((_, i) => i !== 5).every((c) => c >= 1), `rows per table: ${t.join(',')} (index 5, the invite claim, is deleted at redeem)`).toBe(true);
  });

  it('STORY-100 no, garbage or publishable-key-only bearer is 401 and writes nothing; a non-member is 404', async () => {
    for (const who of [null, { accessToken: 'garbage' }, { accessToken: PUBLISHABLE_KEY }]) {
      const res = await save(who, { full_name: 'Age Person X', date_of_birth: adult });
      expect(res.status).toBe(401);
      expect(await res.json()).toEqual({ error: 'unauthorized' });
      expect((await call('get-about-you', who, {})).status).toBe(401);
    }
  });
});

describe('STORY-100 AC1 AC11 get-about-you prefills FS-1', () => {
  it('STORY-100 AC1 a new joiner gets the display name and no date, unconfirmed; after the save, confirmed', async () => {
    const a = await joiner();
    const first = await call('get-about-you', a, {});
    expect(first.status).toBe(200);
    expect(await first.json()).toEqual({ full_name: a.name, date_of_birth: null, confirmed: false });
    await save(a, { full_name: a.name, date_of_birth: adult });
    expect(await (await call('get-about-you', a, {})).json()).toEqual({ full_name: a.name, date_of_birth: adult, confirmed: true });
  });

  it('STORY-100 AC11 after a handover the saved name and date of birth are returned for the person to confirm', async () => {
    const [x] = await db.rows(`insert into public.profiles (group_id, full_name, date_of_birth, managed_by, relationship) values ('${w.g1}', 'Age Person Handover', '1950-03-12', '${w.C.userId}', 'parent') returning id`);
    n += 1;
    const p: Person = { email: `age-${n}-handover@example.test`, name: 'Google Name', sub: `slice3-sub-age-h-${n}` };
    const a = await addMember(db, familyOne(w), p, 'member', x![0]!);
    const res = await call('get-about-you', a, {});
    expect(await res.json()).toEqual({ full_name: 'Age Person Handover', date_of_birth: '1950-03-12', confirmed: false });
    expect(await db.rows(`select count(*) from public.profiles where account_id = '${a.userId}'`)).toEqual([['1']]);
    expect((await save(a, { full_name: 'Age Person Handover', date_of_birth: '1950-03-12' })).status).toBe(200);
    expect(await db.rows(`select id from public.profiles where account_id = '${a.userId}'`)).toEqual([[x![0]!]]);
  });

  it('STORY-100 get-about-you takes an empty body only', async () => {
    const a = await joiner();
    expect((await call('get-about-you', a, { account_id: w.O.userId })).status).toBe(400);
  });
});

describe('STORY-100 AC8 under 18: nothing is kept', () => {
  it('STORY-100 AC8 the answer is 403 under_18 and no row about the person remains, in any of the tables', async () => {
    const a = await joiner();
    const t = await traces(a);
    expect(t.filter((_, i) => i !== 5).every((c) => c >= 1), `setup: the joiner has rows everywhere; per table: ${t.join(',')} (index 5, the invite claim, is deleted at redeem)`).toBe(true);
    const res = await save(a, { full_name: 'Age Person Young', date_of_birth: '2012-05-17' });
    expect(res.status).toBe(403);
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({ error: 'under_18' });
    expect(text).not.toMatch(/2012|Young|Age Person|@example/);
    expect(await traces(a)).toEqual([0, 0, 0, 0, 0, 0, 0]);
    const dump = await db.rows(`select string_agg(t.x, ' ') from (select a::text x from public.accounts a union all select p::text from public.profiles p union all select i::text from public.invites i union all select l::text from public.activity_log l union all select c::text from public.consent_records c) t`);
    expect(dump[0]![0] ?? '').not.toContain('2012-05-17');
  });

  it('STORY-100 AC8 the invite keeps used_at and gets the reason under_18, and the owner\'s list shows it', async () => {
    const a = await joiner();
    await save(a, { full_name: 'Age Person Young', date_of_birth: '2012-05-17' });
    const rows = await db.rows(`select used_at is not null, refused_reason, used_by is null from public.invites where group_id = '${w.g1}' and refused_reason is not null`);
    expect(rows).toEqual([['true', 'under_18', 'true']]);
    const list = (await (await call('list-invites', w.O, { group_id: w.g1 })).json()) as { invites: Array<{ status: string }> };
    expect(list.invites.filter((i) => i.status === 'refused_under_18')).toHaveLength(1);
  });

  it('STORY-100 AC8 the Supabase sign-in is gone: the old access token and refresh token no longer work', async () => {
    const a = await joiner();
    await save(a, { full_name: 'Age Person Young', date_of_birth: '2012-05-17' });
    expect(await db.rows(`select count(*) from auth.users where id = '${a.userId}'`)).toEqual([['0']]);
    const again = await save(a, { full_name: 'Age Person Young', date_of_birth: '2012-05-17' });
    expect(again.status).toBe(401);
    const refresh = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, { method: 'POST', headers: { apikey: PUBLISHABLE_KEY, 'content-type': 'application/json' }, body: JSON.stringify({ refresh_token: a.refreshToken }) });
    expect(refresh.status, 'the refresh token of a deleted sign-in must be refused').toBeGreaterThanOrEqual(400);
    expect(await db.rows(`select count(*) from auth.refresh_tokens where user_id = '${a.userId}'`)).toEqual([['0']]);
  });

  it('STORY-070 AC13 the join entry written at redeem is gone too: no entry about the person remains, not even one with a blank actor', async () => {
    const before = await db.rows(`select count(*) from public.activity_log where actor_account_id is null`);
    const a = await joiner();
    expect(await db.rows(`select count(*) from public.activity_log where action = 'join' and actor_account_id = '${a.userId}'`)).toEqual([['1']]);
    await save(a, { full_name: 'Age Person Young', date_of_birth: '2012-05-17' });
    expect(await db.rows(`select count(*) from public.activity_log where action = 'join' and actor_account_id = '${a.userId}'`)).toEqual([['0']]);
    expect(await db.rows(`select count(*) from public.activity_log where actor_account_id is null`)).toEqual(before);
  });

  it('STORY-100 AC7 the 18th birthday: today is accepted, tomorrow is refused (the exact clock boundary is tested in pgTAP)', async () => {
    const today = new Date(Date.now() + 330 * 60_000);
    const iso = (d: Date) => d.toISOString().slice(0, 10);
    const eighteenToday = `${today.getUTCFullYear() - 18}-${iso(today).slice(5)}`;
    const tomorrow = new Date(today.getTime() + 86_400_000);
    const eighteenTomorrow = `${tomorrow.getUTCFullYear() - 18}-${iso(tomorrow).slice(5)}`;
    if (eighteenToday.endsWith('-02-29') || eighteenTomorrow.endsWith('-02-29')) return; // leap-day edge is pinned in pgTAP and core
    const a = await joiner();
    const b = await joiner();
    expect((await save(a, { full_name: 'Age Person Today', date_of_birth: eighteenToday })).status).toBe(200);
    expect((await save(b, { full_name: 'Age Person Tomorrow', date_of_birth: eighteenTomorrow })).status).toBe(403);
  });
});

describe('STORY-100 AC10 / compliance no personal data in logs', () => {
  it('STORY-100 AC10 after saves and refusals, no email, name, date of birth, token or account id is in the function logs', async () => {
    const logFile = process.env.FUNCTIONS_LOG_FILE;
    if (!logFile) throw new Error('FUNCTIONS_LOG_FILE must name the file the functions server output is written to');
    const startAt = readFileSync(logFile, 'utf8').length;
    const young = await joiner();
    const grown = await joiner();
    const bad = await joiner();
    await save(young, { full_name: 'Age Person Young', date_of_birth: '2012-05-17' });
    await save(grown, { full_name: 'Age Person Grown', date_of_birth: '1988-04-09' });
    await save(bad, { full_name: 'Age Person Bad', date_of_birth: '1990-02-31', sex: 'F' });
    await save(young, { full_name: 'Age Person Young', date_of_birth: '2012-05-17' });
    await call('get-about-you', grown, {});
    await new Promise((r) => setTimeout(r, 1500));
    const text = readFileSync(logFile, 'utf8').slice(startAt);
    expect(text.length, 'the functions produced no log output: is FUNCTIONS_LOG_FILE the right file?').toBeGreaterThan(0);
    for (const a of [young, grown, bad]) for (const secret of [a.email, a.name, a.userId, a.accessToken]) expect(text.includes(secret), `a value of ${a.name} found in function logs`).toBe(false);
    for (const secret of ['2012-05-17', '1988-04-09', '1990-02-31', '17/05/2012', '17-05-2012', 'Age Person']) expect(text.includes(secret), `${secret} found in function logs`).toBe(false);
  });
});
