// STORY-088 AC4, AC5, AC6 and the edge cases "a storage delete fails", with fakes for the database, the provider and the tombstone store (slice 4, PR S4-10). Needs nothing from the network or Docker.
// Module under test: backend/supabase/functions/_shared/deletions.ts (no Deno globals, no console), exporting
//   processDeletions(deps): Promise<{ processed: number; failures: number; overdue: number }>
//   tombstoneFor(accountId, at: Date): { key: string; body: string }
//   deletionResult(outcome): { status: number; body: Record<string, number | string> }
// deps = { listAccountsDue(), listProfilesDue(), objectsOfAccount(id), objectsOfProfile(id), deleteObject(provider, key) -> boolean, writeTombstone(key, body) -> boolean,
//          purgeAccount(id) -> boolean, purgeProfile(id) -> boolean, overdue() -> number, now() -> Date, log(event, fields) }. Contract: docs/testing/s4/S4-10.md.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { deletionResult, processDeletions, tombstoneFor } from '../_shared/deletions.ts';

type Obj = { storage_provider: 'r2' | 'b2'; object_key: string };
const ACC = (n: number) => `a0000000-0000-0000-0000-00000000000${n}`;
const PRO = (n: number) => `c0000000-0000-0000-0000-00000000000${n}`;
const KEY = (a: number, n: number) => `e0000000-0000-0000-0000-0000000${a}00000${n}`.slice(0, 36);
const NOW = new Date('2026-12-20T10:00:00.000Z');
const LOG_FIELDS = ['appVersion', 'count', 'durationMs', 'errorCode'];

function world(o: { accounts?: number[]; profiles?: number[]; objects?: Record<string, Obj[]>; badObject?: (k: string) => boolean | Error; badTombstone?: boolean | Error; purged?: (id: string) => boolean | Error; overdue?: number | Error; listError?: boolean } = {}) {
  const calls: string[] = []; const logs: { event: string; fields: Record<string, unknown> }[] = []; const tombstones: { key: string; body: string }[] = [];
  const objs = o.objects ?? {};
  const deps = {
    listAccountsDue: async () => { calls.push('listAccounts'); if (o.listError) throw new Error('db down'); return (o.accounts ?? []).map(ACC); },
    listProfilesDue: async () => { calls.push('listProfiles'); return (o.profiles ?? []).map(PRO); },
    objectsOfAccount: async (id: string) => { calls.push(`objects:${id.slice(-1)}`); return objs[id] ?? []; },
    objectsOfProfile: async (id: string) => { calls.push(`objectsP:${id.slice(-1)}`); return objs[id] ?? []; },
    deleteObject: async (p: string, k: string) => { calls.push(`delete:${p}:${k.slice(-2)}`); const r = o.badObject?.(k) ?? true; if (r instanceof Error) throw r; return r; },
    writeTombstone: async (key: string, body: string) => { calls.push(`tombstone:${key.slice(-6, -5)}`); const r = o.badTombstone ?? false; if (r instanceof Error) throw r; if (r === true) return false; tombstones.push({ key, body }); return true; },
    purgeAccount: async (id: string) => { calls.push(`purgeA:${id.slice(-1)}`); const r = o.purged?.(id) ?? true; if (r instanceof Error) throw r; return r; },
    claimProfile: async (id: string) => { calls.push(`claim:${id.slice(-1)}`); return true; },
    listRefusalsDue: async () => [] as string[],
    completeRefusal: async () => true,
    purgeProfile: async (id: string) => { calls.push(`purgeP:${id.slice(-1)}`); const r = o.purged?.(id) ?? true; if (r instanceof Error) throw r; return r; },
    overdue: async () => { calls.push('overdue'); const r = o.overdue ?? 0; if (r instanceof Error) throw r; return r; },
    now: () => NOW,
    log: (event: string, fields: Record<string, unknown> = {}) => { logs.push({ event, fields }); },
  };
  return { deps, calls, logs, tombstones };
}
const obj = (a: number, n: number, p: 'r2' | 'b2' = 'r2'): Obj => ({ storage_provider: p, object_key: KEY(a, n) });
afterEach(() => vi.restoreAllMocks());

