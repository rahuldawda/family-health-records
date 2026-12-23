// STORY-098 AC8, AC9: `node ops/restore.ts` against a real database (SUPABASE_DB_URL, the local stack) holding what a dump taken before the deletions would bring
// back, with a fake `aws` on PATH that answers the listing. Synthetic data only; the rows made here are removed again.
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';
import pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

const dbUrl = process.env.SUPABASE_DB_URL ?? 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const id = (n: number): string => `98000000-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`;
// accounts: 1 owner, 2 the person who will be deleted, 3 another member; 4 signed in only; 9 never existed
const [OWNER, GONE, OTHER, SIGNED_IN, UNKNOWN] = [id(1), id(2), id(3), id(4), id(9)] as const;
const GROUP = id(10);
const [P_OWNER, P_GONE, P_OTHER, P_MANAGED] = [id(11), id(12), id(13), id(14)] as const;
const [D_GONE, D_FOR_OTHER] = [id(21), id(22)] as const;
let db: pg.Client;
let dir: string;

const marker = (account: string): string => `tombstones/${account}.json`;

function restore(listing: string[] | 'unreadable', env: Record<string, string> = {}) {
  const versions = listing === 'unreadable' ? [] : ['db-2027-01-02.dump.age', ...listing].map((Key) => ({ Key, LastModified: '2027-01-03T00:00:00Z', Size: 80, IsLatest: true }));
  writeFileSync(join(dir, 'listing.json'), JSON.stringify({ Versions: versions }));
  writeFileSync(join(dir, 'aws'), `#!/usr/bin/env bash\n${listing === 'unreadable' ? 'exit 254' : `cat '${join(dir, 'listing.json')}'`}\n`);
  chmodSync(join(dir, 'aws'), 0o755);
  const r = spawnSync(process.execPath, [resolve(import.meta.dirname, '../restore.ts')], {
    encoding: 'utf8',
    env: {
      PATH: `${dir}${delimiter}${process.env.PATH ?? ''}`, RESTORE_TARGET_URL: dbUrl, B2_S3_ENDPOINT: 'https://s3.example.test',
      B2_USAGE_KEY_ID: 'synthetic', B2_USAGE_APPLICATION_KEY: 'synthetic', ...env,
    },
  });
  return { status: r.status, out: r.stdout, err: r.stderr };
}

const count = async (sql: string, ...values: unknown[]): Promise<number> => Number((await db.query(sql, values)).rows[0].n);
const state = async () => ({
  accounts: await count('select count(*) n from public.accounts where id = any($1)', [OWNER, GONE, OTHER]),
  users: await count('select count(*) n from auth.users where id = any($1)', [OWNER, GONE, OTHER, SIGNED_IN]),
  profiles: await count('select count(*) n from public.profiles where id = any($1)', [P_OWNER, P_GONE, P_OTHER, P_MANAGED]),
  documents: await count('select count(*) n from public.documents where id = any($1)', [D_GONE, D_FOR_OTHER]),
  consents: await count('select count(*) n from public.consent_records where subject_profile_id = any($1) or account_id = any($2)', [P_GONE, P_MANAGED], [GONE]),
});

async function clean(): Promise<void> {
  await db.query('delete from public.lab_values where profile_id = any($1)', [[P_OWNER, P_GONE, P_OTHER, P_MANAGED]]);
  await db.query('delete from public.documents where id = any($1)', [[D_GONE, D_FOR_OTHER]]);
  await db.query('delete from public.consent_records where subject_profile_id = any($1) or account_id = any($2)', [[P_OWNER, P_GONE, P_OTHER, P_MANAGED], [OWNER, GONE, OTHER]]);
  await db.query('delete from public.activity_log where group_id = $1', [GROUP]);
  await db.query('delete from public.deletion_requests where account_id = any($1)', [[OWNER, GONE, OTHER]]);
  await db.query('delete from public.profiles where group_id = $1', [GROUP]);
  await db.query('delete from auth.users where id = any($1)', [[OWNER, GONE, OTHER, SIGNED_IN]]);
  await db.query('delete from public.groups where id = $1', [GROUP]);
}

async function seed(): Promise<void> {
  for (const u of [OWNER, GONE, OTHER, SIGNED_IN]) await db.query('insert into auth.users (id, email) values ($1, $2)', [u, `story098-${u.slice(-2)}@example.test`]);
  await db.query(`insert into public.groups (id, name) values ($1, 'Synthetic Family')`, [GROUP]);
  for (const [a, p, role] of [[OWNER, P_OWNER, 'owner'], [GONE, P_GONE, 'caregiver'], [OTHER, P_OTHER, 'member']] as const) {
    await db.query(`insert into public.accounts (id, display_name) values ($1, 'Synthetic')`, [a]);
    await db.query(`insert into public.profiles (id, group_id, account_id, full_name) values ($1, $2, $3, 'Synthetic Person')`, [p, GROUP, a]);
    await db.query('insert into public.memberships (account_id, group_id, role, own_profile_id) values ($1, $2, $3, $4)', [a, GROUP, role, p]);
  }
  await db.query(`insert into public.profiles (id, group_id, full_name) values ($1, $2, 'Synthetic Managed')`, [P_MANAGED, GROUP]);
  for (const [d, p] of [[D_GONE, P_GONE], [D_FOR_OTHER, P_MANAGED]] as const) {
    await db.query(
      `insert into public.documents (id, profile_id, uploaded_by, type, status, storage_provider, object_key, mime_type, size_bytes, sha256)
       values ($1, $2, $3, 'lab_report', 'ready', 'r2', gen_random_uuid(), 'application/pdf', 100, sha256(convert_to($1::text, 'UTF8')))`,
      [d, p, GONE],
    );
  }
  // about the deleted person, recorded by somebody else; and by the deleted person about somebody else
  await db.query(
    `insert into public.consent_records (account_id, subject_profile_id, kind, capacity, text_version, method) values
       ($1, $2, 'managed_adult', 'caregiver_on_behalf', 'managed-985a8bdb', 'oral'),
       ($3, $4, 'managed_adult', 'caregiver_on_behalf', 'managed-985a8bdb', 'signed_form')`,
    [OWNER, P_GONE, GONE, P_MANAGED],
  );
}

