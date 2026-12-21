// STORY-082 AC4 and STORY-061 (security review of #44, L1 follow-up): a client restore and the purge's claim meet on the same document at the 30-day mark. The restore guard reads now() (the start of the
// restore's transaction); a restore that began a moment BEFORE the document fell due can reach the row after the job has listed it. The rule: the claim and the restore queue on the row lock, and whichever gets
// it first decides, cleanly:
//   the restore wins: the document is restored (ready, out of the trash), the claim answers false, and so the job sends no DELETE for the object;
//   the claim wins: the document is `purging`, the restore is refused with 42501, and the job goes on to delete the object and purge the row.
// Never "restored but its file deleted". The test holds the row with a third connection, queues the calls behind it (it waits until the database reports them as waiting), releases, and reads the outcome.
// Needs only the database (SUPABASE_DB_URL, default the local stack). The 2-second margin is real time: the document falls due 2 seconds after the restore's transaction started. Synthetic data, removed at the end.
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const URL = process.env.SUPABASE_DB_URL ?? 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const connect = async () => { const c = new pg.Client({ connectionString: URL }); await c.connect(); return c; };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const ids = { owner: randomUUID(), group: randomUUID(), profile: randomUUID() };
let admin: pg.Client;

beforeAll(async () => {
  admin = await connect();
  await admin.query(`insert into auth.users (id, email) values ($1, $2)`, [ids.owner, `claim-${ids.owner}@example.test`]);
  await admin.query(`insert into public.consent_text_versions (kind, text_version) values ('privacy_notice', 'privacy-0a1b2c3d'), ('family_visibility', 'family-4e5f6a7b') on conflict do nothing`);
  await admin.query(`insert into public.accounts (id, display_name) values ($1, 'Claim Owner')`, [ids.owner]);
  await admin.query(`insert into public.groups (id, name, created_by) values ($1, 'Claim family', $2)`, [ids.group, ids.owner]);
  await admin.query(`insert into public.profiles (id, group_id, account_id, full_name, date_of_birth) values ($1, $2, $3, 'Claim Owner', '1975-04-01')`, [ids.profile, ids.group, ids.owner]);
  await admin.query(`insert into public.memberships (account_id, group_id, role, own_profile_id) values ($1, $2, 'owner', $3)`, [ids.owner, ids.group, ids.profile]);
  await admin.query(`insert into public.consent_records (account_id, kind, capacity, text_version, method, granted_at) values ($1, 'privacy_notice', 'self', 'privacy-0a1b2c3d', 'button', '2026-12-01 09:00:00+00'), ($1, 'family_visibility', 'self', 'family-4e5f6a7b', 'button', '2026-12-01 09:00:00+00')`, [ids.owner]);
  const col = await admin.query(`select 1 from information_schema.columns where table_schema = 'public' and table_name = 'accounts' and column_name = 'age_confirmed_at'`);
  if (col.rowCount) await admin.query(`update public.accounts set age_confirmed_at = '2026-12-01 09:00:00+00' where id = $1`, [ids.owner]);
}, 60_000);

afterAll(async () => {
  if (!admin) return;
  for (const q of [
    `delete from public.lab_values where profile_id = '${ids.profile}'`, `delete from public.document_pages where document_id in (select id from public.documents where profile_id = '${ids.profile}')`,
    `delete from public.documents where profile_id = '${ids.profile}'`, `delete from public.activity_log where group_id = '${ids.group}'`,
    `delete from public.consent_records where account_id = '${ids.owner}'`, `delete from public.profiles where group_id = '${ids.group}'`,
    `delete from public.memberships where group_id = '${ids.group}'`, `delete from public.groups where id = '${ids.group}'`,
    `delete from public.accounts where id = '${ids.owner}'`, `delete from auth.users where id = '${ids.owner}'`,
  ]) await admin.query(q).catch(() => {});
  await admin.end();
});

async function waiting(): Promise<number> {
  return (await admin.query(`select count(*)::int as n from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock' and pid <> pg_backend_pid()`)).rows[0].n as number;
}
async function until(cond: () => Promise<boolean>, what: string) { for (let i = 0; i < 400; i++) { if (await cond()) return; await sleep(25); } throw new Error(`timed out waiting for ${what}`); }