describe('STORY-088 AC4 the order: every file, then the tombstone, then the rows', () => {
  it('STORY-088 AC4, AC6 one account: its files are deleted, the tombstone is written, then the database purge; the overdue check comes last', async () => {
    const w = world({ accounts: [1], objects: { [ACC(1)]: [obj(1, 1), obj(1, 2, 'b2')] } });
    const r = await processDeletions(w.deps as never);
    expect(w.calls).toEqual(['listAccounts', 'listProfiles', 'objects:1', `delete:r2:${KEY(1, 1).slice(-2)}`, `delete:b2:${KEY(1, 2).slice(-2)}`, 'tombstone:1', 'purgeA:1', 'overdue']);
    expect(r).toEqual({ processed: 1, failures: 0, overdue: 0 });
  });

  it('STORY-088 AC4, STORY-098 AC8 a withdrawn profile: claimed, its tombstone, its files, then the purge', async () => {
    const w = world({ profiles: [7], objects: { [PRO(7)]: [obj(7, 1)] } });
    const r = await processDeletions(w.deps as never);
    expect(w.calls).toEqual(['listAccounts', 'listProfiles', 'claim:7', 'tombstone:7', 'objectsP:7', `delete:r2:${KEY(7, 1).slice(-2)}`, 'purgeP:7', 'overdue']);
    expect(w.tombstones.map((t) => [t.key, JSON.parse(t.body)])).toEqual([[`tombstones/profile-${PRO(7)}.json`, { profile_id: PRO(7), at: NOW.toISOString() }]]);
    expect(r.processed).toBe(1);
  });

  it('STORY-088 edge: an account with no files goes straight to its tombstone and purge', async () => {
    const w = world({ accounts: [2] });
    expect(await processDeletions(w.deps as never)).toEqual({ processed: 1, failures: 0, overdue: 0 });
    expect(w.calls.filter((c) => c.startsWith('delete'))).toEqual([]);
    expect(w.tombstones).toHaveLength(1);
  });

  it('STORY-088 AC5 nothing due: no provider call, no tombstone, no purge, still the overdue check, and {processed: 0}', async () => {
    const w = world();
    expect(await processDeletions(w.deps as never)).toEqual({ processed: 0, failures: 0, overdue: 0 });
    expect(w.calls).toEqual(['listAccounts', 'listProfiles', 'overdue']);
  });
});

describe('STORY-088 AC4 a failed storage delete keeps the account, and the job goes on', () => {
  it('STORY-088 AC4 the provider says no for one file: that account is not purged, no tombstone is written for it, it is a failure, and the other account is processed', async () => {
    const w = world({ accounts: [1, 2], objects: { [ACC(1)]: [obj(1, 1), obj(1, 2)], [ACC(2)]: [obj(2, 1)] }, badObject: (k) => k === KEY(1, 2) ? false : true });
    const r = await processDeletions(w.deps as never);
    expect(w.calls).not.toContain('purgeA:1');
    expect(w.calls).not.toContain('tombstone:1');
    expect(w.calls).toContain('purgeA:2');
    expect(r).toEqual({ processed: 1, failures: 1, overdue: 0 });
  });

  it('STORY-088 AC4 a provider that throws (unreachable) is the same: the request is not marked complete (the purge is not called), the account stays for tomorrow', async () => {
    const w = world({ accounts: [1], objects: { [ACC(1)]: [obj(1, 1)] }, badObject: () => new TypeError('fetch failed') });
    const r = await processDeletions(w.deps as never);
    expect(w.calls.filter((c) => c.startsWith('purge') || c.startsWith('tombstone'))).toEqual([]);
    expect(r).toEqual({ processed: 0, failures: 1, overdue: 0 });
  });

  it('STORY-088 AC4 the files after a failing one are still tried (a re-run has less to do; the provider treats a missing object as deleted)', async () => {
    const w = world({ accounts: [1], objects: { [ACC(1)]: [obj(1, 1), obj(1, 2), obj(1, 3)] }, badObject: (k) => k === KEY(1, 1) ? false : true });
    await processDeletions(w.deps as never);
    expect(w.calls.filter((c) => c.startsWith('delete')).length).toBe(3);
  });

  it('STORY-088 AC4, AC6 the tombstone cannot be written: the account is not purged (a deleted account with no tombstone could come back from a restore), and it is a failure', async () => {
    const w = world({ accounts: [1], objects: { [ACC(1)]: [obj(1, 1)] }, badTombstone: true });
    const r = await processDeletions(w.deps as never);
    expect(w.calls).not.toContain('purgeA:1');
    expect(r).toEqual({ processed: 0, failures: 1, overdue: 0 });
    const t = world({ accounts: [1], badTombstone: new Error('b2 down') });
    expect(await processDeletions(t.deps as never)).toEqual({ processed: 0, failures: 1, overdue: 0 });
  });

  it('STORY-088 AC4 the database purge throws after the files and the tombstone: a failure, the next account is still tried', async () => {
    const w = world({ accounts: [1, 2], purged: (id) => id === ACC(1) ? new Error('boom') : true });
    expect(await processDeletions(w.deps as never)).toEqual({ processed: 1, failures: 1, overdue: 0 });
  });

  it('STORY-088 AC4 the purge says false (the request was cancelled or is not due): not processed and not a failure', async () => {
    const w = world({ accounts: [1], purged: () => false });
    expect(await processDeletions(w.deps as never)).toEqual({ processed: 0, failures: 0, overdue: 0 });
  });

  it('STORY-088 AC4 each subject is tried once per run (no retry inside a run)', async () => {
    const w = world({ accounts: [1], objects: { [ACC(1)]: [obj(1, 1)] }, badObject: () => false });
    await processDeletions(w.deps as never);
    expect(w.calls.filter((c) => c.startsWith('delete')).length).toBe(1);
  });

  it('STORY-088 AC4 a list that cannot be read is an error for the caller, and nothing is deleted', async () => {
    const w = world({ accounts: [1], listError: true });
    await expect(processDeletions(w.deps as never)).rejects.toThrow();
    expect(w.calls).toEqual(['listAccounts']);
  });
});

