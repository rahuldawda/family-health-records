// STORY-069 AC2, security review L21: overlapping syncs wipe once, and a refused session (401 or 403) is "left", not "offline".
import { describe, expect, it } from 'vitest';
import { createGroupGuard } from '../src/index.ts';

const make = (read: () => Promise<string | null>) => {
  const calls: string[] = [];
  const guard = createGroupGuard({
    knownGroupId: 'g1',
    readGroupId: read,
    wipeLocal: async () => { calls.push('wipe'); },
    signOut: async () => { calls.push('signOut'); },
  });
  return { guard, calls };
};
const refused = (status: number) => Object.assign(new Error('refused for token abc.def'), { status });

describe('STORY-069 AC2 group guard hardening', () => {
  it('STORY-069 L21 two overlapping syncs share one run: one wipe, one sign-out, both answer left', async () => {
    const { guard, calls } = make(async () => { await Promise.resolve(); return 'g-new'; });
    const [a, b] = await Promise.all([guard.sync(), guard.sync()]);
    expect([a, b]).toEqual(['left', 'left']);
    expect(calls).toEqual(['wipe', 'signOut']);
  });

  it('STORY-069 L21 overlapping syncs while the person is still in the group do nothing', async () => {
    const { guard, calls } = make(async () => 'g1');
    expect(await Promise.all([guard.sync(), guard.sync()])).toEqual(['ok', 'ok']);
    expect(calls).toEqual([]);
  });

  it('STORY-069 L21 a read the server refused with 401 or 403 means left: wipe, then sign out', async () => {
    for (const status of [401, 403]) {
      const { guard, calls } = make(async () => { throw refused(status); });
      expect(await guard.sync(), String(status)).toBe('left');
      expect(calls).toEqual(['wipe', 'signOut']);
    }
  });

  it('STORY-069 L21 other failures (500, no status, a network error) stay offline and wipe nothing', async () => {
    for (const err of [refused(500), new Error('network down'), 'x', null]) {
      const { guard, calls } = make(async () => { throw err; });
      expect(await guard.sync()).toBe('offline');
      expect(calls).toEqual([]);
    }
  });

  it('STORY-069 L21 after an offline answer the next sync runs again (the shared run is cleared)', async () => {
    let online = false;
    const { guard } = make(async () => { if (!online) throw new Error('down'); return 'g1'; });
    expect(await guard.sync()).toBe('offline');
    online = true;
    expect(await guard.sync()).toBe('ok');
  });
});
