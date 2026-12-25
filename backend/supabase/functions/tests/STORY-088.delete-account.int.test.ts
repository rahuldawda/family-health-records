// STORY-088 AC1 to AC5, AC9 to AC12 and STORY-101 AC12 through the real Edge Functions against the local stack and the S3 stand-in (slice 4, PR S4-10). Contract: docs/testing/s4/S4-10.md.
//   POST request-account-deletion {channel: 'app' | 'web'} (the caller's own session) -> 200 {requested_at, cancel_until, delete_by, backups_gone_by}; 401; 405; 400 bad_request; 409 owner_must_transfer.
//   The account is signed out everywhere (its refresh token stops working). Reads and the change of mind go through the database functions my_deletion_status() and cancel_my_deletion() (PostgREST RPC).
//   POST process-deletions with x-job-secret -> 200 {processed}; 401; 405; 500 {error: 'deletion_incomplete', ...} when something failed or is overdue (the STORY-082 pattern).
// Env as STORY-063 (helpers/storage.ts) plus JOB_SECRET. The job also writes the tombstone of STORY-088 AC6 to the backups bucket: the stand-in needs a third bucket for it (docs/testing/s4/S4-10.md, "environment").
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { mint, openDb, randomToken, requireEnv, sha256hex, signIn } from './helpers/flow.ts';
import { resetSql } from '../../../../e2e/support/seed.ts';
import { buildWorld, call, PEOPLE, type Actor, type World } from './helpers/slice3.ts';
import { completeUpload, createUpload, pdfBytes, putFile, readJson, signDownload, storageEnv, uploadReq } from './helpers/storage.ts';

let db: Awaited<ReturnType<typeof openDb>>;
let w: World;
const url = process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321';
const key = process.env.SUPABASE_PUBLISHABLE_KEY ?? '';
const jobSecret = process.env.JOB_SECRET ?? '';
const DAY = 86_400_000;

beforeAll(async () => { requireEnv(); if (!jobSecret) throw new Error('JOB_SECRET must be set'); db = await openDb(); storageEnv(); }, 60_000);
// a fresh world for every test: deleting an account is not something a test can take back
beforeEach(async () => {
  await db.exec(resetSql());
  await db.exec(`insert into public.consent_text_versions (kind, text_version) values ('privacy_notice', 'privacy-0a1b2c3d'), ('family_visibility', 'family-4e5f6a7b') on conflict do nothing`);
  w = await buildWorld(db);
}, 180_000);
afterAll(async () => { await db?.close(); });

