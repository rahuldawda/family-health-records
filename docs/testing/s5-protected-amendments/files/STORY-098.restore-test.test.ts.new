// Unit: runs ops/restore-test.sh with fake pg_dump, age, age-keygen, pg_restore and psql first on PATH, and the
// stored-dump freshness and size check (AC7) with mocked listing. No network, no Docker. Needs bash.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { PLAINTEXT_CANARY, makeSandbox, runBash } from './helpers/fakes.ts';
import { MIN_DUMP_BYTES, checkStoredDump } from '../check-stored-dump.ts';
import { readRepoFile } from './helpers/workflow.ts';

const script = resolve(import.meta.dirname, '../restore-test.sh');
const POOLER = 'postgresql://postgres.ref:pw-SECRET-123@pooler.test:5432/postgres';
const TARGET = 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const AUTH = 'auth.identities 5\nauth.users 6\n';
const COUNTS = `accounts 2\n${AUTH}empty_table 0\nprofiles 31\n`; // one "<table> <rows>" line per public table, and the two sign-in tables

function go(extra: Record<string, string> = {}, migrations = ['20261219000000_init.sql', '20261220000001_more.sql']) {
  const sb = makeSandbox();
  const repo = join(sb.root, 'repo');
  mkdirSync(join(repo, 'backend/supabase/migrations'), { recursive: true });
  for (const m of migrations) writeFileSync(join(repo, 'backend/supabase/migrations', m), '-- synthetic\n');
  Object.assign(sb.env, {
    SUPABASE_DB_POOLER_URL: POOLER, RESTORE_TARGET_URL: TARGET, REPO_ROOT: repo,
    BACKUP_AGE_RECIPIENTS: 'age1REALSTOREDRECIPIENT', // must NOT be used: the restore test uses a throwaway key only
    FAKE_SOURCE_COUNTS: COUNTS, FAKE_RESTORED_COUNTS: COUNTS, FAKE_MIGRATION_VERSION: '20261220000001',
    ...extra,
  });
  const r = runBash(script, [], sb.env);
  return { sb, r };
}

