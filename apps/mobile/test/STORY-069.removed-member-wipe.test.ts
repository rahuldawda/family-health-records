// STORY-069 AC2: a removed member's phone is told on its next sync, signs out of the group view and wipes what the app stores at that time (the session).
// The encrypted offline cache (STORY-079, STORY-080) is not built yet; STORY-080 AC5 tests its wipe. Contract: packages/core/src/group-guard.ts, exported from @fhr/core,
// docs/testing/SLICE4B_ACCEPTANCE.md section S4-6.
//   createGroupGuard({ knownGroupId, readGroupId(), wipeLocal(), signOut() }) -> { sync(): Promise<'ok' | 'left' | 'offline'> }
//   readGroupId() is the group the server now says the signed-in person belongs to (null if none); it throws when there is no connection.
//   After a removal the person is the owner of a NEW group (STORY-068 AC6), so "removed" means: the group is not the one this phone knew.
import { describe, expect, it } from 'vitest';
import { createGroupGuard } from '@fhr/core';

function setup(o: { now: () => Promise<string | null>; wipe?: () => Promise<void>; out?: () => Promise<void> }) {
  const calls: string[] = [];
  const guard = createGroupGuard({
    knownGroupId: 'g1',
    readGroupId: o.now,
    wipeLocal: async () => { calls.push('wipe'); await o.wipe?.(); },
    signOut: async () => { calls.push('signOut'); await o.out?.(); },
  });
  return { guard, calls };
}

describe('STORY-069 AC2 the phone of a removed member', () => {
  it('STORY-069 AC2 when the server names a different group, the phone wipes what it stores and then signs out, once, and says "left"', async () => {
    const { guard, calls } = setup({ now: async () => 'g-new' });
    expect(await guard.sync()).toBe('left');
    expect(calls).toEqual(['wipe', 'signOut']);
    expect(await guard.sync(), 'a second sync does not wipe or sign out again').toBe('left');
    expect(calls).toEqual(['wipe', 'signOut']);
  });

  it('STORY-069 AC2 when the server says the person belongs to no group at all, the same happens', async () => {
    const { guard, calls } = setup({ now: async () => null });
    expect(await guard.sync()).toBe('left');
    expect(calls).toEqual(['wipe', 'signOut']);
  });

  it('STORY-069 AC2 while the person is still in the same group nothing is wiped and nobody is signed out', async () => {
    const { guard, calls } = setup({ now: async () => 'g1' });
    expect(await guard.sync()).toBe('ok');
    expect(calls).toEqual([]);
  });

  it('STORY-069 offline edge: with no connection nothing is wiped (the cache stays until the phone next connects) and the answer is "offline"', async () => {
    const { guard, calls } = setup({ now: async () => { throw new Error('network down'); } });
    expect(await guard.sync()).toBe('offline');
    expect(calls).toEqual([]);
  });

  it('STORY-069 AC2 the sign-out still happens when the wipe fails, so a failed wipe never leaves a signed-in removed member', async () => {
    const { guard, calls } = setup({ now: async () => 'g-new', wipe: async () => { throw new Error('disk'); } });
    expect(await guard.sync()).toBe('left');
    expect(calls).toEqual(['wipe', 'signOut']);
  });

  it('STORY-069 AC2 a later sync after the connection returns does the wipe: offline first, then removed', async () => {
    let online = false;
    const { guard, calls } = setup({ now: async () => { if (!online) throw new Error('down'); return 'g-new'; } });
    expect(await guard.sync()).toBe('offline');
    online = true;
    expect(await guard.sync()).toBe('left');
    expect(calls).toEqual(['wipe', 'signOut']);
  });

  it('STORY-069 AC2 nothing about the person or the group is put in an error: a thrown read is never rethrown or logged with ids', async () => {
    const errors: unknown[] = [];
    const orig = console.error;
    console.error = (...a: unknown[]) => { errors.push(a); };
    try {
      const { guard } = setup({ now: async () => { throw new Error('token abc.def.ghi for g1'); } });
      await expect(guard.sync()).resolves.toBe('offline');
    } finally { console.error = orig; }
    expect(JSON.stringify(errors)).not.toMatch(/abc\.def|g1/);
  });
});