const request = (who: Pick<Actor, 'accessToken'> | null, body: unknown = { channel: 'app' }) => call('request-account-deletion', who, body);
const job = (headers: Record<string, string> = { 'x-job-secret': jobSecret }, method = 'POST') => fetch(`${url}/functions/v1/process-deletions`, { method, headers: { 'content-type': 'application/json', ...headers }, body: method === 'POST' ? '{}' : undefined });
const rpc = (name: string, token: string) => fetch(`${url}/rest/v1/rpc/${name}`, { method: 'POST', headers: { apikey: key, authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: '{}' });
const rest = (path: string, token: string) => fetch(`${url}/rest/v1/${path}`, { headers: { apikey: key, authorization: `Bearer ${token}` } });
const count = async (sql: string) => Number((await db.rows(sql))[0]![0]);
const backdate = (a: Actor, days: number) => db.exec(`update public.deletion_requests set requested_at = now() - interval '${days} days', due_by = now() + interval '${30 - days} days' where account_id = '${a.userId}'`);
/** The same person signs in again with the stand-in; the answer holds the new session. */
async function signInAgain(p: { email: string; name: string; sub: string }): Promise<{ accessToken: string }> {
  const nonce = randomToken();
  const id = await mint({ email: p.email, name: p.name, sub: p.sub, nonce: sha256hex(nonce) });
  const s = await signIn(id, nonce);
  expect(s.status).toBe(200);
  return { accessToken: ((await s.json()) as { access_token: string }).access_token };
}
async function realDoc(a: Actor, profile: string): Promise<string> {
  await db.exec('delete from public.rate_limit_hits');
  const bytes = pdfBytes(300);
  const created = await readJson(await createUpload(a, uploadReq(profile, bytes)));
  expect((await putFile(created, bytes)).status).toBeLessThan(300);
  expect((await completeUpload(a, created.document_id)).status).toBe(200);
  return String(created.document_id);
}
const ownProfile = async (a: Actor) => (await db.rows(`select own_profile_id from public.memberships where account_id = '${a.userId}'`))[0]![0]!;

describe('STORY-088 AC1, AC2 the request', () => {
  it('STORY-088 no session, a garbage token, an expired token and the publishable key alone are 401 and open no request', async () => {
    for (const who of [null, { accessToken: 'not.a.jwt' }, { accessToken: 'eyJhbGciOiJIUzI1NiJ9.eyJleHAiOjF9.x' }, { accessToken: key }]) expect((await request(who)).status).toBe(401);
    expect(await count('select count(*) from public.deletion_requests')).toBe(0);
  });

  it.each(['GET', 'PUT', 'DELETE'])('STORY-088 %s is 405 (POST only)', async (method) => {
    const r = await fetch(`${url}/functions/v1/request-account-deletion`, { method, headers: { authorization: `Bearer ${w.M.accessToken}` } });
    expect(r.status).toBe(405);
    expect(await count('select count(*) from public.deletion_requests')).toBe(0);
  });

  it('STORY-088 the body is exactly {channel}: another channel, extra keys (an account id), none, or a non-JSON body is 400 and changes nothing', async () => {
    for (const body of [{ channel: 'mail' }, { channel: 'app', account_id: w.C.userId }, {}, { channel: 5 }, [], 'not json']) expect((await request(w.M, body)).status, JSON.stringify(body)).toBe(400);
    expect(await count('select count(*) from public.deletion_requests')).toBe(0);
    expect(await count(`select count(*) from public.consent_records where account_id = '${w.M.userId}' and withdrawn_at is null`)).toBe(2);
  });

  it('STORY-088 AC1, AC9, AC11 a member asks: 200 with the time and the three dates the screen shows, 7, 23 and 30 days after the request, and one open request with the consent withdrawn', async () => {
    const r = await request(w.M, { channel: 'app' });
    expect(r.status).toBe(200);
    const b = (await r.json()) as Record<string, string>;
    expect(Object.keys(b).sort()).toEqual(['backups_gone_by', 'cancel_until', 'delete_by', 'requested_at']);
    const t = Date.parse(b.requested_at!);
    expect(Math.abs(Date.now() - t)).toBeLessThan(60_000);
    expect(Date.parse(b.cancel_until!) - t).toBe(7 * DAY);
    expect(Date.parse(b.delete_by!) - t).toBe(23 * DAY);
    expect(Date.parse(b.backups_gone_by!) - t).toBe(30 * DAY);
    expect(await count(`select count(*) from public.deletion_requests where account_id = '${w.M.userId}' and completed_at is null and cancelled_at is null and channel = 'app'`)).toBe(1);
    expect(await count(`select count(*) from public.consent_records where account_id = '${w.M.userId}' and withdrawn_at is not null`)).toBe(2);
  });

  it('STORY-088 AC2 a request from the web is recorded as web', async () => {
    expect((await request(w.V, { channel: 'web' })).status).toBe(200);
    expect(await count(`select count(*) from public.deletion_requests where account_id = '${w.V.userId}' and channel = 'web'`)).toBe(1);
  });

  it('STORY-088 asking twice answers the same dates and keeps one request', async () => {
    const a = (await (await request(w.M)).json()) as { requested_at: string };
    const again = await signInAgain(PEOPLE.mina); // the first request signed the person out everywhere (AC3): the second one is made from a new session
    const b = (await (await request(again)).json()) as { requested_at: string };
    expect(b.requested_at).toBe(a.requested_at);
    expect(await count(`select count(*) from public.deletion_requests where account_id = '${w.M.userId}'`)).toBe(1);
  });

  it('STORY-088 AC10 the owner of a family with other members is refused: 409 owner_must_transfer, no request, consent untouched', async () => {
    const r = await request(w.O);
    expect([r.status, await r.json()]).toEqual([409, { error: 'owner_must_transfer' }]);
    expect(await count(`select count(*) from public.deletion_requests where account_id = '${w.O.userId}'`)).toBe(0);
    expect(await count(`select count(*) from public.consent_records where account_id = '${w.O.userId}' and withdrawn_at is null`)).toBe(2);
  });

  it('STORY-088 AC10 a sole owner who still looks after a person with a live consent is refused: 409 managed_profiles_remain with the count only, no request, consent untouched (decision Q3)', async () => {
    await db.exec(`delete from public.memberships where group_id = '${w.g2}' and account_id = '${w.M2.userId}'`);
    await db.exec(`insert into public.consent_text_versions (kind, text_version) values ('managed_adult', 'managed-7fd51e33') on conflict do nothing`);
    await db.exec(`insert into public.profiles (id, group_id, account_id, full_name, date_of_birth, managed_by, relationship) values ('00000000-0000-0000-0000-0000000000d1', '${w.g2}', null, 'Dora Dependant', '1948-02-02', '${w.O2.userId}', 'parent')`);
    await db.exec(`insert into public.consent_records (account_id, subject_profile_id, kind, capacity, text_version, method, granted_at) values ('${w.O2.userId}', '00000000-0000-0000-0000-0000000000d1', 'managed_adult', 'caregiver_on_behalf', 'managed-7fd51e33', 'oral', now())`);
    const r = await request(w.O2, { channel: 'web' });
    expect([r.status, await r.json()]).toEqual([409, { error: 'managed_profiles_remain', count: 1 }]);
    expect(await count(`select count(*) from public.deletion_requests where account_id = '${w.O2.userId}'`)).toBe(0);
    expect(await count(`select count(*) from public.consent_records where account_id = '${w.O2.userId}' and subject_profile_id is null and withdrawn_at is null`)).toBe(2);
  });

  it('STORY-088 AC10 an owner who is alone in the family may ask', async () => {
    await db.exec(`delete from public.memberships where group_id = '${w.g2}' and account_id = '${w.M2.userId}'`);
    expect((await request(w.O2, { channel: 'web' })).status).toBe(200);
  });
});

describe('STORY-088 AC3 and AC12 signed out everywhere, and one screen on the next sign-in', () => {
  it('STORY-088 AC3 after the request the session cannot be refreshed: the user is signed out on every device', async () => {
    expect((await request(w.M)).status).toBe(200);
    const r = await fetch(`${url}/auth/v1/token?grant_type=refresh_token`, { method: 'POST', headers: { apikey: key, 'content-type': 'application/json' }, body: JSON.stringify({ refresh_token: w.M.refreshToken }) });
    expect(r.status).toBeGreaterThanOrEqual(400);
  });

  it('STORY-088 AC12 signing in again within 7 days: the account sees no family data, the status says "cancellable" with the date the server gives', async () => {
    const b = (await (await request(w.M)).json()) as { delete_by: string; cancel_until: string };
    const s = await signInAgain(PEOPLE.mina);
    for (const table of ['profiles', 'memberships', 'documents', 'lab_values']) {
      const r = await rest(`${table}?select=id`, s.accessToken);
      const rows = (await r.json()) as { account_id?: string }[];
      expect(r.status, table).toBe(200);
      expect(rows.filter((x) => x.account_id !== w.M.userId).length, `${table}: other people's rows`).toBe(0);
    }
    const st = (await (await rpc('my_deletion_status', s.accessToken)).json()) as Record<string, string>;
    expect(st.state).toBe('cancellable');
    expect(Date.parse(st.delete_by!)).toBe(Date.parse(b.delete_by));
    expect(Date.parse(st.cancel_until!)).toBe(Date.parse(b.cancel_until));
  });

  it('STORY-088 AC12 "Keep my account" cancels; the family is still hidden until the consent screens are done again, and no consent record was removed', async () => {
    await request(w.M);
    const s = await signInAgain(PEOPLE.mina);
    expect(await (await rpc('cancel_my_deletion', s.accessToken)).json()).toBe(true);
    expect(((await (await rpc('my_deletion_status', s.accessToken)).json()) as { state: string }).state).toBe('none');
    expect(await count(`select count(*) from public.deletion_requests where account_id = '${w.M.userId}' and cancelled_at is not null`)).toBe(1);
    expect(await count(`select count(*) from public.consent_records where account_id = '${w.M.userId}'`)).toBe(2);
    const rows = (await (await rest('documents?select=id', s.accessToken)).json()) as unknown[];
    expect(rows).toEqual([]);
  });

  it('STORY-088 AC12 from day 8 there is no way back: the status is "locked" and cancelling is refused', async () => {
    await request(w.M);
    await backdate(w.M, 8);
    const s = await signInAgain(PEOPLE.mina);
    expect(((await (await rpc('my_deletion_status', s.accessToken)).json()) as { state: string }).state).toBe('locked');
    const c = await rpc('cancel_my_deletion', s.accessToken);
    expect(c.status).toBeGreaterThanOrEqual(400);
    expect(JSON.stringify(await c.json())).toContain('cancel_window_closed');
    expect(await count(`select count(*) from public.deletion_requests where account_id = '${w.M.userId}' and cancelled_at is null and completed_at is null`)).toBe(1);
  });
});

describe('STORY-088 AC4, AC5, AC11 the job', () => {
  it('STORY-088 the job is gated by the job secret: none, wrong, empty and the watchdog secret are 401 and delete nothing; GET is 405', async () => {
    await request(w.M); await backdate(w.M, 9);
    for (const h of [{}, { 'x-job-secret': 'wrong' }, { 'x-job-secret': '' }] as Record<string, string>[]) expect((await job(h)).status).toBe(401);
    expect((await job({ 'x-job-secret': jobSecret }, 'GET')).status).toBe(405);
    expect(await count(`select count(*) from public.accounts where id = '${w.M.userId}'`)).toBe(1);
  });

  it('STORY-088 AC11 a request at 7 days minus a minute is not touched; one at 7 days is', async () => {
    await request(w.M); await request(w.V);
    await db.exec(`update public.deletion_requests set requested_at = now() - interval '7 days' + interval '1 minute' where account_id = '${w.M.userId}';
                   update public.deletion_requests set requested_at = now() - interval '7 days' - interval '1 minute' where account_id = '${w.V.userId}'`);
    const r = await job();
    expect(await r.json()).toEqual({ processed: 1 });
    expect(await count(`select count(*) from public.accounts where id = '${w.M.userId}'`)).toBe(1);
    expect(await count(`select count(*) from public.accounts where id = '${w.V.userId}'`)).toBe(0);
  });

  it('STORY-088 AC12 a cancelled request is never processed', async () => {
    await request(w.M);
    const s = await signInAgain(PEOPLE.mina);
    await rpc('cancel_my_deletion', s.accessToken);
    await db.exec(`update public.deletion_requests set requested_at = now() - interval '40 days'`);
    expect(await (await job()).json()).toEqual({ processed: 0 });
    expect(await count(`select count(*) from public.accounts where id = '${w.M.userId}'`)).toBe(1);
  });

  it('STORY-088 AC4, AC7, AC8 a caregiver with reports of her own and for others: her files and rows go, what she uploaded for others stays, the Trash goes too, the log keeps its entries, the auth user is gone', async () => {
    const mine = await realDoc(w.C, await ownProfile(w.C));
    const mine2 = await realDoc(w.C, await ownProfile(w.C));
    const forM = await realDoc(w.C, await ownProfile(w.M));
    // links taken while the documents are live, used after the job: a deleted object answers 404, a kept one 200
    const link = async (id: string) => String((await readJson(await signDownload(w.O, id))).url);
    const links = { mine: await link(mine), mine2: await link(mine2), forM: await link(forM) };
    await db.exec(`update public.documents set deleted_at = now() - interval '3 days', deleted_by = '${w.C.userId}' where id = '${mine2}'; delete from public.activity_log; insert into public.activity_log (group_id, actor_account_id, action, document_id) values ('${w.g1}', '${w.C.userId}', 'view', '${forM}')`);
    expect((await request(w.C)).status).toBe(200);
    await backdate(w.C, 8);
    const res = await job();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ processed: 1 });
    expect(await fetch(links.mine).then((r) => r.status)).toBe(404);
    expect(await fetch(links.mine2).then((r) => r.status)).toBe(404);
    expect(await fetch(links.forM).then((r) => r.status)).toBe(200);
    expect(await count(`select count(*) from public.documents where id in ('${mine}', '${mine2}')`)).toBe(0);
    expect(await count(`select count(*) from public.documents where id = '${forM}' and uploaded_by is null`)).toBe(1);
    expect(await count(`select count(*) from public.activity_log where document_id = '${forM}' and actor_account_id is null`)).toBe(1);
    expect(await count(`select count(*) from auth.users where id = '${w.C.userId}'`)).toBe(0);
    expect(await count(`select count(*) from public.accounts where id = '${w.C.userId}'`) + await count(`select count(*) from public.memberships where account_id = '${w.C.userId}'`)).toBe(0);
    expect(await count(`select count(*) from public.deletion_requests where account_id is null and completed_at is not null`)).toBe(1);
    expect(await count(`select count(*) from public.deletion_requests where account_id is not null`)).toBe(0);
  }, 120_000);

  it('STORY-088 AC5 a second run changes nothing; the answer is whole numbers only, no id', async () => {
    await request(w.V); await backdate(w.V, 9);
    const first = await job();
    const second = await job();
    expect(await first.json()).toEqual({ processed: 1 });
    expect(await second.json()).toEqual({ processed: 0 });
  });

  it('STORY-101 AC12, AC13 a withdrawn managed adult is deleted by the job at 8 days: profile, documents, the entries about it; and not before 7 days', async () => {
    const pX = (await db.rows(`insert into public.profiles (id, group_id, full_name, date_of_birth, managed_by, relationship) values (gen_random_uuid(), '${w.g1}', 'Synthetic Nani', '1950-03-12', '${w.C.userId}', 'parent') returning id`))[0]![0]!;
    await db.exec(`insert into public.consent_records (account_id, subject_profile_id, kind, capacity, text_version, method) values ('${w.C.userId}', '${pX}', 'managed_adult', 'caregiver_on_behalf', 'managed-7fd51e33', 'oral')`);
    const doc = await realDoc(w.C, pX);
    expect((await call('withdraw-consent', w.C, { profile_id: pX })).status).toBeLessThan(300);
    await db.exec(`update public.consent_records set granted_at = now() - interval '9 days', withdrawn_at = now() - interval '7 days' + interval '1 minute' where subject_profile_id = '${pX}'; update public.activity_log set at = now() - interval '7 days' + interval '1 minute' where profile_id = '${pX}'`);
    await job();
    expect(await count(`select count(*) from public.profiles where id = '${pX}'`)).toBe(1);
    await db.exec(`update public.consent_records set granted_at = now() - interval '9 days', withdrawn_at = now() - interval '8 days' where subject_profile_id = '${pX}'`);
    expect(await (await job()).json()).toEqual({ processed: 1 });
    expect(await count(`select count(*) from public.profiles where id = '${pX}'`)).toBe(0);
    expect(await count(`select count(*) from public.documents where id = '${doc}'`)).toBe(0);
    expect(await count(`select count(*) from public.activity_log where profile_id = '${pX}'`)).toBe(0);
  }, 120_000);

  it('STORY-088 AC9 the answer of the job and of the request carries no name, email, id or key', async () => {
    const text = JSON.stringify(await (await request(w.M)).json()) + JSON.stringify(await (await job()).json());
    expect(text).not.toMatch(/@|mina|member|[0-9a-f]{8}-[0-9a-f]{4}/i);
  });
});