const AFTER = { accounts: 2, users: 3, profiles: 3, documents: 1, consents: 1 };
const BEFORE = { accounts: 3, users: 4, profiles: 4, documents: 2, consents: 2 };

beforeAll(async () => {
  db = new pg.Client({ connectionString: dbUrl });
  await db.connect();
  dir = mkdtempSync(join(tmpdir(), 'fhr-restore-'));
});
beforeEach(async () => { await clean(); await seed(); });
afterAll(async () => { await clean(); await db?.end(); rmSync(dir, { recursive: true, force: true }); });

describe('STORY-098 AC8 replaying the deletions on a restored database', () => {
  it('STORY-098 AC8 the deleted account, its profile, its documents and its membership are gone; its upload for another person has no uploader', async () => {
    expect(await state()).toEqual(BEFORE);
    const r = restore([marker(GONE)]);
    expect(r).toEqual({ status: 0, out: 'PASS\n', err: '' });
    expect(await state()).toEqual(AFTER);
    expect(await count('select count(*) n from public.memberships where account_id = $1', [GONE])).toBe(0);
    expect((await db.query('select uploaded_by from public.documents where id = $1', [D_FOR_OTHER])).rows).toEqual([{ uploaded_by: null }]);
    // what the deleted person recorded about somebody else stays, without the account
    expect(await count('select count(*) n from public.consent_records where subject_profile_id = $1 and account_id is null', [P_MANAGED])).toBe(1);
  });

  it('STORY-098 AC8 run twice: the second run passes and changes nothing', async () => {
    expect(restore([marker(GONE)]).status).toBe(0);
    expect(restore([marker(GONE)])).toEqual({ status: 0, out: 'PASS\n', err: '' });
    expect(await state()).toEqual(AFTER);
  });

  it('STORY-098 AC8 a restored request still waiting, even a fresh one, is completed', async () => {
    await db.query(`insert into public.deletion_requests (account_id, requested_at, due_by, channel) values ($1, now(), now() + interval '30 days', 'web')`, [GONE]);
    expect(restore([marker(GONE)]).status).toBe(0);
    expect(await state()).toEqual(AFTER);
    expect(await count('select count(*) n from public.deletion_requests where account_id = $1', [GONE])).toBe(0);
  });

  it('STORY-098 AC8 a marker for an account the dump does not have (older than the dump, or never there) deletes nobody', async () => {
    expect(restore([marker(UNKNOWN)])).toEqual({ status: 0, out: 'PASS\n', err: '' });
    expect(await state()).toEqual(BEFORE);
  });

  it('STORY-098 AC8 a person who had signed in and not yet joined loses the sign-in', async () => {
    expect(restore([marker(SIGNED_IN)]).status).toBe(0);
    expect(await state()).toEqual({ ...BEFORE, users: 3 });
  });

  it('STORY-098 AC8 the deleted person was the owner when the dump was taken: deleted, and the person restoring is told', async () => {
    expect(restore([marker(OWNER)])).toEqual({ status: 0, out: 'PASS\nNOTE family_without_owner\n', err: '' });
    expect(await count('select count(*) n from public.accounts where id = $1', [OWNER])).toBe(0);
  });
});

describe('STORY-098 AC9 the restore refuses to finish', () => {
  it('STORY-098 AC9 the listing cannot be read: non-zero exit and nothing changed', async () => {
    const r = restore('unreadable');
    expect(r).toEqual({ status: 1, out: 'FAIL listing_unreadable\n', err: '' });
    expect(await state()).toEqual(BEFORE);
  });

  it('STORY-098 AC9 one malformed marker beside a good one: nothing is deleted', async () => {
    expect(restore([marker(GONE), 'tombstones/not-an-id.json'])).toEqual({ status: 1, out: 'FAIL marker_malformed\n', err: '' });
    expect(await state()).toEqual(BEFORE);
  });

  it('STORY-098 AC9 no target named: nothing is run', async () => {
    expect(restore([marker(GONE)], { RESTORE_TARGET_URL: '' })).toEqual({ status: 1, out: 'FAIL config_missing\n', err: '' });
    expect(await state()).toEqual(BEFORE);
  });

  it('STORY-098 AC9 the database refuses part way: all or nothing', async () => {
    await db.query(`create function public.story098_refuse() returns trigger language plpgsql as $f$ begin raise exception 'refused'; end $f$`);
    await db.query(`create trigger story098_refuse before delete on public.accounts for each row when (old.id = '${OTHER}') execute function public.story098_refuse()`);
    try {
      expect(restore([marker(GONE), marker(OTHER)])).toEqual({ status: 1, out: 'FAIL database_failed\n', err: '' });
      expect(await state()).toEqual(BEFORE);
    } finally {
      await db.query('drop trigger story098_refuse on public.accounts');
      await db.query('drop function public.story098_refuse()');
    }
  });
});