describe('STORY-098 ops/restore-test.sh (monthly restore test, OD-001)', () => {
  it('STORY-098 AC6 prints exactly PASS and exits 0 when the tables and row counts equal the source (an empty table included) and the migration version equals main', () => {
    const { r } = go();
    expect(r.stdout).toBe('PASS\n');
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
  });

  it('STORY-098 AC6 prints FAIL and the name of the table, and no count, when a row count differs, a table is missing or a table is extra', () => {
    const cases: [string, string][] = [
      [COUNTS.replace('profiles 31', 'profiles 30'), 'profiles'],
      [COUNTS.replace('empty_table 0\n', ''), 'empty_table'],
      [COUNTS.replace('auth.users 6', 'auth.users 5'), 'auth.users'],
      [COUNTS.replace('auth.identities 5\n', ''), 'auth.identities'],
      [`${COUNTS}surprise 4\n`, 'surprise'],
    ];
    for (const [restored, table] of cases) {
      const { r } = go({ FAKE_RESTORED_COUNTS: restored });
      expect(r.stdout, table).toBe(`FAIL\ntable: ${table}\n`);
      expect(r.stderr).toBe('');
      expect(r.status).toBe(1);
    }
  });

  it('STORY-098 AC6 prints exactly FAIL when the source has no public table or lacks a sign-in table, or the source session cannot be opened', () => {
    for (const counts of ['', AUTH, COUNTS.replace('auth.users 6\n', ''), COUNTS.replace('auth.identities 5\n', '')]) {
      expect(go({ FAKE_SOURCE_COUNTS: counts, FAKE_RESTORED_COUNTS: counts }).r.stdout, JSON.stringify(counts)).toBe('FAIL\n');
    }
    expect(go({ FAKE_PSQL_SOURCE_FAIL: '1' }).r.stdout).toBe('FAIL\n');
  });

  it('STORY-098 AC6 counts and dumps the same snapshot of the source, so rows written during the job cannot cause a false FAIL', () => {
    const { sb } = go();
    const log = sb.logText();
    const at = (s: string) => log.indexOf(s);
    expect(log).toContain('source-sql begin isolation level repeatable read read only;');
    expect(log).toContain('source-sql set local row_security = off;');
    expect(log).toMatch(/pg_dump .*--snapshot=00000003-0000001B-1/);
    expect(at('repeatable read')).toBeLessThan(at('fhr:table-counts'));
    expect(at('fhr:table-counts')).toBeLessThan(at('pg_export_snapshot'));
    expect(at('pg_export_snapshot')).toBeLessThan(at('pg_dump '));
    expect(at('pg_dump ')).toBeLessThan(at('source-sql commit;'));
  });

  it('STORY-098 AC6 prints exactly FAIL when the restored migration version differs from the newest migration in main', () => {
    const { r } = go({ FAKE_MIGRATION_VERSION: '20261219000000' });
    expect(r.stdout).toBe('FAIL\n');
    expect(r.status).toBe(1);
  });

  it('STORY-098 AC6 EXPECTED_MIGRATION_VERSION overrides the version read from backend/supabase/migrations', () => {
    expect(go({ EXPECTED_MIGRATION_VERSION: '20261220000001', FAKE_MIGRATION_VERSION: '20261220000001' }, []).r.stdout).toBe('PASS\n');
    expect(go({ EXPECTED_MIGRATION_VERSION: '20270101000000', FAKE_MIGRATION_VERSION: '20261220000001' }).r.stdout).toBe('FAIL\n');
  });

  it('STORY-098 AC6 prints exactly FAIL when the dump step, the decrypt step or the restore step fails', () => {
    expect(go({ FAKE_PGDUMP_FAIL: '1' }).r.stdout).toBe('FAIL\n');
    expect(go({ FAKE_AGE_DECRYPT_FAIL: '1' }).r.stdout).toBe('FAIL\n');
    expect(go({ FAKE_AGE_MODE: 'plain' }).r.stdout).toBe('FAIL\n'); // output without an age header is not a valid encrypted dump
  });

  it('STORY-098 AC6 encrypts to a throwaway key it generates itself and never uses BACKUP_AGE_RECIPIENTS', () => {
    const { sb } = go();
    const log = sb.logText();
    expect(log).toMatch(/age-keygen /);
    expect(log).toMatch(/age .*-r age1throwawaypublickey/);
    expect(log).toMatch(/age (.* )?-d /);
    expect(log).not.toContain('age1REALSTOREDRECIPIENT');
  });

  it('STORY-098 AC6 dumps the pooler URL and restores into RESTORE_TARGET_URL, and uploads nothing to B2', () => {
    const { sb } = go();
    const log = sb.logText();
    expect(log).toContain(POOLER);
    expect(log).toMatch(/pg_restore .*127\.0\.0\.1:54322/);
    expect(log).not.toMatch(/^aws /m);
  });

  it('STORY-098 AC6 the throwaway key and any decrypted file are destroyed: the temp folder is empty afterwards', () => {
    for (const extra of [{}, { FAKE_RESTORED_COUNTS: 'x 1\n' }, { FAKE_AGE_DECRYPT_FAIL: '1' }, { FAKE_PSQL_SOURCE_FAIL: '1' }] as Record<string, string>[]) {
      const { sb } = go(extra);
      expect(sb.tmpLeftovers(), JSON.stringify(extra)).toEqual([]);
    }
  });

  it('STORY-098 AC6 prints no counts, key material, URL or dump content: only PASS or FAIL and, after FAIL, table names', () => {
    for (const extra of [{}, { FAKE_RESTORED_COUNTS: 'accounts 7777\n' }, { FAKE_PGDUMP_FAIL: '1' }] as Record<string, string>[]) {
      const { r } = go(extra);
      const out = r.stdout + r.stderr;
      expect(out).toMatch(/^(PASS\n|FAIL\n(table: (auth\.)?[A-Za-z0-9_]+\n)*)$/);
      expect(out).not.toMatch(/7777|31|AGE-SECRET-KEY|pw-SECRET-123|PGDMP/);
      expect(out).not.toContain(PLAINTEXT_CANARY);
    }
  });

  it('STORY-098 AC6 runs no pgTAP or other test suite against the restored data', () => {
    const src = readRepoFile('ops/restore-test.sh');
    expect(src).not.toMatch(/pg_prove|supabase\s+test|pgtap/i);
  });

  it('STORY-098 AC6 the row-count and migration queries carry the markers fhr:table-counts and fhr:migration-version', () => {
    const { sb } = go();
    const log = sb.logText();
    expect(log).toContain('fhr:table-counts');
    expect(log).toContain('fhr:migration-version');
    expect(log).toContain(TARGET);
  });
});

