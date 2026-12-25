// STORY-064 AC1-AC5, AC10, AC11 and STORY-092 AC2, AC4-AC9 through the real Edge Functions and the real REST API (the child path of this function is the
// STORY-092 contract test, TRACEABILITY.md). docs/testing/SLICE3_ACCEPTANCE.md sections 3.6 and 5.
//   POST create-profile {group_id, full_name, date_of_birth, relationship, consent: {text_version, method, attested}}
//        -> 200 {profile_id, status: 'active' | 'waiting_for_approval'}   (waiting: a child added by a caregiver)
//   POST approve-child-profile {profile_id} -> 200 {ok: true};  POST decline-child-profile {profile_id} -> 200 {ok: true}
// Errors are {error: <code>}: 401 unauthorized, 403 forbidden, 404 not_found, 400 invalid_name | invalid_date | invalid_relationship | consent_missing |
// invalid_target | bad_request (a body that is not exactly the documented keys: no sex, no other field, at either level). The date is 'YYYY-MM-DD'.
// date_of_birth under 18 in Asia/Kolkata means the parental path (method button, a parental text version); 18 or over means the managed-adult path
// (method oral or signed_form, a managed_adult text version). Needs `supabase start`, `supabase functions serve` and the stand-in provider.
import { readFileSync } from 'node:fs';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { PUBLISHABLE_KEY, SUPABASE_URL, openDb, requireEnv } from './helpers/flow.ts';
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
afterEach(async () => { await db.exec(`delete from public.consent_records where subject_profile_id is not null; delete from public.profiles where account_id is null and managed_by is not null`); await restoreWorld(db, w); });

const isoYearsAgo = (years: number, extraDays = 0) => new Date(Date.now() + 330 * 60_000 - extraDays * 86_400_000).toISOString().replace(/^\d{4}/, (y) => String(Number(y) - years)).slice(0, 10);
const adultDob = '1948-08-08';
const childDob = isoYearsAgo(9);
const adultBody = (o: Record<string, unknown> = {}) => ({ group_id: w.g1, full_name: 'Ganga Grandma', date_of_birth: adultDob, relationship: 'grandparent', consent: { text_version: ADULT_TEXT, method: 'oral', attested: true }, ...o });
const childBody = (o: Record<string, unknown> = {}) => ({ group_id: w.g1, full_name: 'Kishan Kid', date_of_birth: childDob, relationship: 'child', consent: { text_version: PARENTAL_TEXT, method: 'button', attested: true }, ...o });
const create = (who: Parameters<typeof call>[1], body: unknown) => call('create-profile', who, body);
const counts = async () => (await db.rows(`select (select count(*) from public.profiles), (select count(*) from public.consent_records)`))[0]!.join(',');
const rest = (path: string, who: { accessToken: string }) => fetch(`${SUPABASE_URL}/rest/v1/${path}`, { headers: { apikey: PUBLISHABLE_KEY, authorization: `Bearer ${who.accessToken}` } });

