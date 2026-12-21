// STORY-080 AC3/AC4 (device finding, run 50843405377): nothing opens or creates the database without a signed-in account, and "is there a saved copy?" is a file-existence check, never an open.
import { describe, expect, it } from 'vitest';
import { DB_FILE, KEY_NAME, createEmergencyStore } from '../src/offline/emergency-store.ts';
import { createOfflineSession } from '../src/offline/offline-session.ts';
import { DIR, bytes, fakeCards, memFs, memSecure, serverCard } from './helpers/offline-fakes.ts';

const NOW = new Date('2026-12-22T10:00:00.000Z');
const build = () => {
  const fs = memFs(); const secure = memSecure(); const cards = fakeCards(fs);
  const store = createEmergencyStore({ dir: DIR, fs, secure, randomBytes: (n: number) => bytes(5, n), openCards: cards.openCards, log: () => {}, now: () => NOW } as never);
  return { fs, secure, cards, store, session: createOfflineSession({ store }) };
};
const none = (b: ReturnType<typeof build>) => { expect(b.fs.names().filter((n) => n.startsWith(DB_FILE))).toEqual([]); expect(b.secure.m.has(KEY_NAME)).toBe(false); };

describe('STORY-080 no file or key is made without a signed-in account', () => {
  it('STORY-080 a cold start with nothing saved only looks at the folder: openCards is never called and nothing is created', async () => {
    const b = build(); expect(await b.session.start('acct-1')).toBe('empty'); expect(b.cards.openCards).not.toHaveBeenCalled(); none(b);
  });
  it('STORY-080 AC4 after sign-out, the sign-in screen and a cold start: reading, listing, removing and syncing (a late answer) create nothing', async () => {
    const b = build(); await b.session.start('acct-1'); await b.store.sync([serverCard('p-own')] as never);
    await b.session.end('sign_out', () => {}); none(b);
    const opens = b.cards.openCards.mock.calls.length;
    expect(await b.store.ids()).toEqual([]); expect(await b.store.read('p-own')).toEqual({ state: 'none' }); await b.store.remove('p-own');
    await expect(b.store.sync([serverCard('p-own')] as never)).rejects.toThrow(); none(b);
    await b.session.profileLeft('p-own'); await b.session.end('unauthorized', () => {}); none(b);
    expect(b.cards.openCards.mock.calls.length).toBe(opens); // nothing opened the database again
    expect(await b.session.start('acct-1')).toBe('empty'); none(b); expect(b.cards.openCards.mock.calls.length).toBe(opens);
  });
  it('STORY-080 a second sign-out (the SIGNED_OUT event after the button) finds nothing to wipe and creates nothing', async () => {
    const b = build(); await b.session.start('acct-1'); await b.store.sync([serverCard('p-own')] as never);
    await Promise.all([b.session.end('sign_out', () => {}), b.session.end('unauthorized', () => {})]); none(b);
  });
});