/** A trashed `ready` document that falls due 2 seconds from now. */
async function newDoc(): Promise<string> {
  const id = randomUUID();
  const hash = id.replace(/-/g, '').repeat(2);
  await admin.query(`insert into public.documents (id, profile_id, uploaded_by, sha256, source_sha256, mime_type, size_bytes, status) values ($1, $2, $3, $4, $4, 'application/pdf', 1000, 'ready')`, [id, ids.profile, ids.owner, hash]);
  await admin.query(`update public.documents set deleted_at = now() - interval '30 days' + interval '2 seconds', deleted_by = $2 where id = $1`, [id, ids.owner]);
  return id;
}

type Outcome = { restored: boolean; restoreError: string | null; claim: boolean; status: string; inTrash: boolean };
/** `first`: who is queued behind the held row first. The restore's transaction starts BEFORE the document is due either way; the claim starts after. */
async function race(first: 'restore' | 'claim'): Promise<Outcome> {
  const doc = await newDoc();
  const holder = await connect(); const restorer = await connect(); const claimer = await connect();
  try {
    await restorer.query('begin');
    await restorer.query(`set local role authenticated`);
    await restorer.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ role: 'authenticated', sub: ids.owner })]);
    await restorer.query('select now()'); // the transaction's clock starts here: the document is not yet due
    await holder.query('begin');
    await holder.query(`select id from public.documents where id = $1 for update`, [doc]);
    await sleep(2300); // now the document is due for anyone who starts after this
    const restore = () => restorer.query(`update public.documents set deleted_at = null where id = $1`, [doc]).then(() => ({ ok: true, err: null as string | null }), (e: { code?: string }) => ({ ok: false, err: e.code ?? 'error' }));
    const claim = () => claimer.query(`select public.claim_for_purge($1) as r`, [doc]).then((r) => r.rows[0].r as boolean);
    let pR: ReturnType<typeof restore>; let pC: Promise<boolean>;
    if (first === 'restore') { pR = restore(); await until(async () => (await waiting()) >= 1, 'the restore to wait'); pC = claim(); await until(async () => (await waiting()) >= 2, 'the claim to wait'); }
    else { pC = claim(); await until(async () => (await waiting()) >= 1, 'the claim to wait'); pR = restore(); await until(async () => (await waiting()) >= 2, 'the restore to wait'); }
    await holder.query('commit');
    const r = await pR; // the restore's transaction is still open: the claim, if it is behind it, can only finish after the commit below
    await restorer.query(r.ok ? 'commit' : 'rollback');
    const c = await pC;
    const row = (await admin.query(`select status, deleted_at is not null as in_trash from public.documents where id = $1`, [doc])).rows[0] as { status: string; in_trash: boolean };
    return { restored: r.ok, restoreError: r.err, claim: c, status: row.status, inTrash: row.in_trash };
  } finally { await Promise.all([holder, restorer, claimer].map((c) => c.end().catch(() => {}))); }
}

describe('STORY-082 AC4 and STORY-061 a restore and the purge claim meet at the 30-day mark', () => {
  it('STORY-082 AC4 the restore is first on the row: it wins, the claim is false (so no object is deleted), and the document is a plain ready document', async () => {
    expect(await race('restore')).toEqual({ restored: true, restoreError: null, claim: false, status: 'ready', inTrash: false });
  }, 30_000);

  it('STORY-082 AC4 the claim is first on the row: it wins, the restore is refused with 42501, and the document is purging and in the trash', async () => {
    expect(await race('claim')).toEqual({ restored: false, restoreError: '42501', claim: true, status: 'purging', inTrash: true });
  }, 30_000);

  it('STORY-082 AC4 there is no third outcome: a restored document is never purging, a claimed one is never restored', async () => {
    for (const first of ['restore', 'claim'] as const) {
      const o = await race(first);
      expect(o.restored !== o.claim, `${first}: exactly one of restore and claim succeeds`).toBe(true);
      expect(o.restored ? o.status === 'ready' && !o.inTrash : o.status === 'purging' && o.inTrash).toBe(true);
    }
  }, 60_000);
});