describe('STORY-064 managed adult (AC1-AC5, AC10)', () => {
  it('STORY-064 AC1 the owner adds an adult: one call creates the profile and its consent record', async () => {
    const res = await create(w.O, adultBody());
    expect(res.status).toBe(200);
    const body = (await res.json()) as { profile_id: string; status: string };
    expect(Object.keys(body).sort()).toEqual(['profile_id', 'status']);
    expect(body.status).toBe('active');
    expect(await db.rows(`select account_id is null, managed_by, relationship, full_name, date_of_birth::text, group_id from public.profiles where id = '${body.profile_id}'`)).toEqual([['true', w.O.userId, 'grandparent', 'Ganga Grandma', adultDob, w.g1]]);
    expect(await db.rows(`select kind, capacity, account_id, method, text_version, withdrawn_at is null, evidence_document_id is null from public.consent_records where subject_profile_id = '${body.profile_id}'`)).toEqual([['managed_adult', 'caregiver_on_behalf', w.O.userId, 'oral', ADULT_TEXT, 'true', 'true']]);
    expect(await db.rows(`select count(*) from public.activity_log where action not in ('join', 'handover')`)).toEqual([['0']]); // buildWorld's own join entries are there
  });

  it('STORY-064 AC1 signed_form is accepted too', async () => {
    const res = await create(w.O, adultBody({ consent: { text_version: ADULT_TEXT, method: 'signed_form', attested: true } }));
    expect(res.status).toBe(200);
  });

  it('STORY-064 AC2 a caregiver can add; a member and a viewer get 403 forbidden and nothing is written', async () => {
    expect((await create(w.C, adultBody())).status).toBe(200);
    const before = await counts();
    for (const who of [w.M, w.V]) {
      const res = await create(who, adultBody({ full_name: 'Denied Person' }));
      expect(res.status, who.name).toBe(403);
      expect(await res.json()).toEqual({ error: 'forbidden' });
      const child = await create(who, childBody({ full_name: 'Denied Kid' }));
      expect(child.status, `${who.name} child`).toBe(403);
    }
    expect(await counts()).toBe(before);
  });

  it('STORY-064 AC3 a user from another group gets 404 and nothing is written, in both directions', async () => {
    const before = await counts();
    for (const [who, group] of [[w.O2, w.g1], [w.M2, w.g1], [w.O, w.g2], [w.C, w.g2]] as const) {
      const res = await create(who, adultBody({ group_id: group }));
      expect(res.status, `${who.name} into ${group === w.g1 ? 'G1' : 'G2'}`).toBe(404);
      expect(await res.json()).toEqual({ error: 'not_found' });
    }
    expect(await counts()).toBe(before);
  });

  it('STORY-064 AC4 a button, a missing method, an unpublished or wrong-kind text version is consent_missing, and neither profile nor consent exists', async () => {
    const before = await counts();
    const bad: unknown[] = [
      { text_version: ADULT_TEXT, method: 'button', attested: true }, { text_version: ADULT_TEXT, attested: true }, { text_version: 'managed-ffffffff', method: 'oral', attested: true },
      { text_version: PARENTAL_TEXT, method: 'oral', attested: true }, { method: 'oral', attested: true }, { text_version: ADULT_TEXT, method: 'telepathy', attested: true },
    ];
    for (const consent of bad) {
      const res = await create(w.O, adultBody({ consent }));
      expect(res.status, JSON.stringify(consent)).toBe(400);
      expect(await res.json(), JSON.stringify(consent)).toEqual({ error: 'consent_missing' });
    }
    expect(await counts()).toBe(before);
  });

  it('STORY-064 AC5 without the capacity and agreement confirmation nothing is saved', async () => {
    const before = await counts();
    for (const attested of [false, undefined, null]) {
      const res = await create(w.O, adultBody({ consent: { text_version: ADULT_TEXT, method: 'oral', attested } }));
      expect(res.status, String(attested)).toBe(400);
      expect(await res.json()).toEqual({ error: 'consent_missing' });
    }
    expect(await counts()).toBe(before);
  });

  it('STORY-064 AC10 the request carries only name, date of birth, relationship and the consent fields: any other field is refused and nothing is written', async () => {
    const before = await counts();
    const bodies: unknown[] = [
      adultBody({ sex: 'F' }), adultBody({ blood_group: 'O+' }), adultBody({ account_id: w.M.userId }), adultBody({ managed_by: w.M.userId }), adultBody({ approved_at: '2026-01-01T00:00:00Z' }),
      adultBody({ consent: { text_version: ADULT_TEXT, method: 'oral', attested: true, granted_at: '2020-01-01T00:00:00Z' } }),
      adultBody({ consent: { text_version: ADULT_TEXT, method: 'oral', attested: true, capacity: 'self' } }), { ...adultBody(), consent: undefined }, 'not json', [],
    ];
    for (const b of bodies) {
      const res = await create(w.O, b);
      expect(res.status, JSON.stringify(b)?.slice(0, 80)).toBe(400);
      expect(await res.json()).toEqual({ error: 'bad_request' });
    }
    expect(await counts()).toBe(before);
  });

  it('STORY-064 AC9 a missing or bad name, date or relationship is a plain 400 code', async () => {
    const cases: Array<[Record<string, unknown>, string]> = [
      [{ full_name: '' }, 'invalid_name'], [{ full_name: 'x'.repeat(201) }, 'invalid_name'],
      [{ date_of_birth: undefined }, 'bad_request'], [{ date_of_birth: '2999-01-01' }, 'invalid_date'], [{ date_of_birth: '1990-02-31' }, 'invalid_date'], [{ date_of_birth: '' }, 'invalid_date'],
      [{ relationship: 'cousin' }, 'invalid_relationship'], [{ relationship: '' }, 'invalid_relationship'],
    ];
    const before = await counts();
    for (const [o, code] of cases) {
      const res = await create(w.O, adultBody(o));
      expect(res.status, JSON.stringify(o)).toBe(400);
      expect(await res.json(), JSON.stringify(o)).toEqual({ error: code });
    }
    expect(await counts()).toBe(before);
  });

  it('STORY-064 no, garbage or publishable-key-only bearer is 401', async () => {
    for (const who of [null, { accessToken: 'garbage' }, { accessToken: PUBLISHABLE_KEY }]) {
      const res = await create(who, adultBody());
      expect(res.status).toBe(401);
      expect(await res.json()).toEqual({ error: 'unauthorized' });
    }
  });

  it('STORY-064 AC6 through the REST API: members read a managed adult while the consent is live, and not after it is withdrawn; its creator and the owner always do', async () => {
    const made = (await (await create(w.C, adultBody())).json()) as { profile_id: string };
    const readable = async (who: { accessToken: string }) => ((await (await rest(`profiles?id=eq.${made.profile_id}&select=id`, who)).json()) as unknown[]).length;
    expect([await readable(w.M), await readable(w.V), await readable(w.O), await readable(w.C), await readable(w.O2)]).toEqual([1, 1, 1, 1, 0]);
    await db.exec(`update public.consent_records set withdrawn_at = now() where subject_profile_id = '${made.profile_id}'`);
    expect([await readable(w.M), await readable(w.V), await readable(w.O), await readable(w.C)]).toEqual([0, 0, 1, 1]);
  });
});

