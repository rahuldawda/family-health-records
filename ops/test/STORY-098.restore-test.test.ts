// Unit: runs ops/restore-test.sh with fake pg_dump, age, age-keygen, pg_restore and psql first on PATH, and the
// stored-dump freshness check (AC7) with mocked listing. No network, no Docker. Needs bash.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { AGE_HEADER, PLAINTEXT_CANARY, makeSandbox, runBash } from './helpers/fakes.ts';
import { checkStoredDump } from '../check-stored-dump.ts';
import { readRepoFile } from './helpers/workflow.ts';

const script = resolve(import.meta.dirname, '../restore-test.sh');
const POOLER = 'postgresql://postgres.ref:pw-SECRET-123@pooler.test:5432/postgres';
const TARGET = 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';

function go(extra: Record<string, string> = {}, migrations = ['20261219000000_init.sql', '20261220000001_more.sql']) {
  const sb = makeSandbox();
  const repo = join(sb.root, 'repo');
  mkdirSync(join(repo, 'backend/supabase/migrations'), { recursive: true });
  for (const m of migrations) writeFileSync(join(repo, 'backend/supabase/migrations', m), '-- synthetic\n');
  Object.assign(sb.env, {
    SUPABASE_DB_POOLER_URL: POOLER, RESTORE_TARGET_URL: TARGET, REPO_ROOT: repo,
    BACKUP_AGE_RECIPIENTS: 'age1REALSTOREDRECIPIENT', // must NOT be used: the restore test uses a throwaway key only
    FAKE_EMPTY_TABLES: '', FAKE_MIGRATION_VERSION: '20261220000001',
    ...extra,
  });
  const r = runBash(script, [], sb.env);
  return { sb, r };
}

describe('STORY-098 ops/restore-test.sh (monthly restore test, OD-001)', () => {
  it('STORY-098 AC6 prints exactly PASS and exits 0 when every table has rows and the migration version equals main', () => {
    const { r } = go();
    expect(r.stdout).toBe('PASS\n');
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
  });

  it('STORY-098 AC6 prints exactly FAIL and exits 1 when any table is empty', () => {
    const { r } = go({ FAKE_EMPTY_TABLES: 'some_table\n' });
    expect(r.stdout).toBe('FAIL\n');
    expect(r.stderr).toBe('');
    expect(r.status).toBe(1);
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
    for (const extra of [{}, { FAKE_EMPTY_TABLES: 'x' }, { FAKE_AGE_DECRYPT_FAIL: '1' }] as Record<string, string>[]) {
      const { sb } = go(extra);
      expect(sb.tmpLeftovers(), JSON.stringify(extra)).toEqual([]);
    }
  });

  it('STORY-098 AC6 prints no counts, table names, key material, URL or dump content (stdout and stderr hold only PASS or FAIL)', () => {
    for (const extra of [{}, { FAKE_EMPTY_TABLES: 'secret_table_name\n' }, { FAKE_PGDUMP_FAIL: '1' }] as Record<string, string>[]) {
      const { r } = go(extra);
      const out = r.stdout + r.stderr;
      expect(['PASS\n', 'FAIL\n']).toContain(out);
      expect(out).not.toMatch(/secret_table_name|AGE-SECRET-KEY|pw-SECRET-123|PGDMP/);
      expect(out).not.toContain(PLAINTEXT_CANARY);
    }
  });

  it('STORY-098 AC6 runs no pgTAP or other test suite against the restored data', () => {
    const src = readRepoFile('ops/restore-test.sh');
    expect(src).not.toMatch(/pg_prove|supabase\s+test|pgtap/i);
  });

  it('STORY-098 AC6 the row-count and migration queries carry the markers fhr:empty-tables and fhr:migration-version', () => {
    const { sb } = go();
    const log = sb.logText();
    expect(log).toContain('fhr:empty-tables');
    expect(log).toContain('fhr:migration-version');
    expect(log).toContain(TARGET);
  });
});

describe('STORY-098 stored dump check (ops/check-stored-dump.ts)', () => {
  const now = new Date('2026-12-19T12:00:00Z');
  const ago = (h: number) => new Date(now.getTime() - h * 3_600_000).toISOString();
  const head = (s: string) => async () => new TextEncoder().encode(s);
  const dump = (key: string, hours: number) => ({ key, lastModified: ago(hours) });
  const deps = (listing: { key: string; lastModified: string }[], header = `${AGE_HEADER}\nrest`) => ({
    listObjects: async () => listing,
    readHead: head(header),
  });

  it('STORY-098 AC7 PASS when the newest dump is under 2 days old and starts with the age header', async () => {
    expect(await checkStoredDump(deps([dump('db-2026-12-19.dump.age', 10), dump('db-2026-12-18.dump.age', 34)]), now)).toBe('PASS');
  });

  it('STORY-098 AC7 reads the first bytes of the NEWEST dump only, and never decrypts', async () => {
    const asked: string[] = [];
    const d = { listObjects: async () => [dump('db-2026-12-17.dump.age', 58), dump('db-2026-12-19.dump.age', 10)], readHead: async (k: string) => { asked.push(k); return new TextEncoder().encode(AGE_HEADER); } };
    expect(await checkStoredDump(d, now)).toBe('PASS');
    expect(asked).toEqual(['db-2026-12-19.dump.age']);
  });

  it('STORY-098 AC7 FAIL when the newest dump is older than 2 days (48 h passes, 49 h fails)', async () => {
    expect(await checkStoredDump(deps([dump('db-2026-12-17.dump.age', 48)]), now)).toBe('PASS');
    expect(await checkStoredDump(deps([dump('db-2026-12-17.dump.age', 49)]), now)).toBe('FAIL');
  });

  it('STORY-098 AC7 FAIL when there is no dump, or only tombstones', async () => {
    expect(await checkStoredDump(deps([]), now)).toBe('FAIL');
    expect(await checkStoredDump(deps([dump('tombstones/2026-12-19.json', 1)]), now)).toBe('FAIL');
  });

  it('STORY-098 AC7 FAIL when the newest dump does not start with the age header', async () => {
    expect(await checkStoredDump(deps([dump('db-2026-12-19.dump.age', 1)], 'PGDMP plain dump'), now)).toBe('FAIL');
  });

  it('STORY-098 AC7 FAIL (not a crash) when the listing or the read throws', async () => {
    expect(await checkStoredDump({ listObjects: async () => { throw new Error('boom'); }, readHead: head('') }, now)).toBe('FAIL');
    expect(await checkStoredDump({ listObjects: async () => [dump('db-2026-12-19.dump.age', 1)], readHead: async () => { throw new Error('boom'); } }, now)).toBe('FAIL');
  });

  it('STORY-098 AC7 the CLI prints only PASS or FAIL: with no B2 configuration it prints FAIL and exits 1', () => {
    const r = spawnSync(process.execPath, [resolve(import.meta.dirname, '../check-stored-dump.ts')], { env: { PATH: process.env.PATH ?? '' }, encoding: 'utf8' });
    expect([r.status, r.stdout, r.stderr]).toEqual([1, 'FAIL\n', '']);
  });
});
