// STORY-014 AC-2: the time of the "Undo" message is over and there is no sign-in token just now (no connection while it had to be renewed). Nothing is written, the value waits again, the person is told,
// and the message does not stand for good. Made-up values.
import { describe, expect, it } from 'vitest';
import { createReview, type ReviewApi, type ReviewDoc, type ReviewValue } from '../src/review/index.ts';

const TOKEN = `x.${Buffer.from(JSON.stringify({ sub: 'acct-1' })).toString('base64url')}.y`;
const P = 'p1';
const value = (id: string) => ({
  id, documentId: 'd1', profileId: P, pageNo: 1, bbox: [0.1, 0.1, 0.8, 0.03], rawText: 'Synthetic row', markerCode: 'LDL_C', valueOriginal: '142', unitOriginal: 'mg/dL', valueNormalised: 142, unitNormalised: 'mg/dL',
  refRangeText: null, refLow: null, refHigh: null, flag: null, takenOn: '2026-06-14', origin: 'parser', status: 'pending', createdAt: '2026-06-15T10:00:00Z',
}) as unknown as ReviewValue;
const docs: ReviewDoc[] = [{ id: 'd1', status: 'ready', deletedAt: null, docDate: '2026-06-14', createdAt: '2026-06-15T10:00:00Z' }];

function world(token: () => Promise<string | null>) {
  const sent: string[] = []; let end: (() => void) | null = null;
  const api = {
    load: async () => ({ ok: true, values: [value('a'), value('b')], docs }),
    answer: async (_: string, id: string) => { sent.push(id); return { ok: true }; }, stillWaiting: async () => ({ ok: true, waiting: true }),
  };
  const store = createReview({ api: api as unknown as ReviewApi, token, durationMs: () => 15_000, startTimer: (fn) => { end = fn; return 1; }, clearTimer: () => { end = null; } });
  return { store, sent, timeIsOver: async () => { end?.(); for (let i = 0; i < 20; i++) await Promise.resolve(); } };
}

describe('STORY-014 the time of the message is over without a sign-in token', () => {
  it.each([['none', (): Promise<string | null> => Promise.resolve(null)], ['the read of it fails', (): Promise<string | null> => Promise.reject(new Error('offline'))]] as const)('STORY-014 %s: nothing is sent, the message goes, the value waits again and the person is told', async (_, without) => {
    let has = true;
    const w = world(() => (has ? Promise.resolve(TOKEN) : without()));
    await w.store.load(P); w.store.start();
    w.store.answer('matches');
    expect(w.store.state().snackbar?.undo).toBe(true);
    has = false;
    await w.timeIsOver();
    expect(w.sent).toEqual([]);
    expect(w.store.state().snackbar).toBeNull();
    expect([w.store.state().lastFailed, w.store.state().queue.counts.waiting]).toEqual([true, 2]);
  });
  it('STORY-014 with one: sent once, the message goes, nobody is told of a failure', async () => {
    const w = world(async () => TOKEN);
    await w.store.load(P); w.store.start(); w.store.answer('matches');
    await w.timeIsOver(); await w.timeIsOver();
    expect(w.sent).toHaveLength(1);
    expect([w.store.state().snackbar, w.store.state().lastFailed]).toEqual([null, false]);
  });
  it('STORY-014 the session has ended: nothing is sent and nobody is told', async () => {
    let has = true;
    const w = world(async () => (has ? TOKEN : null));
    await w.store.load(P); w.store.start(); w.store.answer('matches');
    has = false; w.store.endSession(); await w.timeIsOver();
    expect([w.sent, w.store.state().lastFailed, w.store.state().snackbar]).toEqual([[], false, null]);
  });
});