describe('STORY-092 child profile (contract)', () => {
  it('STORY-092 AC2 AC7 the owner adds a child: parental record, approved at once, readable by every member', async () => {
    const res = await create(w.O, childBody());
    expect(res.status).toBe(200);
    const body = (await res.json()) as { profile_id: string; status: string };
    expect(body.status).toBe('active');
    expect(await db.rows(`select kind, capacity, account_id, method, text_version, evidence_document_id is null from public.consent_records where subject_profile_id = '${body.profile_id}'`)).toEqual([['parental', 'parent', w.O.userId, 'button', PARENTAL_TEXT, 'true']]);
    expect(await db.rows(`select approved_at is not null, approved_by from public.profiles where id = '${body.profile_id}'`)).toEqual([['true', w.O.userId]]);
    const seen = (await (await rest(`profiles?id=eq.${body.profile_id}&select=id`, w.V)).json()) as unknown[];
    expect(seen).toHaveLength(1);
    expect(await db.rows(`select count(*) from public.accounts where display_name = 'Kishan Kid'`)).toEqual([['0']]);
  });

  it('STORY-092 AC1 AC6 the parental step is decided by the date of birth: an adult date with the parental text, a child date with the adult text, or the wrong method are refused', async () => {
    const before = await counts();
    for (const [o, name] of [
      [{ consent: { text_version: ADULT_TEXT, method: 'oral', attested: true } }, 'child with the adult path'],
      [{ consent: { text_version: PARENTAL_TEXT, method: 'oral', attested: true } }, 'child with oral'],
      [{ consent: { text_version: PARENTAL_TEXT, method: 'signed_form', attested: true } }, 'child with signed_form'],
      [{ consent: { text_version: PARENTAL_TEXT, method: 'button', attested: false } }, 'child not attested'],
      [{ date_of_birth: adultDob, consent: { text_version: PARENTAL_TEXT, method: 'button', attested: true } }, 'adult with the parental path'],
    ] as Array<[Record<string, unknown>, string]>) {
      const res = await create(w.O, childBody(o));
      expect(res.status, name).toBe(400);
      expect(await res.json(), name).toEqual({ error: 'consent_missing' });
    }
    expect(await counts()).toBe(before);
  });

  it('STORY-092 AC4 a request without a date of birth is refused', async () => {
    const { date_of_birth: _omit, ...rest2 } = childBody();
    void _omit;
    const res = await create(w.O, rest2);
    expect(res.status).toBe(400);
  });

  it('STORY-092 AC7 a child added by a caregiver waits: only the creator and the owner can read it, until the owner approves', async () => {
    const res = await create(w.C, childBody());
    const made = (await res.json()) as { profile_id: string; status: string };
    expect(made.status).toBe('waiting_for_approval');
    const readable = async (who: { accessToken: string }) => ((await (await rest(`profiles?id=eq.${made.profile_id}&select=id`, who)).json()) as unknown[]).length;
    expect([await readable(w.C), await readable(w.O), await readable(w.M), await readable(w.V), await readable(w.O2)]).toEqual([1, 1, 0, 0, 0]);
    const ok = await call('approve-child-profile', w.O, { profile_id: made.profile_id });
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ ok: true });
    expect([await readable(w.M), await readable(w.V)]).toEqual([1, 1]);
    expect(await db.rows(`select approved_by from public.profiles where id = '${made.profile_id}'`)).toEqual([[w.O.userId]]);
  });

  it('STORY-092 AC8 a caregiver, member or viewer cannot approve (403); the owner of another family gets 404; nothing changes', async () => {
    const made = (await (await create(w.C, childBody())).json()) as { profile_id: string };
    for (const who of [w.C, w.M, w.V]) {
      const res = await call('approve-child-profile', who, { profile_id: made.profile_id });
      expect(res.status, who.name).toBe(403);
      expect(await res.json()).toEqual({ error: 'forbidden' });
    }
    for (const who of [w.O2, w.M2]) {
      const res = await call('approve-child-profile', who, { profile_id: made.profile_id });
      expect(res.status, who.name).toBe(404);
      expect(await res.json()).toEqual({ error: 'not_found' });
    }
    expect(await db.rows(`select approved_at is null from public.profiles where id = '${made.profile_id}'`)).toEqual([['true']]);
    expect((await call('approve-child-profile', w.O, { profile_id: made.profile_id, extra: 1 })).status).toBe(400);
    expect((await call('approve-child-profile', w.O, { profile_id: 'nope' })).status).toBe(400);
  });

  it('STORY-092 AC9 the owner declines a waiting child: the profile and its consent record are gone and nothing about the child is kept', async () => {
    const made = (await (await create(w.C, childBody({ full_name: 'Gone Kid' }))).json()) as { profile_id: string };
    const tablesBefore = (await db.rows(`select relname, (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from public.%I', relname), false, true, '')))[1]::text from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' order by 1`)).map((r) => r.join('='));
    for (const who of [w.C, w.M, w.V]) expect((await call('decline-child-profile', who, { profile_id: made.profile_id })).status, who.name).toBe(403);
    expect((await call('decline-child-profile', w.O2, { profile_id: made.profile_id })).status).toBe(404);
    const res = await call('decline-child-profile', w.O, { profile_id: made.profile_id });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(await db.rows(`select count(*) from public.profiles where id = '${made.profile_id}'`)).toEqual([['0']]);
    expect(await db.rows(`select count(*) from public.consent_records where subject_profile_id = '${made.profile_id}' or (kind = 'parental' and subject_profile_id is null)`)).toEqual([['0']]);
    const tablesAfter = (await db.rows(`select relname, (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from public.%I', relname), false, true, '')))[1]::text from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' order by 1`)).map((r) => r.join('='));
    const changed = tablesAfter.filter((x, i) => x !== tablesBefore[i]).map((x) => x.split('=')[0]);
    expect(changed.sort()).toEqual(['consent_records', 'profiles']);
    expect(await db.rows(`select count(*) from public.profiles where full_name = 'Gone Kid'`)).toEqual([['0']]);
    expect((await call('decline-child-profile', w.O, { profile_id: made.profile_id })).status).toBe(404);
  });
});

