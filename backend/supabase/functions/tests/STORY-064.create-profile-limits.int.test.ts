// Security review L10 and I13 of slice 3 PR 4 and PR 5 (docs/security/reviews/slice-3-pr4-5.md) through the real create-profile function.
//   L10: 20 profiles an hour per account and at most 50 people without an account per family (team-lead decision 20 Dec 2026): the database codes `rate_limited` and
//        `too_many_profiles` reach the client as 429 {"error":"rate_limited"} and 409 {"error":"too_many_profiles"}. The SQL behaviour is in STORY-064_profile_limits.test.sql.
//   I13: when the status lookup after the insert fails, create-profile answers 500 {"error":"server_error"}, not a made-up "active". The test breaks the lookup by
//        revoking service_role's EXECUTE on public.managed_profile_status in the test database for the length of one test (no change to any code), and restores it.
// Needs `supabase start`, `supabase functions serve` and the stand-in provider (CI job `functions`).
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { openDb, requireEnv } from './helpers/flow.ts';
import { resetSql } from '../../../../e2e/support/seed.ts';
import { buildWorld, call, restoreWorld, type World } from './helpers/slice3.ts';

const ADULT_TEXT = 'managed-7fd51e33';
const PARENTAL_TEXT = 'parental-a8bb4b97';
let db: Awaited<ReturnType<typeof openDb>>;
let w: World;
beforeAll(async () => {
  requireEnv(); db = await openDb(); await db.exec(resetSql()); w = await buildWorld(db);
  await db.exec(`insert into public.consent_text_versions (kind, text_version) values ('managed_adult', '${ADULT_TEXT}'), ('parental', '${PARENTAL_TEXT}') on conflict do nothing`);
}, 120_000);
afterAll(async () => { await db?.close(); });
beforeEach(async () => { await db.exec(`delete from public.rate_limit_hits`); });
afterEach(async () => {
  await db.exec(`grant execute on function public.managed_profile_status(uuid) to service_role`);
  await db.exec(`delete from public.consent_records where subject_profile_id is not null; delete from public.profiles where account_id is null`);
  await restoreWorld(db, w);
});

const adult = (name: string, group = w.g1) => ({ group_id: group, full_name: name, date_of_birth: '1948-08-08', relationship: 'grandparent', consent: { text_version: ADULT_TEXT, method: 'oral', attested: true } });
const child = (name: string) => ({ group_id: w.g1, full_name: name, date_of_birth: new Date(Date.now() + 330 * 60_000).toISOString().replace(/^\d{4}/, (y) => String(Number(y) - 9)).slice(0, 10), relationship: 'child', consent: { text_version: PARENTAL_TEXT, method: 'button', attested: true } });
const create = (who: Parameters<typeof call>[1], body: unknown) => call('create-profile', who, body);
const managed = async (group: string) => Number((await db.rows(`select count(*) from public.profiles where group_id = '${group}' and account_id is null`))[0]![0]);

describe('L10 the hourly limit', () => {
  it('L10 the owner can add 20 people in an hour; the 21st is 429 rate_limited and writes nothing', async () => {
    for (let i = 1; i <= 20; i++) expect((await create(w.O, adult(`Hour ${i}`))).status, `profile ${i}`).toBe(200);
    const res = await create(w.O, adult('Hour 21'));
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: 'rate_limited' });
    expect(await db.rows(`select count(*) from public.profiles where full_name = 'Hour 21'`)).toEqual([['0']]);
    expect(await db.rows(`select count(*) from public.profiles where account_id is null and full_name like 'Hour %'`)).toEqual([['20']]);
    expect(await db.rows(`select count(*) from public.consent_records where subject_profile_id is not null`)).toEqual([['20']]);
  });

  it('L10 the limit is per account: a caregiver of the same family and the owner of the other family can still add', async () => {
    for (let i = 1; i <= 20; i++) await create(w.O, adult(`Hour ${i}`));
    expect((await create(w.O, adult('Over'))).status).toBe(429);
    expect((await create(w.C, adult('By Caregiver'))).status).toBe(200);
    expect((await create(w.O2, adult('Other Family', w.g2))).status).toBe(200);
  });

  it('L10 refused requests do not use up the hour: 25 bad requests and 25 forbidden ones, then the owner still adds 20', async () => {
    for (let i = 0; i < 25; i++) expect((await create(w.O, { ...adult('x'), full_name: '' })).status).toBe(400);
    for (let i = 0; i < 25; i++) expect((await create(w.M, adult('By Member'))).status).toBe(403);
    for (let i = 1; i <= 20; i++) expect((await create(w.O, adult(`After ${i}`))).status, `profile ${i}`).toBe(200);
  });

  it('L10 the limiter keeps no account id or email in clear', async () => {
    await create(w.O, adult('One'));
    const dump = (await db.rows(`select string_agg(r::text, ' ') from public.rate_limit_hits r`))[0]![0] ?? '';
    expect(dump).not.toContain(w.O.userId);
    expect(dump).not.toContain(w.O.email);
  });
});

