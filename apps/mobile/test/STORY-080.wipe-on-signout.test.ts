// STORY-080 AC3, AC4, AC5, AC6 and security R6 (S5-B3, Android): the saved emergency cards, the key and every file of the feature are gone BEFORE the next screen is drawn, on every trigger, and a wipe that fails
// part-way is finished at the next launch before anything is read. Through the store's ports (no device). Module under test: apps/mobile/src/offline/offline-session.ts
//   createOfflineSession({ store }) -> { start(accountId), end(reason, next), profileLeft(profileId) }          store = the store of emergency-store.ts
//   start(accountId) -> the store state ('ready' | 'empty' | 'unavailable'): FIRST redoes a pending wipe (marker file), THEN compares the account id kept inside the store with accountId (different or unreadable:
//        wipe, no read), then opens.
//   end(reason, next): reason is 'sign_out' | 'unauthorized' (a 401 a refresh cannot fix) | 'deletion_requested' (the account's deletion request, STORY-088) | 'membership_ended' (STORY-069). It wipes everything and only
//        then calls next() (draw the sign-in screen). If the wipe fails part-way, the marker is left, the failure is swallowed and next() is still called (the wipe is "recorded as pending").
//   profileLeft(profileId): the person stopped being managed (handover, consent withdrawn, profile deleted): that card goes at once, the others stay.
//   The wipe, in this order: write the marker 'emergency-wipe-pending' FIRST, close the handle, delete every file whose name starts with 'emergency-cards.db' (the file, -wal, -shm, -journal, anything else with the
//   prefix), delete the key from secure storage, delete the marker LAST. It makes no network request. Contract: docs/testing/s5/S5-B3.md.
import { describe, expect, it, vi } from 'vitest';
import { DB_FILE, KEY_NAME, WIPE_MARKER, createEmergencyStore } from '../src/offline/emergency-store.ts';
import { createOfflineSession } from '../src/offline/offline-session.ts';
import { DIR, bytes, fakeCards, memFs, memSecure, serverCard } from './helpers/offline-fakes.ts';

const NOW = new Date('2026-12-22T10:00:00.000Z');
function build() {
  const fs = memFs(); const secure = memSecure(); const cards = fakeCards(fs); const logs: unknown[] = [];
  const store = createEmergencyStore({ dir: DIR, fs, secure, randomBytes: (n: number) => bytes(5, n), openCards: cards.openCards, log: (e: string, f?: unknown) => { logs.push([e, f]); }, now: () => NOW } as never);
  const session = createOfflineSession({ store });
  const again = () => createOfflineSession({ store: createEmergencyStore({ dir: DIR, fs, secure, randomBytes: (n: number) => bytes(9, n), openCards: cards.openCards, log: () => {}, now: () => NOW } as never) });
  return { fs, secure, cards, logs, store, session, again };
}
const withCards = async () => { const b = build(); await b.session.start('acct-1'); await b.store.sync([serverCard('p-own'), serverCard('p-managed')] as never); b.fs.touch(`${DB_FILE}-journal`); return b; };
const nothingLeft = (b: ReturnType<typeof build>) => { expect(b.fs.names().filter((n) => n.startsWith(DB_FILE))).toEqual([]); expect(b.secure.m.has(KEY_NAME)).toBe(false); expect(b.fs.names()).not.toContain(WIPE_MARKER); };
const REASONS = ['sign_out', 'unauthorized', 'deletion_requested', 'membership_ended'] as const;