describe('STORY-064 AC11 / compliance logs', () => {
  it('STORY-064 AC11 no name, date of birth, relationship, text version or token appears in the function logs', async () => {
    const logFile = process.env.FUNCTIONS_LOG_FILE;
    if (!logFile) throw new Error('FUNCTIONS_LOG_FILE must name the file the functions server output is written to');
    const startAt = readFileSync(logFile, 'utf8').length;
    const a = await create(w.O, adultBody({ full_name: 'Logcheck Lakshmi', date_of_birth: '1941-02-03' }));
    const k = (await (await create(w.C, childBody({ full_name: 'Logcheck Kid', date_of_birth: childDob }))).json()) as { profile_id: string };
    await create(w.M, adultBody({ full_name: 'Logcheck Denied' }));
    await create(w.O, adultBody({ full_name: 'Logcheck Bad', sex: 'F' }));
    await call('approve-child-profile', w.O, { profile_id: k.profile_id });
    await call('decline-child-profile', w.O, { profile_id: k.profile_id });
    expect(a.status).toBe(200);
    await new Promise((r) => setTimeout(r, 1500));
    const text = readFileSync(logFile, 'utf8').slice(startAt);
    expect(text.length, 'the functions produced no log output: is FUNCTIONS_LOG_FILE the right file?').toBeGreaterThan(0);
    for (const secret of ['Logcheck', '1941-02-03', childDob, 'grandparent', ADULT_TEXT, PARENTAL_TEXT, k.profile_id, w.O.accessToken, w.C.accessToken, w.O.email, w.C.email]) expect(text.includes(secret), `${secret.slice(0, 12)} found in function logs`).toBe(false);
  });
});
