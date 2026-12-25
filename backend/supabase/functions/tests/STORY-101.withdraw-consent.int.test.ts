// STORY-101 AC1-AC5, AC8, AC9, AC10, AC14 through the real Edge Functions (docs/testing/SLICE4_ACCEPTANCE.md section S4-4).
//   POST withdraw-consent          {profile_id}                     -> 200 {undo_until, delete_by, backups_gone_by} (ISO dates the server computed: t + 7, 23, 30 days)
//   POST undo-consent-withdrawal   {profile_id, method, attested, text_version}-> 200 {ok: true}
//   errors, always {error: code}: 401 no or bad token, 400 bad_request, 404 not_found, 403 forbidden, 400 invalid_target, 400 consent_missing, 409 not_withdrawn, 409 undo_expired
// Needs `supabase start`, `supabase functions serve`, the stand-in provider and FUNCTIONS_LOG_FILE (CI job `functions`).
import { readFileSync } from 'node:fs';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { mint, openDb, prepare, preview, randomToken, redeem, requireEnv, sha256hex } from './helpers/flow.ts';
import { resetSql } from '../../../../e2e/support/seed.ts';
import { PEOPLE, addMember, buildWorld, call, confirmAdult, restoreWorld, type Actor, type World } from './helpers/slice3.ts';

let db: Awaited<ReturnType<typeof openDb>>;
let w: World;
let c2: Actor;
beforeAll(async () => {
  requireEnv(); db = await openDb(); await db.exec(resetSql()); w = await buildWorld(db);
  c2 = await addMember(db, { groupId: w.g1, owner: w.O }, { email: 'cara.second@example.test', name: 'Cara Second', sub: 'slice4-sub-cara' }, 'caregiver');
  await confirmAdult(db, c2);
}, 180_000);
afterAll(async () => { await db?.close(); });
afterEach(async () => {
  await db.exec(`delete from public.consent_records where subject_profile_id in (select id from public.profiles where full_name like 'Withdraw %'); delete from public.invites where claim_profile_id in (select id from public.profiles where full_name like 'Withdraw %'); delete from public.profiles where full_name like 'Withdraw %'`);
  await restoreWorld(db, w);
});

const DAY = 86_400_000;
const managedAdult = async (name = 'Withdraw Nani') => {
  const id = (await db.rows(`insert into public.profiles (group_id, full_name, date_of_birth, managed_by, relationship) values ('${w.g1}', '${name}', '1950-03-12', '${w.C.userId}', 'parent') returning id`))[0]![0]!;
  await db.exec(`insert into public.consent_records (account_id, subject_profile_id, kind, capacity, text_version, method) values ('${w.C.userId}', '${id}', 'managed_adult', 'caregiver_on_behalf', 'managed-7fd51e33', 'oral')`);
  return id;
};
const child = async (name = 'Withdraw Kid') => {
  const id = (await db.rows(`insert into public.profiles (group_id, full_name, date_of_birth, managed_by, relationship, approved_at, approved_by) values ('${w.g1}', '${name}', '2016-05-05', '${w.C.userId}', 'child', now(), '${w.O.userId}') returning id`))[0]![0]!;
  await db.exec(`insert into public.consent_records (account_id, subject_profile_id, kind, capacity, text_version, method) values ('${w.C.userId}', '${id}', 'parental', 'parent', 'parental-a8bb4b97', 'button')`);
  return id;
};
const withdraw = (who: Pick<Actor, 'accessToken'> | null, profile: unknown) => call('withdraw-consent', who, { profile_id: profile });
const undo = (who: Pick<Actor, 'accessToken'> | null, profile: unknown, method: unknown = 'oral', attested: unknown = true, version = 'managed-7fd51e33') => call('undo-consent-withdrawal', who, { profile_id: profile, method, attested, text_version: version });
const body = async (r: Response) => (await r.json()) as Record<string, string>;