describe('STORY-080 AC3 and AC5 every trigger wipes the store, the key and the sidecar files, before the next screen', () => {
  it.each(REASONS)('STORY-080 AC3 %s: no database file, no -wal, -shm or -journal, no key, no marker; next() is called once, after', async (reason) => {
    const b = await withCards(); expect(b.fs.names().length).toBeGreaterThan(2); const next = vi.fn(() => { nothingLeft(b); });
    await b.session.end(reason, next); expect(next).toHaveBeenCalledTimes(1); nothingLeft(b);
  });
  it('STORY-080 AC3 any file with the database name as its prefix goes, and files that are not ours stay', async () => {
    const b = await withCards(); b.fs.touch(`${DB_FILE}.bak`); b.fs.touch(`${DB_FILE}-wal-old`); b.fs.touch('unrelated.txt');
    await b.session.end('sign_out', () => {}); expect(b.fs.names()).toEqual(['unrelated.txt']);
  });
  it('STORY-080 AC3 the order: the marker is written first, then the files, then the key, and the marker is deleted last', async () => {
    const b = await withCards(); b.fs.ops.length = 0; b.secure.ops.length = 0; const seq: string[] = [];
    b.fs.write.mockImplementation(async (p: string, t: string) => { seq.push('marker-write'); b.fs.files.set(p, t); });
    const rm = b.fs.remove.getMockImplementation()!; b.fs.remove.mockImplementation(async (p: string) => { seq.push(p.endsWith(WIPE_MARKER) ? 'marker-delete' : 'file-delete'); await rm(p); });
    b.secure.delete.mockImplementation(async (k: string) => { seq.push('key-delete'); b.secure.m.delete(k); });
    await b.session.end('sign_out', () => { seq.push('next'); });
    expect(seq[0]).toBe('marker-write'); expect(seq.at(-1)).toBe('next'); expect(seq.at(-2)).toBe('marker-delete');
    expect(seq.indexOf('key-delete')).toBeGreaterThan(seq.lastIndexOf('file-delete')); expect(seq.lastIndexOf('file-delete')).toBeLessThan(seq.indexOf('marker-delete'));
    expect(b.cards.state.closes).toBeGreaterThanOrEqual(1);
  });
  it('STORY-080 AC3 the next screen is not drawn until the wipe has finished: next() waits for a slow delete', async () => {
    const b = await withCards(); let release!: () => void; b.fs.hold = new Promise<void>((r) => { release = r; }); const next = vi.fn();
    const done = b.session.end('sign_out', next); await new Promise((r) => setTimeout(r, 20)); expect(next).not.toHaveBeenCalled();
    release(); await done; expect(next).toHaveBeenCalledTimes(1); nothingLeft(b);
  });
  it('STORY-080 AC3 offline: no network request is made by any wipe', async () => {
    const fetchSpy = vi.fn(async () => { throw new TypeError('offline'); }); vi.stubGlobal('fetch', fetchSpy);
    const b = await withCards(); for (const r of REASONS) await b.session.end(r, () => {}); expect(fetchSpy).not.toHaveBeenCalled(); vi.unstubAllGlobals();
  });
  it('STORY-080 AC3 wiping twice, or when nothing was ever saved, is fine', async () => {
    const b = build(); await b.session.end('sign_out', () => {}); nothingLeft(b); const c = await withCards(); await c.session.end('sign_out', () => {}); await c.session.end('unauthorized', () => {}); nothingLeft(c);
  });
  it('STORY-080 AC3 after a wipe a new sign-in starts clean: the next sync makes a new key and a new file, and the first account\'s cards are not there', async () => {
    const b = await withCards(); await b.session.end('sign_out', () => {}); expect(await b.session.start('acct-2')).toBe('empty'); await b.store.sync([serverCard('p-two')] as never);
    expect(await b.store.ids()).toEqual(['p-two']); expect(b.secure.m.get(KEY_NAME)).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('STORY-080 AC4 a different account on the same phone sees nothing of the first', () => {
  it('STORY-080 AC4 at start the account id kept in the store is compared before any read: a different one wipes everything and nothing is read', async () => {
    const b = await withCards(); b.cards.state.gets = 0; const second = b.again();
    expect(await second.start('acct-2')).toBe('empty'); expect(b.cards.state.gets).toBe(0); nothingLeft(b);
  });
  it('STORY-080 AC4 the same account keeps its cards', async () => {
    const b = await withCards(); const second = b.again(); expect(await second.start('acct-1')).toBe('ready'); expect(b.fs.names().some((n) => n.startsWith(DB_FILE))).toBe(true);
  });
  it('STORY-080 AC4 a store with no readable account id (null, or an error) is not trusted: wiped, nothing read', async () => {
    for (const mode of ['null', 'throws']) {
      const b = await withCards(); if (mode === 'null') b.cards.state.account = null; else b.cards.state.accountThrows = true; b.cards.state.gets = 0;
      expect(await b.again().start('acct-1')).toBe('empty'); expect(b.cards.state.gets).toBe(0); nothingLeft(b);
    }
  });
});

describe('STORY-080 AC6 a wipe that fails part-way is finished at the next launch, before anything is read', () => {
  it('STORY-080 AC6 a delete that throws on the second file leaves the marker; the failure is swallowed, next() is still called, and nothing of the error is logged', async () => {
    const b = await withCards(); b.fs.failRemoveAt = 2; const next = vi.fn();
    await expect(b.session.end('sign_out', next)).resolves.toBeUndefined(); expect(next).toHaveBeenCalledTimes(1);
    expect(b.fs.names()).toContain(WIPE_MARKER); expect(JSON.stringify(b.logs)).not.toMatch(/Zebulon|locked|70000/);
  });
  it('STORY-080 AC6 at the next launch the marker is seen first: the wipe is finished (files, key, marker) before any read, and even the same account gets no card back', async () => {
    const b = await withCards(); b.fs.failRemoveAt = 2; await b.session.end('sign_out', () => {}); b.fs.failRemoveAt = 0; b.cards.state.gets = 0; b.cards.openCards.mockClear();
    expect(await b.again().start('acct-1')).toBe('empty'); expect(b.cards.state.gets).toBe(0); expect(b.cards.openCards).not.toHaveBeenCalled(); nothingLeft(b);
  });
  it('STORY-080 AC6 if the retry fails too, the marker stays and nothing is read or drawn from the store', async () => {
    const b = await withCards(); b.fs.failRemoveAt = 2; await b.session.end('sign_out', () => {}); b.fs.failRemoveAt = b.fs.removes + 1; b.cards.state.gets = 0;
    await expect(b.again().start('acct-1')).resolves.toBe('empty'); expect(b.cards.state.gets).toBe(0); expect(b.fs.names()).toContain(WIPE_MARKER);
  });
  it('STORY-080 AC6 a key that cannot be deleted leaves the marker too', async () => {
    const b = await withCards(); b.secure.delete.mockRejectedValueOnce(new Error('keystore')); await b.session.end('sign_out', () => {}); expect(b.fs.names()).toContain(WIPE_MARKER);
    await b.again().start('acct-1'); nothingLeft(b);
  });
});

describe('STORY-051 R4.3 a person who is no longer managed leaves the phone at once', () => {
  it('STORY-051 R4.3 profileLeft removes that card and no other, and the key and file stay', async () => {
    const b = await withCards(); await b.session.profileLeft('p-managed'); expect(await b.store.ids()).toEqual(['p-own']); expect(b.secure.m.has(KEY_NAME)).toBe(true);
  });
  it('STORY-051 R4.3 for a profile that is not saved it does nothing and does not throw', async () => {
    const b = await withCards(); await expect(b.session.profileLeft('p-unknown')).resolves.toBeUndefined(); expect(await b.store.ids()).toEqual(['p-managed', 'p-own']);
  });
});
