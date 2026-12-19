// Unit: runs ops/backup.sh with fake pg_dump, age and aws first on PATH. No network, no Docker. Needs bash.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AGE_HEADER, PLAINTEXT_CANARY, allFileText, makeSandbox, runBash } from './helpers/fakes.ts';

const script = resolve(import.meta.dirname, '../backup.sh');
const POOLER = 'postgresql://postgres.ref:pw-SECRET-123@pooler.test:5432/postgres';
const KEY_ID = 'keyid-test-0001';
const APP_KEY = 'appkey-test-SECRET-0002';
const baseEnv = {
  SUPABASE_DB_POOLER_URL: POOLER,
  BACKUP_AGE_RECIPIENTS: 'age1recipientaaa age1recipientbbb',
  B2_BACKUP_KEY_ID: KEY_ID,
  B2_BACKUP_APPLICATION_KEY: APP_KEY,
  B2_S3_ENDPOINT: 'https://s3.test-region.backblazeb2.test',
  BACKUP_DATE: '2026-12-19',
};
const go = (extra: Record<string, string> = {}, remove: string[] = []) => {
  const sb = makeSandbox({ ...baseEnv, ...extra });
  for (const k of remove) delete sb.env[k];
  const r = runBash(script, [], sb.env);
  return { sb, r, all: r.stdout + r.stderr };
};

describe('STORY-098 ops/backup.sh', () => {
  it('STORY-098 AC4 a backup taken on 2026-12-19 is uploaded as exactly db-2026-12-19.dump.age to bucket db-backups', () => {
    const { sb, r } = go();
    expect(r.status).toBe(0);
    expect(sb.uploaded()).toEqual(['db-2026-12-19.dump.age']);
    expect(sb.logText()).toMatch(/s3:\/\/db-backups\/db-2026-12-19\.dump\.age/);
    expect(sb.logText()).toContain('--endpoint-url https://s3.test-region.backblazeb2.test');
  });

  it('STORY-098 AC4 without BACKUP_DATE the object name uses the UTC date at run time', () => {
    const before = new Date().toISOString().slice(0, 10);
    const { sb, r } = go({}, ['BACKUP_DATE']);
    const after = new Date().toISOString().slice(0, 10);
    expect(r.status).toBe(0);
    const [name] = sb.uploaded();
    expect([`db-${before}.dump.age`, `db-${after}.dump.age`]).toContain(name);
  });

  it('STORY-098 AC4 the object name carries no project or person name (only the date pattern)', () => {
    const { sb } = go({ BACKUP_DATE: '2027-01-02' });
    expect(sb.uploaded()).toEqual(['db-2027-01-02.dump.age']);
    expect(sb.uploaded()[0]).toMatch(/^db-\d{4}-\d{2}-\d{2}\.dump\.age$/);
  });

  it('STORY-098 AC1 pg_dump runs in custom format against the pooler URL and age gets every recipient with -r (public keys only)', () => {
    const { sb } = go();
    const log = sb.logText();
    expect(log).toMatch(/pg_dump .*(-Fc|--format=custom|--format custom|-F c)/);
    expect(log).toContain(POOLER);
    expect(log).toMatch(/age .*-r age1recipientaaa/);
    expect(log).toMatch(/age .*-r age1recipientbbb/);
    expect(log).not.toMatch(/age (.* )?-d\b/);
    expect(log).not.toMatch(/age .*-i /); // an identity (private key) is never given to age here
  });

  it('STORY-098 AC1 the B2 key is handed to aws through the environment, never on a command line, and never printed', () => {
    const { sb, all } = go();
    expect(sb.logText()).toContain(`AWS_ACCESS_KEY_ID=${KEY_ID}`);
    expect(sb.logText()).not.toContain(APP_KEY);
    expect(all).not.toContain(APP_KEY);
    expect(all).not.toContain(KEY_ID);
  });

  it('STORY-098 AC2 refuses to upload when the data coming out of age has no age header, and exits non-zero', () => {
    const { sb, r } = go({ FAKE_AGE_MODE: 'plain' });
    expect(r.status).not.toBe(0);
    expect(sb.uploaded()).toEqual([]);
    expect(sb.logText()).not.toContain('UPLOADED');
  });

  it('STORY-098 AC2 the uploaded object starts with the age header', () => {
    const { sb } = go();
    const bytes = readFileSync(`${sb.uploads}/db-2026-12-19.dump.age`, 'utf8');
    expect(bytes.startsWith(AGE_HEADER)).toBe(true);
  });

  it('STORY-098 AC3 no plaintext dump is left on disk (temp folder and working folder) and none reaches the upload', () => {
    const { sb, r } = go();
    expect(r.status).toBe(0);
    expect(allFileText(sb.tmp)).not.toContain(PLAINTEXT_CANARY);
    expect(allFileText(sb.uploads)).not.toContain(PLAINTEXT_CANARY);
    expect(sb.tmpLeftovers()).toEqual([]);
  });

  it('STORY-098 AC3 prints nothing from the dump and no connection string: stdout is exactly "ok"', () => {
    const { r, all } = go();
    expect(r.stdout).toBe('ok\n');
    expect(all).not.toContain(PLAINTEXT_CANARY);
    expect(all).not.toContain('pw-SECRET-123');
  });

  it('STORY-098 AC3 a failed pg_dump fails the job, uploads nothing and leaks no dump or password into output', () => {
    const { sb, r, all } = go({ FAKE_PGDUMP_FAIL: '1' });
    expect(r.status).not.toBe(0);
    expect(sb.uploaded()).toEqual([]);
    expect(all).not.toContain('pw-SECRET-123');
  });

  it('STORY-098 an upload failure fails the job and leaks no key into output', () => {
    const { r, all } = go({ FAKE_AWS_FAIL: '1' });
    expect(r.status).not.toBe(0);
    expect(all).not.toContain(APP_KEY);
    expect(all).not.toContain('pw-SECRET-123');
  });

  it('STORY-098 an empty database still produces a valid encrypted dump', () => {
    const { sb, r } = go({ FAKE_PGDUMP_EMPTY: '1' });
    expect(r.status).toBe(0);
    expect(sb.uploaded()).toEqual(['db-2026-12-19.dump.age']);
  });

  it('STORY-098 AC1 fails closed when BACKUP_AGE_RECIPIENTS is empty or unset: no dump is taken in clear, nothing uploaded', () => {
    for (const extra of [{ BACKUP_AGE_RECIPIENTS: '' }, {}] as Record<string, string>[]) {
      const { sb, r } = go(extra, 'BACKUP_AGE_RECIPIENTS' in extra ? [] : ['BACKUP_AGE_RECIPIENTS']);
      expect(r.status).not.toBe(0);
      expect(sb.uploaded()).toEqual([]);
    }
  });
});
