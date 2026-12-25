// STORY-101 AC12 and STORY-088 (security review of #62, L-62-2): the purge of a withdrawn person and the undo of that withdrawal can reach the 7-day boundary at the same moment. pgTAP drives one
// session, so this test opens separate database connections and makes them meet on the profile row. The rule (the profile row is locked FIRST by both functions, then the state is read):
//   either the undo wins: it reports success, the profile and its live consent are there, and the purge reports false;
//   or the purge wins: it reports true, the profile and everything about it are gone, and the undo fails (it never reports success for a person who was deleted).
// Never both, never neither. The test holds the profile row with a third connection, queues the two calls behind it in a chosen order (it waits until the database reports them as waiting, no sleeps
// as the proof), releases the row, and looks at the outcome. Needs only the database (SUPABASE_DB_URL, default the local stack). Synthetic data, committed, removed at the end.
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const URL = process.env.SUPABASE_DB_URL ?? 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const WITHDRAWN_AT = '2026-12-01 10:00:00+00';
const UNDO_NOW = '2026-12-08 09:59:59+00'; // still inside the 7 days
const PURGE_NOW = '2026-12-08 10:00:00+00'; // the purge is due
const connect = async () => { const c = new pg.Client({ connectionString: URL }); await c.connect(); return c; };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

let admin: pg.Client;
const ids = { owner: randomUUID(), group: randomUUID(), ownerProfile: randomUUID() };
let seq = 0;

async function newPerson(): Promise<string> {
  const p = randomUUID(); seq++;
  await admin.query(`insert into public.profiles (id, group_id, account_id, full_name, date_of_birth, managed_by, relationship) values ($1, $2, null, $3, '1950-03-12', $4, 'parent')`, [p, ids.group, `Synthetic Person ${seq}`, ids.owner]);
  await admin.query(`insert into public.consent_records (account_id, subject_profile_id, kind, capacity, text_version, method, granted_at, withdrawn_at) values ($1, $2, 'managed_adult', 'caregiver_on_behalf', 'managed-7fd51e33', 'oral', '2026-11-20 10:00:00+00', $3)`, [ids.owner, p, WITHDRAWN_AT]);
  return p;
}
/** The backend of this connection (its own pid), so the test can ask about THIS call and not about whoever else waits in the database. */
async function pidOf(c: pg.Client): Promise<number> { return (await c.query('select pg_backend_pid() as p')).rows[0].p as number; }
/** True while that backend is blocked on a lock. */
async function isWaiting(pid: number): Promise<boolean> {
  const r = await admin.query(`select count(*)::int as n from pg_stat_activity where pid = $1 and wait_event_type = 'Lock'`, [pid]);
  return (r.rows[0].n as number) === 1;
}
async function until(cond: () => Promise<boolean>, what: string) {
  for (let i = 0; i < 200; i++) { if (await cond()) return; await sleep(25); }
  throw new Error(`timed out waiting for ${what}`);
}

beforeAll(async () => {
  admin = await connect();
  await admin.query(`insert into auth.users (id, email) values ($1, $2)`, [ids.owner, `race-${ids.owner}@example.test`]);
  await admin.query(`insert into public.consent_text_versions (kind, text_version) values ('privacy_notice', 'privacy-0a1b2c3d'), ('family_visibility', 'family-4e5f6a7b'), ('managed_adult', 'managed-7fd51e33') on conflict do nothing`);
  await admin.query(`insert into public.accounts (id, display_name) values ($1, 'Race Owner')`, [ids.owner]);
  await admin.query(`insert into public.groups (id, name, created_by) values ($1, 'Race family', $2)`, [ids.group, ids.owner]);
  await admin.query(`insert into public.profiles (id, group_id, account_id, full_name, date_of_birth) values ($1, $2, $3, 'Race Owner', '1975-04-01')`, [ids.ownerProfile, ids.group, ids.owner]);
  await admin.query(`insert into public.memberships (account_id, group_id, role, own_profile_id) values ($1, $2, 'owner', $3)`, [ids.owner, ids.group, ids.ownerProfile]);
  await admin.query(`insert into public.consent_records (account_id, kind, capacity, text_version, method, granted_at) values ($1, 'privacy_notice', 'self', 'privacy-0a1b2c3d', 'button', '2026-12-01 09:00:00+00'), ($1, 'family_visibility', 'self', 'family-4e5f6a7b', 'button', '2026-12-01 09:00:00+00')`, [ids.owner]);
  const col = await admin.query(`select 1 from information_schema.columns where table_schema = 'public' and table_name = 'accounts' and column_name = 'age_confirmed_at'`);
  if (col.rowCount) await admin.query(`update public.accounts set age_confirmed_at = '2026-12-01 09:00:00+00' where id = $1`, [ids.owner]);
}, 60_000);

