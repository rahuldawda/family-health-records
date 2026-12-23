// STORY-098 AC8 with STORY-101 AC12 and STORY-100 AC8: what the deletion job does NOT delete when the claim or the marker fails, and the step that finishes an under-18
// refusal. Fakes only: needs nothing from the network or Docker. The order of a successful run is in STORY-088.deletion-sequence.int.test.ts.
import { describe, expect, it } from 'vitest';
import { processDeletions, type DeletionDeps } from '../_shared/deletions.ts';

const PROFILE = (n: number): string => `c0000000-0000-4000-8000-00000000000${n}`;
const ACCOUNT = (n: number): string => `a0000000-0000-4000-8000-00000000000${n}`;
const NOW = new Date('2026-12-20T10:00:00.000Z');

function world(o: { profiles?: number[]; refusals?: number[]; claim?: (id: string) => boolean; marker?: (key: string) => boolean; complete?: (id: string) => boolean } = {}) {
  const calls: string[] = [];
  const markers: { key: string; body: string }[] = [];
  const deps: DeletionDeps = {
    listAccountsDue: async () => [],
    listProfilesDue: async () => (o.profiles ?? []).map(PROFILE),
    listRefusalsDue: async () => (o.refusals ?? []).map(ACCOUNT),
    objectsOfAccount: async () => [],
    objectsOfProfile: async (id) => { calls.push(`objects:${id.slice(-1)}`); return [{ storage_provider: 'r2', object_key: 'e0000000-0000-4000-8000-000000000001' }]; },
    deleteObject: async () => { calls.push('delete'); return true; },
    writeTombstone: async (key, body) => { calls.push('marker'); const ok = o.marker?.(key) ?? true; if (ok) markers.push({ key, body }); return ok; },
    claimProfile: async (id) => { calls.push(`claim:${id.slice(-1)}`); return o.claim?.(id) ?? true; },
    completeRefusal: async (id) => { calls.push(`refusal:${id.slice(-1)}`); return o.complete?.(id) ?? true; },
    purgeAccount: async () => true,
    purgeProfile: async (id) => { calls.push(`purge:${id.slice(-1)}`); return true; },
    overdue: async () => 0,
    now: () => NOW,
    log: () => undefined,
  };
  return { deps, calls, markers };
}
const fails = (): never => { throw new Error('down'); };

describe('STORY-098 AC8 a withdrawn profile: without the claim and the marker nothing is deleted', () => {
  it('STORY-098 AC8 the claim is refused (the withdrawal was undone): no marker, no file and no row is touched, and it is not a failure', async () => {
    const w = world({ profiles: [1], claim: () => false });
    expect(await processDeletions(w.deps)).toEqual({ processed: 0, failures: 0, overdue: 0 });
    expect(w.calls).toEqual(['claim:1']);
  });

  it('STORY-098 AC8 the claim cannot be made: a failure, nothing touched', async () => {
    const w = world({ profiles: [1], claim: fails });
    expect(await processDeletions(w.deps)).toEqual({ processed: 0, failures: 1, overdue: 0 });
    expect(w.calls).toEqual(['claim:1']);
  });

  it('STORY-098 AC8 the marker is not stored, refused or unreachable: no file and no row is deleted', async () => {
    for (const marker of [() => false, fails]) {
      const w = world({ profiles: [1], marker });
      expect(await processDeletions(w.deps)).toEqual({ processed: 0, failures: 1, overdue: 0 });
      expect(w.calls).toEqual(['claim:1', 'marker']);
    }
  });

  it('STORY-098 AC8 one profile failing does not stop the next', async () => {
    const w = world({ profiles: [1, 2], marker: (key) => !key.includes(PROFILE(1)) });
    expect(await processDeletions(w.deps)).toEqual({ processed: 1, failures: 1, overdue: 0 });
    expect(w.calls).toContain('purge:2');
    expect(w.calls).not.toContain('purge:1');
  });
});

describe('STORY-098 AC8 the job finishes an under-18 refusal that its request did not', () => {
  it('STORY-098 AC8 the marker first, then the rows; the marker holds the account id and the time only', async () => {
    const w = world({ refusals: [3] });
    expect(await processDeletions(w.deps)).toEqual({ processed: 1, failures: 0, overdue: 0 });
    expect(w.calls).toEqual(['marker', 'refusal:3']);
    expect(w.markers.map((m) => [m.key, JSON.parse(m.body) as unknown])).toEqual([[`tombstones/refused-${ACCOUNT(3)}.json`, { account_id: ACCOUNT(3), at: NOW.toISOString() }]]);
  });

  it('STORY-098 AC8 no marker, no deletion', async () => {
    for (const marker of [() => false, fails]) {
      const w = world({ refusals: [3], marker });
      expect(await processDeletions(w.deps)).toEqual({ processed: 0, failures: 1, overdue: 0 });
      expect(w.calls).toEqual(['marker']);
    }
  });

  it('STORY-098 AC8 the deletion fails: a failure for the run, and the next refusal is still tried', async () => {
    const w = world({ refusals: [3, 4], complete: (id) => (id === ACCOUNT(3) ? fails() : true) });
    expect(await processDeletions(w.deps)).toEqual({ processed: 1, failures: 1, overdue: 0 });
  });
});