describe('L10 the cap of 50 people without an account per family', () => {
  const topUp = async (target: number) => {
    const have = await managed(w.g1);
    await db.exec(`insert into public.profiles (group_id, full_name, date_of_birth, managed_by, relationship)
      select '${w.g1}', 'Filler ' || i, '1950-01-01', '${w.C.userId}', 'other' from generate_series(1, ${Math.max(target - have, 0)}) i`);
  };

  it('L10 with 49 the 50th is accepted and the 51st is 409 too_many_profiles, with nothing written', async () => {
    await topUp(49);
    expect((await create(w.O, adult('Number Fifty'))).status).toBe(200);
    expect(await managed(w.g1)).toBe(50);
    const res = await create(w.O, adult('Number Fifty One'));
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'too_many_profiles' });
    expect(await managed(w.g1)).toBe(50);
    expect(await db.rows(`select count(*) from public.profiles where full_name = 'Number Fifty One'`)).toEqual([['0']]);
  });

  it('L10 a child counts like an adult, a caregiver is refused too, and the other family is not affected', async () => {
    await topUp(50);
    expect((await create(w.O, child('Child At Cap'))).status).toBe(409);
    expect((await create(w.C, adult('Caregiver At Cap'))).status).toBe(409);
    expect((await create(w.O2, adult('Other Family', w.g2))).status).toBe(200);
  });

  it('L10 the order: at the cap a member is still 403, another family\'s owner 404, a bad name 400, and a bad consent 400', async () => {
    await topUp(50);
    expect((await create(w.M, adult('By Member'))).status).toBe(403);
    expect((await create(w.O2, adult('Cross', w.g1))).status).toBe(404);
    expect((await create(w.O, { ...adult('x'), full_name: '' })).status).toBe(400);
    expect((await create(w.O, { ...adult('Bad Consent'), consent: { text_version: ADULT_TEXT, method: 'button', attested: true } })).status).toBe(400);
  });

  it('L10 the cap comes before the hour: with the cap reached and the hour used up the answer is 409, not 429', async () => {
    for (let i = 1; i <= 20; i++) await create(w.O, adult(`Hour ${i}`));
    await topUp(50);
    const res = await create(w.O, adult('Both'));
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'too_many_profiles' });
  });
});

describe('I13 a failed status lookup is a 500, not a made-up "active"', () => {
  it('I13 when managed_profile_status cannot run, create-profile for a child answers 500 server_error and never "active"', async () => {
    await db.exec(`revoke execute on function public.managed_profile_status(uuid) from service_role`);
    const res = await create(w.C, child('Status Lookup Kid'));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'server_error' });
  });

  it('I13 control: with the lookup working a caregiver\'s child is "waiting_for_approval" and an adult is "active"', async () => {
    const kid = (await (await create(w.C, child('Waiting Kid'))).json()) as { status: string };
    expect(kid.status).toBe('waiting_for_approval');
    const grown = (await (await create(w.C, adult('Active Adult'))).json()) as { status: string };
    expect(grown.status).toBe('active');
  });
});
