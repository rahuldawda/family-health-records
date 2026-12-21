// STORY-088 AC12 (security's Low on #62): two parallel calls of record_my_consent_again by the same person, after "Keep my account", write the consent ONCE. Exactly one answers true, the other false, and the live
// consent rows stay two (privacy_notice and family_visibility), the table holding the earlier withdrawn two and the new two, never six. The function locks the person's membership row first; the test holds that row with a
// third connection, starts both calls and waits until BOTH backends (their own pids) are blocked on a lock, then releases the row, so the two truly meet. pgTAP drives one session, so this is an int test; it needs only the
// database (SUPABASE_DB_URL, default the local stack). The texts used are the newest published ones already in the database (two are added, a day old, when there are none). Synthetic data, removed at the end.
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const URL = process.env.SUPABASE_DB_URL ?? 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const connect = async () => { const c = new pg.Client({ connectionString: URL }); await c.connect(); return c; };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const ids = { account: randomUUID(), group: randomUUID(), profile: randomUUID() };
let admin: pg.Client; let privacy = ''; let family = '';

beforeAll(async () => {
  admin = await connect();
  await admin.query(`insert into public.consent_text_versions (kind, text_version, published_at) values ('privacy_notice', 'privacy-0a1b2c3d', now() - interval '1 day'), ('family_visibility', 'family-4e5f6a7b', now() - interval '1 day') on conflict do nothing`);
  const current = async (kind: string) => (await admin.query(`select text_version from public.consent_text_versions where kind = $1 and published_at <= now() order by published_at desc, text_version desc limit 1`, [kind])).rows[0].text_version as string;
  privacy = await current('privacy_notice'); family = await current('family_visibility');
  await admin.query(`insert into auth.users (id, email) values ($1, $2)`, [ids.account, `again-${ids.account}@example.test`]);
  await admin.query(`insert into public.accounts (id, display_name) values ($1, 'Keeper')`, [ids.account]);
  await admin.query(`insert into public.groups (id, name, created_by) values ($1, 'Keeper family', $2)`, [ids.group, ids.account]);
  await admin.query(`insert into public.profiles (id, group_id, account_id, full_name, date_of_birth) values ($1, $2, $3, 'Keeper', '1975-04-01')`, [ids.profile, ids.group, ids.account]);
  await admin.query(`insert into public.memberships (account_id, group_id, role, own_profile_id) values ($1, $2, 'owner', $3)`, [ids.account, ids.group, ids.profile]);
  // the two earlier consents, withdrawn (as after "Keep my account": the request was cancelled, the consent was not restored)
  await admin.query(`insert into public.consent_records (account_id, kind, capacity, text_version, method, granted_at, withdrawn_at) values ($1, 'privacy_notice', 'self', 'privacy-0a1b2c3d', 'button', '2026-12-01 09:00:00+00', '2026-12-05 09:00:00+00'), ($1, 'family_visibility', 'self', 'family-4e5f6a7b', 'button', '2026-12-01 09:00:00+00', '2026-12-05 09:00:00+00')`, [ids.account]);
  const col = await admin.query(`select 1 from information_schema.columns where table_schema = 'public' and table_name = 'accounts' and column_name = 'age_confirmed_at'`);
  if (col.rowCount) await admin.query(`update public.accounts set age_confirmed_at = '2026-12-01 09:00:00+00' where id = $1`, [ids.account]);
}, 60_000);

afterAll(async () => {
  if (!admin) return;
  for (const q of [`delete from public.consent_records where account_id = '${ids.account}'`, `delete from public.activity_log where group_id = '${ids.group}'`, `delete from public.profiles where group_id = '${ids.group}'`,
    `delete from public.memberships where group_id = '${ids.group}'`, `delete from public.groups where id = '${ids.group}'`, `delete from public.accounts where id = '${ids.account}'`, `delete from auth.users where id = '${ids.account}'`]) await admin.query(q).catch(() => {});
  await admin.end();
});

async function until(cond: () => Promise<boolean>, what: string) { for (let i = 0; i < 400; i++) { if (await cond()) return; await sleep(25); } throw new Error(`timed out waiting for ${what}`); }
const isWaiting = async (pid: number) => ((await admin.query(`select count(*)::int as n from pg_stat_activity where pid = $1 and wait_event_type = 'Lock'`, [pid])).rows[0].n as number) === 1;
async function asAccount(c: pg.Client) {
  await c.query('begin'); await c.query('set local role authenticated');
  await c.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ role: 'authenticated', sub: ids.account })]);
}

describe('STORY-088 AC12 two calls at once record the consent once', () => {
  it('STORY-088 AC12 exactly one of two parallel calls answers true, the other false, and there are two live consent rows afterwards (four rows in all)', async () => {
    const holder = await connect(); const a = await connect(); const b = await connect();
    try {
      const pidA = (await a.query('select pg_backend_pid() as p')).rows[0].p as number; const pidB = (await b.query('select pg_backend_pid() as p')).rows[0].p as number;
      await asAccount(a); await asAccount(b);
      await holder.query('begin'); await holder.query(`select account_id from public.memberships where account_id = $1 for update`, [ids.account]);
      // whichever call gets the row first writes and commits, which frees the other: each call commits its own transaction as soon as it has answered (the order in the lock queue is not the order of the connections)
      const call = (c: pg.Client) => c.query(`select public.record_my_consent_again($1, $2) as r`, [privacy, family]).then((r) => ({ ok: true as const, r: r.rows[0].r as boolean }), (e: { message?: string }) => ({ ok: false as const, r: e.message ?? 'error' })).then(async (x) => { await c.query('commit').catch(() => {}); return x; });
      const pA = call(a); const pB = call(b);
      await until(async () => (await isWaiting(pidA)) && (await isWaiting(pidB)), 'both calls to wait for the membership row');
      await holder.query('commit');
      const answers = await Promise.all([pA, pB]);
      expect(answers.every((x) => x.ok), JSON.stringify(answers)).toBe(true);
      expect(answers.map((x) => x.r).sort()).toEqual([false, true]);
      const live = (await admin.query(`select count(*)::int as n from public.consent_records where account_id = $1 and subject_profile_id is null and withdrawn_at is null`, [ids.account])).rows[0].n as number;
      const all = (await admin.query(`select count(*)::int as n from public.consent_records where account_id = $1 and subject_profile_id is null`, [ids.account])).rows[0].n as number;
      expect(live).toBe(2); expect(all).toBe(4);
    } finally { await Promise.all([holder, a, b].map((c) => c.end().catch(() => {}))); }
  }, 30_000);

  it('STORY-088 AC12 a third call afterwards is false and changes nothing (the same rule without the race)', async () => {
    const c = await connect();
    try {
      await asAccount(c);
      expect((await c.query(`select public.record_my_consent_again($1, $2) as r`, [privacy, family])).rows[0].r).toBe(false);
      await c.query('commit');
      expect(((await admin.query(`select count(*)::int as n from public.consent_records where account_id = $1 and subject_profile_id is null`, [ids.account])).rows[0].n as number)).toBe(4);
    } finally { await c.end().catch(() => {}); }
  }, 30_000);
});