describe('STORY-088 AC6 the tombstone holds the account id and the time, and nothing else', () => {
  it('STORY-088 AC6 tombstoneFor: key tombstones/<account uuid>.json, body a JSON object with exactly account_id and at', () => {
    const t = tombstoneFor(ACC(1), NOW);
    expect(t.key).toBe(`tombstones/${ACC(1)}.json`);
    expect(JSON.parse(t.body)).toEqual({ account_id: ACC(1), at: '2026-12-20T10:00:00.000Z' });
    expect(Object.keys(JSON.parse(t.body)).sort()).toEqual(['account_id', 'at']);
  });

  it('STORY-088 AC6 the body holds no name, email, document id, object key or health word, whatever is in the world', async () => {
    const w = world({ accounts: [1], objects: { [ACC(1)]: [obj(1, 1)] } });
    await processDeletions(w.deps as never);
    expect(w.tombstones).toHaveLength(1);
    const text = w.tombstones[0]!.body + w.tombstones[0]!.key;
    expect(text).not.toContain(KEY(1, 1));
    expect(text).not.toMatch(/@|name|email|document|profile|mg\/dL/i);
    expect(Object.keys(JSON.parse(w.tombstones[0]!.body)).sort()).toEqual(['account_id', 'at']);
  });

  it('STORY-088 AC6 an id that is not a uuid is refused: no key with a path or a name can be made', () => {
    for (const bad of ['', '../x', 'Rahul Sharma', 'a0000000-0000-0000-0000-00000000000', `${ACC(1)}/../../x`]) expect(() => tombstoneFor(bad, NOW), bad).toThrow();
  });

  it('STORY-088 AC6 one tombstone per purged account, written once per run', async () => {
    const w = world({ accounts: [1, 2, 3] });
    await processDeletions(w.deps as never);
    expect(w.tombstones.map((t) => t.key).sort()).toEqual([1, 2, 3].map((n) => `tombstones/${ACC(n)}.json`).sort());
  });
});

describe('STORY-088 AC5 the health check, and the answer', () => {
  it('STORY-088 AC5 the overdue count is read after the loop; a count that cannot be read counts as overdue', async () => {
    const w = world({ accounts: [1] });
    await processDeletions(w.deps as never);
    expect(w.calls.at(-1)).toBe('overdue');
    expect((await processDeletions(world({ overdue: new Error('db down') }).deps as never)).overdue).toBeGreaterThan(0);
  });

  it.each([
    [{ processed: 3, failures: 0, overdue: 0 }, 200, { processed: 3 }],
    [{ processed: 0, failures: 0, overdue: 0 }, 200, { processed: 0 }],
    [{ processed: 2, failures: 1, overdue: 0 }, 500, { error: 'deletion_incomplete', processed: 2, failures: 1, overdue: 0 }],
    [{ processed: 0, failures: 0, overdue: 2 }, 500, { error: 'deletion_incomplete', processed: 0, failures: 0, overdue: 2 }],
  ])('STORY-088 AC5 the answer for %j is %i %j (a red run, whole numbers only)', (outcome, status, body) => {
    expect(deletionResult(outcome)).toEqual({ status, body });
  });
});

describe('STORY-096 nothing that identifies a person leaves the module', () => {
  it('STORY-096 log events carry a code and the allowed fields only: no account id, profile id, object key or error text', async () => {
    const w = world({ accounts: [1, 2], profiles: [7], objects: { [ACC(1)]: [obj(1, 1)] }, badObject: () => new TypeError('fetch failed for e0000000'), purged: (id) => id === ACC(2) ? new Error('Rahul Sharma LDL 187') : true });
    await processDeletions(w.deps as never);
    expect(w.logs.length).toBeGreaterThan(0);
    for (const l of w.logs) { expect(l.event).toMatch(/^[a-z][a-z0-9_.]{0,63}$/); for (const k of Object.keys(l.fields)) expect(LOG_FIELDS, k).toContain(k); }
    const text = JSON.stringify(w.logs);
    for (const id of [ACC(1), ACC(2), PRO(7), KEY(1, 1)]) expect(text).not.toContain(id);
    expect(text).not.toMatch(/Rahul|fetch failed/);
  });

  it('STORY-096 the module prints nothing of its own', async () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => undefined));
    await processDeletions(world({ accounts: [1, 2], badObject: () => false, objects: { [ACC(1)]: [obj(1, 1)] } }).deps as never);
    expect(spies.flatMap((s) => s.mock.calls)).toEqual([]);
  });
});
