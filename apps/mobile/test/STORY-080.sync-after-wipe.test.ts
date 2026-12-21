// STORY-080 AC3 (security Medium, L-B3-4): a sync that was under way when the person signed out writes nothing after the wipe: no database file, no sidecar, no key.
import { describe, expect, it } from 'vitest';
import { DB_FILE, KEY_NAME, WIPE_MARKER, createEmergencyStore } from '../src/offline/emergency-store.ts';
import { DIR, bytes, fakeCards, memFs, memSecure, serverCard } from './helpers/offline-fakes.ts';

const NOW = new Date('2026-12-22T10:00:00.000Z');
function build(hold?: { on: 'get' | 'set' | 'open'; gate: Promise<void> }) {
  const fs = memFs(); const base = memSecure(); const cards = fakeCards(fs);
  const secure = {
    ...base,
    get: async (n: string) => { const v = await base.get(n); if (hold?.on === 'get') await hold.gate; return v; },
    set: async (n: string, v: string) => { if (hold?.on === 'set') await hold.gate; return base.set(n, v); },
  };
  const openCards = async (path: string, key: string) => { if (hold?.on === 'open') await hold.gate; return cards.openCards(path, key); };
  const store = createEmergencyStore({ dir: DIR, fs, secure: secure as never, randomBytes: (n: number) => bytes(5, n), openCards: openCards as never, log: () => {}, now: () => NOW } as never);
  return { fs, secure: base, store };
}
const nothingLeft = (b: ReturnType<typeof build>) => {
  expect(b.fs.names().filter((n) => n.startsWith(DB_FILE))).toEqual([]); expect(b.secure.m.has(KEY_NAME)).toBe(false); expect(b.fs.names()).not.toContain(WIPE_MARKER);
};

describe('STORY-080 AC3 a sync cannot write after a wipe', () => {
  it('STORY-080 AC3 the server answer arrives after the wipe: the sync is refused and no file or key is made', async () => {
    const b = build(); await b.store.open('acct-1'); await b.store.wipe();
    await expect(b.store.sync([serverCard('p-own')] as never)).rejects.toThrow(); nothingLeft(b);
  });
  for (const on of ['get', 'set', 'open'] as const) {
    it(`STORY-080 AC3 sign-out while the key or file is being made (${on}): no database file, no sidecar and no key remain`, async () => {
      let release: () => void = () => {}; const gate = new Promise<void>((r) => { release = r; });
      const b = build({ on, gate }); await b.store.open('acct-1');
      const pending = b.store.sync([serverCard('p-own')] as never);
      await new Promise((r) => setTimeout(r, 5));
      await b.store.wipe(); release();
      expect(await pending).toBe(false); nothingLeft(b);
    });
  }
});