afterAll(async () => {
  if (!admin) return;
  for (const q of [
    `delete from public.consent_records where account_id = '${ids.owner}' or subject_profile_id in (select id from public.profiles where group_id = '${ids.group}')`,
    `delete from public.activity_log where group_id = '${ids.group}'`,
    `delete from public.profiles where group_id = '${ids.group}'`,
    `delete from public.memberships where group_id = '${ids.group}'`,
    `delete from public.groups where id = '${ids.group}'`,
    `delete from public.accounts where id = '${ids.owner}'`,
    `delete from auth.users where id = '${ids.owner}'`,
  ]) await admin.query(q).catch(() => {});
  await admin.end();
});

type Outcome = { undoOk: boolean; purged: boolean; profile: boolean; liveConsent: number };
/** `first` is queued behind the held row first. Returns what each call answered and what is left. */
async function race(first: 'purge' | 'undo'): Promise<Outcome> {
  const person = await newPerson();
  const holder = await connect(); const purger = await connect(); const undoer = await connect();
  const purgerPid = await pidOf(purger); const undoerPid = await pidOf(undoer);
  try {
    await holder.query('begin');
    await holder.query(`select id from public.profiles where id = $1 for update`, [person]);
    const purge = () => purger.query(`select public.purge_profile($1, $2::timestamptz) as r`, [person, PURGE_NOW]).then((r) => r.rows[0].r as boolean);
    const undo = () => undoer.query(`select public.undo_managed_consent_withdrawal($1, $2, 'oral', true, 'managed-7fd51e33', $3::timestamptz)`, [ids.owner, person, UNDO_NOW]).then(() => true, () => false);
    let pP: Promise<boolean>; let pU: Promise<boolean>;
    if (first === 'purge') {
      pP = purge(); await until(() => isWaiting(purgerPid), 'the purge to wait for the row');
      pU = undo(); let done = false; void pU.then(() => { done = true; });
      await until(async () => done || (await isWaiting(undoerPid)), 'the undo to wait for the row (or to finish: it takes no lock)');
    } else {
      pU = undo(); let done = false; void pU.then(() => { done = true; });
      await until(async () => done || (await isWaiting(undoerPid)), 'the undo to wait for the row (or to finish: it takes no lock)');
      pP = purge(); await until(() => isWaiting(purgerPid), 'the purge to wait for the row');
    }
    await holder.query('commit');
    const [purged, undoOk] = await Promise.all([pP, pU]);
    const profile = ((await admin.query(`select count(*)::int as n from public.profiles where id = $1`, [person])).rows[0].n as number) === 1;
    const liveConsent = (await admin.query(`select count(*)::int as n from public.consent_records where subject_profile_id = $1 and withdrawn_at is null`, [person])).rows[0].n as number;
    return { undoOk, purged, profile, liveConsent };
  } finally { await Promise.all([holder, purger, undoer].map((c) => c.end().catch(() => {}))); }
}

describe('STORY-101 AC12 and L-62-2 the undo and the purge meet at the 7-day boundary', () => {
  it.each(['purge', 'undo'] as const)('STORY-101 AC12 with the %s queued first, exactly one of them wins, and what is left says so', async (first) => {
    const o = await race(first);
    if (o.undoOk) {
      // the undo won: the person is still there, with a live consent, and the purge did nothing
      expect(o, 'undo reported success').toEqual({ undoOk: true, purged: false, profile: true, liveConsent: 1 });
    } else {
      // the purge won: the person and every record about them are gone, and the undo said so
      expect(o, 'undo failed').toEqual({ undoOk: false, purged: true, profile: false, liveConsent: 0 });
    }
  }, 30_000);

  it('STORY-101 AC12 the one queued first wins: the lock is taken in the order the calls arrive, the state is read after it', async () => {
    const a = await race('purge'); const b = await race('undo');
    expect(a).toEqual({ undoOk: false, purged: true, profile: false, liveConsent: 0 });
    expect(b).toEqual({ undoOk: true, purged: false, profile: true, liveConsent: 1 });
  }, 60_000);

  it('STORY-101 AC11 an undo that arrives after the boundary is refused and the purge goes ahead (no race: the clock decides)', async () => {
    const person = await newPerson();
    const r = await admin.query(`select public.undo_managed_consent_withdrawal($1, $2, 'oral', true, 'managed-7fd51e33', $3::timestamptz)`, [ids.owner, person, PURGE_NOW]).then(() => 'ok', (e: Error) => e.message);
    expect(r).toBe('undo_expired');
    expect((await admin.query(`select public.purge_profile($1, $2::timestamptz) as r`, [person, PURGE_NOW])).rows[0].r).toBe(true);
  }, 30_000);
});