describe('STORY-098 stored dump check (ops/check-stored-dump.ts)', () => {
  const now = new Date('2026-12-19T12:00:00Z');
  const ago = (h: number) => new Date(now.getTime() - h * 3_600_000).toISOString();
  const dump = (key: string, hours: number, size = 100_000) => ({ key, lastModified: ago(hours), size });
  const deps = (listing: { key: string; lastModified: string; size: number }[]) => ({ listObjects: async () => listing });

  it('STORY-098 AC7 PASS when the newest dump is under 2 days old and not smaller than the floor', async () => {
    expect(await checkStoredDump(deps([dump('db-2026-12-19.dump.age', 10), dump('db-2026-12-18.dump.age', 34)]), now)).toBe('PASS');
    expect(await checkStoredDump(deps([dump('db-2026-12-19.dump.age', 10, MIN_DUMP_BYTES)]), now)).toBe('PASS');
  });

  it('STORY-098 AC7 FAIL when the NEWEST dump is smaller than the floor, even if an older one is large', async () => {
    expect(await checkStoredDump(deps([dump('db-2026-12-18.dump.age', 34), dump('db-2026-12-19.dump.age', 10, MIN_DUMP_BYTES - 1)]), now)).toBe('FAIL');
    expect(await checkStoredDump(deps([dump('db-2026-12-19.dump.age', 1, 0)]), now)).toBe('FAIL');
  });

  it('STORY-098 AC7 uses the listing only: the script never reads or decrypts a stored file (the key can list, not read)', () => {
    const src = readRepoFile('ops/check-stored-dump.ts');
    expect(src).not.toMatch(/get-object|readHead|\bs3 cp\b|age -d/);
  });

  it('STORY-098 AC7 FAIL when the newest dump is older than 2 days (48 h passes, 49 h fails)', async () => {
    expect(await checkStoredDump(deps([dump('db-2026-12-17.dump.age', 48)]), now)).toBe('PASS');
    expect(await checkStoredDump(deps([dump('db-2026-12-17.dump.age', 49)]), now)).toBe('FAIL');
  });

  it('STORY-098 AC7 FAIL when there is no dump, or only tombstones', async () => {
    expect(await checkStoredDump(deps([]), now)).toBe('FAIL');
    expect(await checkStoredDump(deps([dump('tombstones/2026-12-19.json', 1)]), now)).toBe('FAIL');
  });

  it('STORY-098 AC7 FAIL (not a crash) when the listing throws', async () => {
    expect(await checkStoredDump({ listObjects: async () => { throw new Error('boom'); } }, now)).toBe('FAIL');
  });

  it('STORY-098 AC7 the CLI prints only PASS or FAIL: with no B2 configuration it prints FAIL and exits 1', () => {
    const r = spawnSync(process.execPath, [resolve(import.meta.dirname, '../check-stored-dump.ts')], { env: { PATH: process.env.PATH ?? '' }, encoding: 'utf8' });
    expect([r.status, r.stdout, r.stderr]).toEqual([1, 'FAIL\n', '']);
  });
});
