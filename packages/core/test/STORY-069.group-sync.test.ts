// STORY-069 AC2 and STORY-068: what the phone does when it asks which family the person is in. The guard itself is tested by apps/mobile/test/STORY-069.removed-member-wipe.test.ts.
import { describe, expect, it } from 'vitest';
import { syncGroupMembership, type GroupState, type KnownGroup } from '../src/index.ts';

function setup(o: { known?: KnownGroup | null; state: () => Promise<GroupState>; account?: string | null }) {
  const calls: string[] = [];
  let known = o.known ?? null;
  const out = () => syncGroupMembership({
    load: async () => known, save: async (k) => { calls.push('save'); known = k; }, clear: async () => { calls.push('wipe'); known = null; },
    accountId: async () => (o.account === undefined ? 'me' : o.account), readState: o.state, refreshSession: async () => 'refused', signOut: async () => { calls.push('signOut'); }, now: () => '2026-12-21T00:00:00Z',
  });
  return { out, calls, known: () => known };
}
const KNOWN: KnownGroup = { accountId: 'me', groupId: 'g1', since: '2026-12-01T00:00:00Z' };

describe('STORY-069 AC2 the phone asks which family the person is in', () => {
  it('STORY-069 AC2 removed by the owner: a different group and no approved leave wipes, then signs out, and says removed', async () => {
    const s = setup({ known: KNOWN, state: async () => ({ groupId: 'g-new', approvedLeaves: [] }) });
    expect(await s.out()).toBe('removed');
    expect(s.calls).toEqual(['wipe', 'signOut']);
  });
  it('STORY-069 AC2 the server says no group at all: the same', async () => {
    const s = setup({ known: KNOWN, state: async () => ({ groupId: null, approvedLeaves: [] }) });
    expect(await s.out()).toBe('removed');
    expect(s.calls).toEqual(['wipe', 'signOut']);
  });
  it('STORY-069 AC2 still in the same family: nothing happens', async () => {
    const s = setup({ known: KNOWN, state: async () => ({ groupId: 'g1', approvedLeaves: [] }) });
    expect(await s.out()).toBe('ok');
    expect(s.calls).toEqual([]);
  });
  it('STORY-069 AC2 offline: nothing is wiped and nothing is recorded', async () => {
    const s = setup({ known: KNOWN, state: async () => { throw new Error('down'); } });
    expect(await s.out()).toBe('offline');
    expect(s.calls).toEqual([]);
  });
  it('STORY-068 AC9 an approved leave of their own from the known family is not a removal: no wipe, no sign-out, the phone learns the new group', async () => {
    const s = setup({ known: KNOWN, state: async () => ({ groupId: 'g-new', approvedLeaves: [{ groupId: 'g1', decidedAt: '2026-12-20T00:00:00Z' }] }) });
    expect(await s.out()).toBe('moved');
    expect(s.calls).toEqual(['save']);
    expect(s.known()?.groupId).toBe('g-new');
  });
  it('STORY-069 AC2 an approved leave that is older than what the phone knows (an earlier stay in that family) does not excuse a removal', async () => {
    const s = setup({ known: KNOWN, state: async () => ({ groupId: 'g-new', approvedLeaves: [{ groupId: 'g1', decidedAt: '2026-11-01T00:00:00Z' }] }) });
    expect(await s.out()).toBe('removed');
  });
  it('STORY-069 AC2 an approved leave from some other family does not excuse a removal from this one', async () => {
    const s = setup({ known: KNOWN, state: async () => ({ groupId: 'g-new', approvedLeaves: [{ groupId: 'g0', decidedAt: '2026-12-20T00:00:00Z' }] }) });
    expect(await s.out()).toBe('removed');
  });
  it('STORY-069 AC2 the first sync records the family and wipes nothing; so does a different person on the same phone', async () => {
    const first = setup({ known: null, state: async () => ({ groupId: 'g1', approvedLeaves: [] }) });
    expect(await first.out()).toBe('learned');
    expect(first.known()).toEqual({ accountId: 'me', groupId: 'g1', since: '2026-12-21T00:00:00Z' });
    const other = setup({ known: { ...KNOWN, accountId: 'someone-else' }, state: async () => ({ groupId: 'g9', approvedLeaves: [] }) });
    expect(await other.out()).toBe('learned');
    expect(other.calls).toEqual(['save']);
  });
  it('STORY-069 AC2 with no session nothing is read and nothing is wiped', async () => {
    const s = setup({ known: KNOWN, account: null, state: async () => { throw new Error('should not be read'); } });
    expect(await s.out()).toBe('signed_out');
    expect(s.calls).toEqual([]);
  });
  it('STORY-069 AC2 a read the server refused (401 or 403) is a removal: wipe and sign out, once', async () => {
    for (const status of [401, 403]) {
      const s = setup({ known: KNOWN, state: async () => { throw Object.assign(new Error('refused'), { status }); } });
      expect(await s.out(), String(status)).toBe('removed');
      expect(s.calls, String(status)).toEqual(['wipe', 'signOut']);
    }
  });
  it('STORY-069 AC2 a 500, a 404 or a network error is offline: nothing is wiped', async () => {
    for (const err of [Object.assign(new Error('x'), { status: 500 }), Object.assign(new Error('x'), { status: 404 }), new Error('network'), Object.assign(new Error('x'), { status: 0 })]) {
      const s = setup({ known: KNOWN, state: async () => { throw err; } });
      expect(await s.out()).toBe('offline');
      expect(s.calls).toEqual([]);
    }
  });
  it('STORY-069 AC2 a refusal with nothing recorded, or for another account\'s record, wipes nothing', async () => {
    const refuse = async (): Promise<never> => { throw Object.assign(new Error('r'), { status: 401 }); };
    const none = setup({ known: null, state: refuse });
    expect(await none.out()).toBe('offline');
    const other = setup({ known: { ...KNOWN, accountId: 'someone-else' }, state: refuse });
    expect(await other.out()).toBe('offline');
    expect(none.calls.concat(other.calls)).toEqual([]);
  });
});

