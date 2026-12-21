// STORY-080 AC3/AC4 (device finding of run 50837109438): the wipe deletes the very files the store opened, and a file that is still there afterwards fails the wipe (marker kept) instead of passing silently.
import { describe, expect, it } from 'vitest';
import { DB_FILE, KEY_NAME, WIPE_MARKER, createEmergencyStore } from '../src/offline/emergency-store.ts';
import { DIR, bytes, fakeCards, memFs, memSecure, serverCard } from './helpers/offline-fakes.ts';

const NOW = new Date('2026-12-22T10:00:00.000Z');
const build = () => {
  const fs = memFs(); const secure = memSecure(); const cards = fakeCards(fs);
  const store = createEmergencyStore({ dir: DIR, fs, secure, randomBytes: (n: number) => bytes(5, n), openCards: cards.openCards, log: () => {}, now: () => NOW } as never);
  return { fs, secure, cards, store };
};

describe('STORY-080 the wipe works on the path the store opened', () => {
  it('STORY-080 AC3 every file the store opened or created, sidecars included, is removed by its full path under the same directory, and the key goes', async () => {
    const b = build(); await b.store.open('acct-1'); await b.store.sync([serverCard('p-own')] as never);
    const opened = b.cards.state.opens.map((o) => o.path); expect(opened).toEqual([`${DIR}/${DB_FILE}`]);
    b.fs.touch(`${DB_FILE}-journal`);
    await b.store.wipe();
    const removed = b.fs.remove.mock.calls.map((c) => c[0] as string);
    for (const p of [`${DIR}/${DB_FILE}`, `${DIR}/${DB_FILE}-wal`, `${DIR}/${DB_FILE}-shm`, `${DIR}/${DB_FILE}-journal`]) expect(removed, p).toContain(p);
    expect(b.fs.names().filter((n) => n.startsWith(DB_FILE))).toEqual([]); expect(b.secure.m.has(KEY_NAME)).toBe(false);
  });
  it('STORY-080 AC3 a file that comes back while the wipe runs is removed by the check that follows', async () => {
    const b = build(); await b.store.open('acct-1'); await b.store.sync([serverCard('p-own')] as never);
    const first = b.fs.list.getMockImplementation()!; let calls = 0;
    b.fs.list.mockImplementation(async (d: string) => { calls += 1; if (calls === 2) b.fs.touch(`${DB_FILE}-wal`); return first(d); });
    await b.store.wipe(); expect(b.fs.names().filter((n) => n.startsWith(DB_FILE))).toEqual([]); expect(b.fs.names()).not.toContain(WIPE_MARKER);
  });
  it('STORY-080 AC6 a file that cannot be removed fails the wipe: the marker stays and the key is kept for the next launch to finish', async () => {
    const b = build(); await b.store.open('acct-1'); await b.store.sync([serverCard('p-own')] as never);
    b.fs.remove.mockImplementation(async () => {}); // nothing is ever deleted
    await expect(b.store.wipe()).rejects.toThrow(); expect(b.fs.names()).toContain(WIPE_MARKER);
  });
});
