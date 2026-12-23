// STORY-098 AC9 and the refusals of the replay step, with the listing and the database faked. The deletion itself is proven against a real database in
// STORY-098.tombstone-replay.int.test.ts.
import { describe, expect, it } from 'vitest';
import { deletedAccounts, psqlEnv, replayDeletions, type ReplayDeps } from '../restore.ts';

const ID = (n: number): string => `a0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const MARK = (n: number): string => `tombstones/${ID(n)}.json`;
const DUMP = 'db-2027-01-02.dump.age';

function fake(keys: string[] | Error, answers: Partial<{ schema: string; ownerless: string; fail: boolean }> = {}) {
  const scripts: string[] = [];
  const deps: ReplayDeps = {
    listKeys: async () => { if (keys instanceof Error) throw keys; return keys; },
    sql: async (s) => {
      scripts.push(s);
      if (answers.fail && s.startsWith('begin;')) throw new Error(`ERROR: ${ID(1)}`);
      if (s.includes('schema_migrations')) return answers.schema ?? '1\n';
      if (s.includes('public.groups')) return answers.ownerless ?? '0\n';
      return '';
    },
  };
  return { deps, scripts };
}

describe('STORY-098 AC9 the restore does not finish when the markers cannot be read', () => {
  it('STORY-098 AC9 an unreadable listing fails and the database is not touched', async () => {
    const f = fake(new Error('s3_failed'));
    expect(await replayDeletions(f.deps)).toEqual({ ok: false, code: 'listing_unreadable' });
    expect(f.scripts).toEqual([]);
  });

  it('STORY-098 AC9 a listing with neither a dump nor a marker is not the backups bucket', async () => {
    for (const keys of [[], ['a0000000-0000-4000-8000-000000000001.pdf']]) {
      const f = fake(keys);
      expect(await replayDeletions(f.deps)).toEqual({ ok: false, code: 'bucket_unexpected' });
      expect(f.scripts).toEqual([]);
    }
  });

  it('STORY-098 AC9 a marker that is not as the job writes it stops the whole replay; nothing is skipped', async () => {
    for (const bad of ['tombstones/', 'tombstones/x.json', `tombstones/${ID(2)}`, `tombstones/${ID(2)}.txt`, `tombstones/${ID(2).toUpperCase()}.json`,
      `tombstones/old/${ID(2)}.json`, "tombstones/'); drop table public.accounts; --.json", 'tombstones/2027-01-02.txt']) {
      const f = fake([DUMP, MARK(1), bad]);
      expect(await replayDeletions(f.deps)).toEqual({ ok: false, code: 'marker_malformed' });
      expect(f.scripts).toEqual([]);
    }
  });
});

describe('STORY-098 AC8 the replay step', () => {
  it('STORY-098 AC8 one transaction for all markers, each id once (two versions of one marker)', async () => {
    const f = fake([DUMP, MARK(1), MARK(2), MARK(1)]);
    expect(await replayDeletions(f.deps)).toEqual({ ok: true, familyWithoutOwner: false });
    const replay = f.scripts.filter((s) => s.startsWith('begin;'));
    expect(replay).toHaveLength(1);
    expect(replay[0]!.split(ID(1))).toHaveLength(2);
    expect(replay[0]).toContain('public.purge_account');
    expect(deletedAccounts([MARK(1), MARK(1)])).toEqual({ ids: [ID(1)] });
  });

  it('STORY-098 AC8 dumps and no marker: nobody to delete, and it passes', async () => {
    const f = fake([DUMP]);
    expect(await replayDeletions(f.deps)).toEqual({ ok: true, familyWithoutOwner: false });
    expect(f.scripts.some((s) => s.startsWith('begin;'))).toBe(false);
  });

  it('STORY-098 AC8 a restored schema older than the purge it needs is refused', async () => {
    const f = fake([MARK(1)], { schema: '0\n' });
    expect(await replayDeletions(f.deps)).toEqual({ ok: false, code: 'schema_too_old' });
    expect(f.scripts.some((s) => s.startsWith('begin;'))).toBe(false);
  });

  it('STORY-098 AC9 a database error answers a fixed word, never its message', async () => {
    expect(await replayDeletions(fake([MARK(1)], { fail: true }).deps)).toEqual({ ok: false, code: 'database_failed' });
  });

  it('STORY-098 AC8 the connection goes to psql in the environment, password included; nothing but a postgres URL is taken', () => {
    expect(psqlEnv('postgresql://postgres.ref:p%40ss@db.example.test:5432/postgres?sslmode=require')).toEqual({
      PGHOST: 'db.example.test', PGPORT: '5432', PGUSER: 'postgres.ref', PGPASSWORD: 'p@ss', PGDATABASE: 'postgres', PGSSLMODE: 'require',
    });
    expect(() => psqlEnv('')).toThrow();
    expect(() => psqlEnv('https://example.test')).toThrow();
  });
});
