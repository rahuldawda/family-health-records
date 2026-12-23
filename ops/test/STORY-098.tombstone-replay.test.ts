// STORY-098 AC9 and the refusals of the replay step, with the listing, the markers and the database faked. The deletion itself is proven against a real database in
// STORY-098.tombstone-replay.int.test.ts.
import { describe, expect, it } from 'vitest';
import { markerDay, markersIn, psqlEnv, replayDeletions, type Marker, type ReplayDeps, type ReplayOptions } from '../restore.ts';

const ID = (n: number): string => `a0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const MARK = (n: number): string => `tombstones/${ID(n)}.json`;
const PROFILE_MARK = (n: number): string => `tombstones/profile-${ID(n)}.json`;
const REFUSED_MARK = (n: number): string => `tombstones/refused-${ID(n)}.json`;
const DUMP = 'db-2027-01-02.dump.age';
const NOW = new Date('2027-01-10T12:00:00Z');
const OPTIONS: ReplayOptions = { dumpKey: DUMP, apply: true, now: NOW };
const bodyOf = (key: string, at = '2027-01-05T10:00:00.000Z'): string => {
  const m = /^tombstones\/(?:(profile|refused)-)?(.*)\.json$/.exec(key)!;
  return JSON.stringify({ [m[1] === 'profile' ? 'profile_id' : 'account_id']: m[2], at });
};

function fake(keys: string[] | Error, answers: Partial<{ schema: string; said: string; undecided: string; fail: string; body: (key: string) => string }> = {}) {
  const scripts: string[] = [];
  const deps: ReplayDeps = {
    listKeys: async () => { if (keys instanceof Error) throw keys; return keys; },
    readMarker: async (key) => (answers.body ?? bodyOf)(key),
    sql: async (s) => {
      scripts.push(s);
      if (s.includes('schema_migrations')) return answers.schema ?? '1\n';
      if (answers.fail) throw new Error(answers.fail);
      // the replay and the check of unconfirmed deletions are one script; with no marker the check is the whole script
      return `${s.startsWith('begin;') ? answers.said ?? '' : ''}${answers.undecided ?? ''}`;
    },
  };
  return { deps, scripts };
}
const replayed = (scripts: string[]): string[] => scripts.filter((s) => s.startsWith('begin;'));

describe('STORY-098 AC9 the restore does not finish when the markers cannot be read', () => {
  it('STORY-098 AC9 an unreadable listing or marker fails and the database is not touched', async () => {
    const f = fake(new Error('s3_failed'));
    expect(await replayDeletions(f.deps, OPTIONS)).toEqual({ ok: false, code: 'listing_unreadable' });
    const g = fake([DUMP, MARK(1)], { body: () => { throw new Error('s3_failed'); } });
    expect(await replayDeletions(g.deps, OPTIONS)).toEqual({ ok: false, code: 'listing_unreadable' });
    expect([...f.scripts, ...g.scripts]).toEqual([]);
  });

  it('STORY-098 AC9 a listing with neither a dump nor a marker is not the backups bucket', async () => {
    for (const keys of [[], ['a0000000-0000-4000-8000-000000000001.pdf']]) {
      const f = fake(keys);
      expect(await replayDeletions(f.deps, OPTIONS)).toEqual({ ok: false, code: 'bucket_unexpected' });
      expect(f.scripts).toEqual([]);
    }
  });

  it('STORY-098 AC9 a marker name that is not as written stops the whole replay; nothing is skipped', async () => {
    for (const bad of ['tombstones/', 'tombstones/x.json', `tombstones/${ID(2)}`, `tombstones/${ID(2)}.txt`, `tombstones/${ID(2).toUpperCase()}.json`,
      `tombstones/old/${ID(2)}.json`, `tombstones/group-${ID(2)}.json`, "tombstones/'); drop table public.accounts; --.json", 'tombstones/2027-01-02.txt']) {
      const f = fake([DUMP, MARK(1), bad]);
      expect(await replayDeletions(f.deps, OPTIONS)).toEqual({ ok: false, code: 'marker_malformed' });
      expect(f.scripts).toEqual([]);
    }
  });

  it('STORY-098 AC9 a marker body that names another id, holds more, is not JSON or lies in the future stops the replay', async () => {
    const at = '2027-01-05T10:00:00.000Z';
    for (const bad of ['', 'x', 'null', JSON.stringify({ account_id: ID(2), at }), JSON.stringify({ profile_id: ID(1), at }), JSON.stringify({ account_id: ID(1), at, name: 'x' }),
      JSON.stringify({ account_id: ID(1), at: 'yesterday' }), JSON.stringify({ account_id: ID(1), at: '2027-01-11T10:00:00.000Z' })]) {
      const f = fake([DUMP, MARK(1)], { body: () => bad });
      expect(await replayDeletions(f.deps, OPTIONS), bad).toEqual({ ok: false, code: 'marker_malformed' });
      expect(f.scripts).toEqual([]);
    }
  });

  it('STORY-098 AC9 the name of the restored copy is needed', async () => {
    for (const dumpKey of ['', 'restore.dump', 'db-2027-1-2.dump.age']) {
      expect(await replayDeletions(fake([MARK(1)]).deps, { ...OPTIONS, dumpKey })).toEqual({ ok: false, code: 'config_missing' });
    }
  });
});

describe('STORY-098 AC8 the replay step', () => {
  it('STORY-098 AC8 one transaction for all markers, the three kinds, each marker once', async () => {
    const f = fake([DUMP, MARK(1), PROFILE_MARK(2), REFUSED_MARK(3), MARK(1)]);
    expect(await replayDeletions(f.deps, OPTIONS)).toEqual({ ok: true, notes: [] });
    const [script, ...more] = replayed(f.scripts);
    expect(more).toEqual([]);
    expect(script!.split(ID(1))).toHaveLength(2);
    for (const part of [`('account', '${ID(1)}'`, `('profile', '${ID(2)}'`, `('refused', '${ID(3)}'`, 'public.purge_account', 'public.complete_refusal', "'2027-01-02'::date"]) expect(script).toContain(part);
    expect(script!.trimEnd().endsWith('commit;')).toBe(true);
    expect(markersIn([MARK(1), MARK(1)])).toEqual({ markers: [{ kind: 'account', id: ID(1), key: MARK(1) }] });
    expect(markerDay({ kind: 'profile', id: ID(2), key: PROFILE_MARK(2) } satisfies Marker, bodyOf(PROFILE_MARK(2)), NOW)).toBe('2027-01-05');
  });

  it('STORY-098 AC8 without --apply it is a dry run: rolled back, and it says what it would do', async () => {
    const f = fake([DUMP, MARK(1)], { said: 'would_delete_accounts\n' });
    expect(await replayDeletions(f.deps, { ...OPTIONS, apply: false })).toEqual({ ok: true, notes: ['would_delete_accounts'] });
    expect(replayed(f.scripts)[0]!.trimEnd().endsWith('rollback;')).toBe(true);
  });

  it('STORY-098 AC8 an applied replay that claimed profiles says the deletion job must run', async () => {
    const f = fake([DUMP, PROFILE_MARK(2)], { said: 'would_delete_profiles\nfamily_without_owner\n' });
    expect(await replayDeletions(f.deps, OPTIONS)).toEqual({ ok: true, notes: ['run_deletion_job', 'family_without_owner'] });
  });

  it('STORY-098 AC8 dumps and no marker: nobody to delete, and it passes', async () => {
    const f = fake([DUMP]);
    expect(await replayDeletions(f.deps, OPTIONS)).toEqual({ ok: true, notes: [] });
    expect(replayed(f.scripts)).toEqual([]);
  });

  it('STORY-098 AC8 a deletion in the copy that no marker confirms is named, with or without markers', async () => {
    for (const keys of [[DUMP], [DUMP, MARK(1)]]) {
      const f = fake(keys, { undecided: 'decided_without_marker\n' });
      expect(await replayDeletions(f.deps, OPTIONS)).toEqual({ ok: true, notes: ['decided_without_marker'] });
    }
  });

  it('STORY-098 AC9 the unconfirmed deletions are looked for before the commit, so a failure there keeps nothing', async () => {
    const f = fake([MARK(1)]);
    await replayDeletions(f.deps, { ...OPTIONS, apply: true });
    expect(f.scripts).toHaveLength(2);
    const [script] = replayed(f.scripts);
    expect(script!.indexOf('decided_without_marker')).toBeGreaterThan(0);
    expect(script!.indexOf('decided_without_marker')).toBeLessThan(script!.indexOf('commit;'));
  });

  it('STORY-098 AC9 a copy more than 30 days old is refused and nothing is read; 30 days passes', async () => {
    const at = (day: string) => ({ ...OPTIONS, now: new Date(`${day}T23:59:00Z`) });
    const f = fake([DUMP, MARK(1)], { body: (key) => bodyOf(key, '2027-01-03T10:00:00.000Z') });
    expect(await replayDeletions(f.deps, at('2027-02-02'))).toEqual({ ok: false, code: 'copy_too_old' });
    expect(f.scripts).toEqual([]);
    expect(await replayDeletions(f.deps, at('2027-02-01'))).toEqual({ ok: true, notes: [] });
  });

  it('STORY-098 AC8 a restored schema older than the functions it needs is refused', async () => {
    const f = fake([MARK(1)], { schema: '0\n' });
    expect(await replayDeletions(f.deps, OPTIONS)).toEqual({ ok: false, code: 'schema_too_old' });
    expect(replayed(f.scripts)).toEqual([]);
  });

  it('STORY-098 AC9 a database error answers a fixed word, never its message', async () => {
    expect(await replayDeletions(fake([MARK(1)], { fail: `ERROR: ${ID(1)}` }).deps, OPTIONS)).toEqual({ ok: false, code: 'database_failed' });
    expect(await replayDeletions(fake([MARK(1)], { fail: 'marker_conflict' }).deps, OPTIONS)).toEqual({ ok: false, code: 'marker_conflict' });
  });

  it('STORY-098 AC8 the connection goes to psql in the environment, password and certificate file included; nothing but a postgres URL is taken', () => {
    expect(psqlEnv('postgresql://postgres.ref:p%40ss@db.example.test:5432/postgres?sslmode=verify-full&sslrootcert=%2Ftmp%2Fca.crt')).toEqual({
      PGHOST: 'db.example.test', PGPORT: '5432', PGUSER: 'postgres.ref', PGPASSWORD: 'p@ss', PGDATABASE: 'postgres', PGSSLMODE: 'verify-full', PGSSLROOTCERT: '/tmp/ca.crt',
    });
    expect(() => psqlEnv('')).toThrow();
    expect(() => psqlEnv('https://example.test')).toThrow();
    expect(() => psqlEnv('postgresql:///postgres')).toThrow();
  });

  it('STORY-098 AC8 a database that is not on this computer is reached only with the certificate checked', () => {
    for (const url of ['postgresql://u:p@db.example.test/postgres', 'postgresql://u:p@db.example.test/postgres?sslmode=require', 'postgresql://u:p@127.0.0.1.example.test/postgres']) {
      expect(() => psqlEnv(url), url).toThrow();
    }
    for (const host of ['localhost', '127.0.0.1', '[::1]']) expect(psqlEnv(`postgresql://u:p@${host}:54322/postgres`).PGPORT).toBe('54322');
  });
});