describe('STORY-101 withdraw over the real API', () => {
  it('STORY-101 AC1 AC9 the owner withdraws a managed adult: 200 with the three dates the server computed, the record gets withdrawn_at, a repeat changes nothing', async () => {
    const x = await managedAdult();
    const res = await withdraw(w.O, x);
    expect(res.status).toBe(200);
    const b = await body(res);
    expect(Object.keys(b).sort()).toEqual(['backups_gone_by', 'delete_by', 'undo_until']);
    const t = new Date(String((await db.rows(`select withdrawn_at from public.consent_records where subject_profile_id = '${x}'`))[0]![0])).getTime();
    expect(Number.isNaN(t)).toBe(false);
    expect(Math.abs(Date.parse(b.undo_until!) - (t + 7 * DAY))).toBeLessThan(1000);
    expect(Math.abs(Date.parse(b.delete_by!) - (t + 23 * DAY))).toBeLessThan(1000);
    expect(Math.abs(Date.parse(b.backups_gone_by!) - (t + 30 * DAY))).toBeLessThan(1000);
    const again = await withdraw(w.C, x);
    expect(again.status).toBe(200);
    expect(await body(again)).toEqual(b);
    expect(await db.rows(`select count(*) from public.consent_records where subject_profile_id = '${x}' and withdrawn_at is not null`)).toEqual([['1']]);
  });

  it('STORY-101 AC1 AC2 the owner, a caregiver and a second caregiver may withdraw an adult\'s and a child\'s consent', async () => {
    for (const who of [w.O, w.C, c2]) {
      const x = await managedAdult(`Withdraw Adult ${who.name}`);
      expect((await withdraw(who, x)).status, `adult by ${who.name}`).toBe(200);
      const k = await child(`Withdraw Child ${who.name}`);
      expect((await withdraw(who, k)).status, `child by ${who.name}`).toBe(200);
    }
  });

  it('STORY-101 AC4 a member or viewer who recorded nothing gets 403, another family 404, no token 401, a bad id 400, and nothing changes', async () => {
    const x = await managedAdult();
    for (const who of [w.M, w.V]) {
      const res = await withdraw(who, x);
      expect(res.status, who.name).toBe(403);
      expect(await res.json()).toEqual({ error: 'forbidden' });
    }
    const other = await withdraw(w.O2, x);
    expect(other.status).toBe(404);
    expect(await other.json()).toEqual({ error: 'not_found' });
    expect((await withdraw(w.O, '00000000-0000-0000-0000-0000000000f9')).status).toBe(404);
    expect((await withdraw(null, x)).status).toBe(401);
    expect((await withdraw(w.O, 'not-a-uuid')).status).toBe(400);
    expect((await call('withdraw-consent', w.O, { profile_id: x, extra: 1 })).status).toBe(400);
    expect(await db.rows(`select count(*) from public.consent_records where subject_profile_id = '${x}' and withdrawn_at is not null`)).toEqual([['0']]);
    expect(await db.rows(`select count(*) from public.activity_log`)).toEqual([['0']]);
  });

  it('STORY-101 AC5 a profile with its own login is refused with 400 invalid_target, and so is a child still waiting for the owner', async () => {
    const own = await withdraw(w.O, (await db.rows(`select id from public.profiles where account_id = '${w.M.userId}'`))[0]![0]);
    expect(own.status).toBe(400);
    expect(await own.json()).toEqual({ error: 'invalid_target' });
    const waiting = (await db.rows(`insert into public.profiles (group_id, full_name, date_of_birth, managed_by, relationship) values ('${w.g1}', 'Withdraw Waiting', '2016-05-05', '${w.C.userId}', 'child') returning id`))[0]![0]!;
    await db.exec(`insert into public.consent_records (account_id, subject_profile_id, kind, capacity, text_version, method) values ('${w.C.userId}', '${waiting}', 'parental', 'parent', 'parental-a8bb4b97', 'button')`);
    expect((await withdraw(w.O, waiting)).status).toBe(400);
  });
});

describe('STORY-101 AC8 a handover invite stops working at once', () => {
  it('STORY-101 AC8 after the withdrawal prepare-invite and redeem-invite answer 400 invite_unusable, and the preview is gone', async () => {
    const x = await managedAdult();
    const email = 'withdraw-handover@example.test';
    const inv = await call('create-invite', w.O, { group_id: w.g1, role: 'member', confirmed_adult: true, claim_profile_id: x, handover_email: email });
    expect(inv.status).toBe(200);
    const token = ((await inv.json()) as { link: string }).link.split('#t=')[1]!;
    expect((await preview(token)).status, 'control: the invite previews before the withdrawal').toBe(200);
    expect((await withdraw(w.O, x)).status).toBe(200);
    expect((await preview(token)).status).toBe(400);
    const nonce = randomToken();
    const idToken = await mint({ email, name: 'Withdraw Person', sub: 'slice4-sub-withdraw-person', nonce: sha256hex(nonce) });
    const p = await prepare(token, idToken, nonce);
    expect(p.status).toBe(400);
    expect(await p.json()).toEqual({ error: 'invite_unusable' });
    const r = await redeem(w.V.accessToken, token);
    expect(r.status).toBe(400);
    expect(await r.json()).toEqual({ error: 'invite_unusable' });
    expect(await db.rows(`select count(*) from public.profiles where id = '${x}' and account_id is null`)).toEqual([['1']]);
  });
});

