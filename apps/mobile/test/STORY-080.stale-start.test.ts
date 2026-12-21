// STORY-080 AC3/AC4 (device finding, run 50850241062): a start that resolves after a sign-out wipe sets no account, opens nothing, and a sync after it writes nothing.
import { describe, expect, it } from 'vitest';
import { DB_FILE, KEY_NAME, createEmergencyStore } from '../src/offline/emergency-store.ts';
import { createOfflineSession } from '../src/offline/offline-session.ts';
import { DIR, bytes, fakeCards, memFs, memSecure, serverCard } from './helpers/offline-fakes.ts';

const NOW = new Date('2026-12-22T10:00:00.000Z');
const build = () => {
  const fs = memFs(); const secure = memSecure(); const cards = fakeCards(fs); const traces: string[] = [];
  const store = createEmergencyStore({ dir: DIR, fs, secure, randomBytes: (n: number) => bytes(5, n), openCards: cards.openCards, log: () => {}, trace: (e: string) => { traces.push(e); }, now: () => NOW } as never);
  return { fs, secure, cards, store, traces, session: createOfflineSession({ store }) };
};
const none = (b: ReturnType<typeof build>) => { expect(b.fs.names().filter((n) => n.startsWith(DB_FILE))).toEqual([]); expect(b.secure.m.has(KEY_NAME)).toBe(false); };

describe('STORY-080 a start that lands after a sign-out is stale', () => {
  it('STORY-080 AC4 sign-in begins (generation taken), the person signs out, then the start resolves: no account, nothing opened, a sync writes nothing and throws', async () => {
    const b = build(); const seen = b.session.generation();
    await b.session.end('sign_out', () => {});
    expect(await b.session.start('acct-1', seen)).toBe('empty');
    await expect(b.store.sync([serverCard('p-own')] as never)).rejects.toThrow(); none(b); expect(b.cards.openCards).not.toHaveBeenCalled();
  });
  it('STORY-080 AC4 a start with the current generation still works, and its steps are traced as codes only', async () => {
    const b = build(); const seen = b.session.generation();
    expect(await b.session.start('acct-1', seen)).toBe('empty'); expect(await b.store.sync([serverCard('p-own')] as never)).toBe(true);
    await b.session.end('sign_out', () => {}); expect(b.traces).toEqual(['offline_store_created', 'offline_wipe_done']); none(b);
  });
});