describe('STORY-051 a refused read is confirmed before anything is wiped', () => {
  const refusal = (status: number) => Object.assign(new Error('r'), { status });
  /** The first read is refused with 401; `second` is what the read after the refresh does. */
  async function confirmed(refresh: () => Promise<'refreshed' | 'refused' | 'no_answer'>, second: number | 'ok') {
    let reads = 0;
    const calls: string[] = [];
    const outcome = await syncGroupMembership({
      load: async () => KNOWN, save: async () => {}, clear: async () => { calls.push('wipe'); }, accountId: async () => 'me', refreshSession: refresh,
      readState: async () => { reads++; if (reads === 1) throw refusal(401); if (second !== 'ok') throw refusal(second); return { groupId: 'g1', approvedLeaves: [] }; },
      signOut: async () => { calls.push('signOut'); }, now: () => '2026-12-21T00:00:00Z',
    });
    return { outcome, calls, reads };
  }
  it('STORY-051 no answer from the refresh, or a refresh that throws: offline, one read, nothing wiped', async () => {
    for (const refresh of [async () => 'no_answer' as const, async (): Promise<never> => { throw new Error('x'); }]) expect(await confirmed(refresh, 'ok')).toEqual({ outcome: 'offline', calls: [], reads: 1 });
  });
  it('STORY-051 renewed, then: a good read is ok; 401 or a server error is offline; 403 is a removal', async () => {
    const renewed = async () => 'refreshed' as const;
    expect(await confirmed(renewed, 'ok')).toEqual({ outcome: 'ok', calls: [], reads: 2 });
    for (const s of [401, 500, 429]) expect(await confirmed(renewed, s), String(s)).toEqual({ outcome: 'offline', calls: [], reads: 2 });
    expect(await confirmed(renewed, 403)).toEqual({ outcome: 'removed', calls: ['wipe', 'signOut'], reads: 2 });
  });
});