describe('STORY-101 AC10 undo over the real API', () => {
  it('STORY-101 AC10 the owner undoes within 7 days: 200, a fresh live record is written, the withdrawn one is kept, M can see the profile again', async () => {
    const x = await managedAdult();
    await withdraw(w.O, x);
    expect(await db.rows(`select count(*) from public.profiles where id = '${x}'`)).toEqual([['1']]);
    const res = await undo(w.O, x, 'signed_form', true);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(await db.rows(`select count(*), count(*) filter (where withdrawn_at is null) from public.consent_records where subject_profile_id = '${x}'`)).toEqual([['2', '1']]);
    expect(await db.rows(`select method, account_id from public.consent_records where subject_profile_id = '${x}' and withdrawn_at is null`)).toEqual([['signed_form', w.O.userId]]);
  });

  it('STORY-101 AC10 the profile\'s creator may undo; the second caregiver, a member, a viewer and another family may not (403, 403, 403, 404)', async () => {
    const x = await managedAdult();
    await withdraw(w.O, x);
    for (const [who, status] of [[c2, 403], [w.M, 403], [w.V, 403], [w.O2, 404]] as const) expect((await undo(who, x)).status, who.name).toBe(status);
    expect((await undo(w.C, x)).status).toBe(200);
  });

  it('STORY-101 AC10 refusals: not withdrawn 409, wrong method for the kind 400, no attestation 400, after 7 days 409 undo_expired; each changes nothing', async () => {
    const x = await managedAdult();
    expect(await (await undo(w.O, x)).json()).toEqual({ error: 'not_withdrawn' });
    await withdraw(w.O, x);
    expect((await undo(w.O, x, 'button', true)).status).toBe(400);
    expect(await (await undo(w.O, x, 'oral', false)).json()).toEqual({ error: 'consent_missing' });
    await db.exec(`update public.consent_records set withdrawn_at = now() - interval '8 days', granted_at = now() - interval '20 days' where subject_profile_id = '${x}'`);
    const late = await undo(w.O, x, 'oral', true);
    expect(late.status).toBe(409);
    expect(await late.json()).toEqual({ error: 'undo_expired' });
    expect(await db.rows(`select count(*) from public.consent_records where subject_profile_id = '${x}'`)).toEqual([['1']]);
  });

  it('STORY-101 AC11 a child\'s undo (button, attested) keeps the owner\'s earlier approval', async () => {
    const k = await child();
    const before = await db.rows(`select approved_at, approved_by from public.profiles where id = '${k}'`);
    await withdraw(w.O, k);
    expect((await undo(w.O, k, 'oral', true, 'parental-a8bb4b97')).status, 'the adult method is wrong for a child').toBe(400);
    expect((await undo(w.O, k, 'button', true, 'parental-a8bb4b97')).status).toBe(200);
    expect(await db.rows(`select approved_at, approved_by from public.profiles where id = '${k}'`)).toEqual(before);
  });
});

describe('STORY-101 AC14 the entries and the logs', () => {
  it('STORY-101 AC14 a withdrawal and an undo each write one ids-only entry, in order, and a repeat or a refusal writes none', async () => {
    const x = await managedAdult();
    await withdraw(w.M, x);
    await withdraw(w.O, x);
    await withdraw(w.O, x);
    await undo(w.O, x, 'oral', true);
    await undo(w.O, x, 'oral', true);
    const rows = await db.rows(`select action, actor_account_id, group_id, profile_id, (consent_record_id is not null), target_account_id, invite_id, document_id, old_role, new_role from public.activity_log order by at, id`);
    expect(rows).toEqual([
      ['consent_withdraw', w.O.userId, w.g1, x, 'true', '', '', '', '', ''],
      ['consent_undo', w.O.userId, w.g1, x, 'true', '', '', '', '', ''],
    ]);
    // the ids and times of the entries are random and can spell "1950"
    const text = JSON.stringify(await db.rows(`select * from public.activity_log`)).replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '').replace(/20[2-9]\d-\d\d-\d\d[T ]\d\d:\d\d:\d\d(\.\d+)?(Z|[+-]\d\d(:?\d\d)?)?/g, '');
    for (const secret of ['Withdraw Nani', '1950', 'parent', 'oral']) expect(text.includes(secret), secret).toBe(false);
  });

  it('STORY-101 AC14 after withdrawals, refusals and undos, no name, date of birth, relationship, email, token or account id is in the function logs', async () => {
    const logFile = process.env.FUNCTIONS_LOG_FILE;
    if (!logFile) throw new Error('FUNCTIONS_LOG_FILE must name the file the functions server output is written to');
    const startAt = readFileSync(logFile, 'utf8').length;
    const x = await managedAdult('Withdraw Logcheck');
    await withdraw(w.O, x); await withdraw(w.M, x); await withdraw(w.O2, x); await undo(w.O, x); await undo(w.O, x);
    await new Promise((r) => setTimeout(r, 1500));
    const text = readFileSync(logFile, 'utf8').slice(startAt);
    expect(text.length, 'the functions produced no log output: is FUNCTIONS_LOG_FILE the right file?').toBeGreaterThan(0);
    for (const a of [w.O, w.M, w.O2]) for (const secret of [a.email, a.userId, a.accessToken]) expect(text.includes(secret), `a value of ${a.name} found in function logs`).toBe(false);
    for (const secret of ['Withdraw Logcheck', 'Logcheck', '1950-03-12', '12/03/1950', 'parent', PEOPLE.owner.email]) expect(text.includes(secret), `${secret} found in function logs`).toBe(false);
  });
});
