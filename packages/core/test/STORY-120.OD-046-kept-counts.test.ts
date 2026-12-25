// STORY-120, OD-046: the kept count of Home's "Values to check" card moves with each answer the server accepts, and only then. Synthetic data only.
import { describe, expect, it } from 'vitest';
import { countsAfterAnswer, createReview, createSendingTracker, type ReviewApi } from '../src/review/index.ts';

const token = async () => `x.${btoa(JSON.stringify({ sub: 'me' }))}.y`;
const value = { id: 'v1', documentId: 'd1', profileId: 'P', pageNo: 1, bbox: null, rawText: '', markerCode: 'LDL_C', valueOriginal: '142', unitOriginal: 'mg/dL', valueNormalised: null, unitNormalised: null, refRangeText: null, refLow: null, refHigh: null, flag: null, origin: 'parser', status: 'pending' as const };
async function review(reply: () => Promise<unknown>) {
  const told: [string, string][] = [];
  const api = { load: async () => ({ ok: true, docs: [{ id: 'd1', status: 'ready', deletedAt: null, docDate: null, createdAt: '2026-01-01' }], values: [value] }), answer: reply } as unknown as ReviewApi;
  const store = createReview({ api, token, durationMs: () => 8000, onAccepted: (p, a) => told.push([p, a]) });
  await store.load('P');
  store.start();
  return { store, told };
}
const ok = async () => ({ ok: true });

describe('STORY-120 OD-046 the kept count', () => {
  it('STORY-120 OD-046 one fewer waits; checked grows for a confirmed value only; never below none', () => {
    expect(countsAfterAnswer({ waiting: 2, checked: 1 }, 'confirmed')).toEqual({ waiting: 1, checked: 2 });
    expect(countsAfterAnswer({ waiting: 1, checked: 1 }, 'rejected')).toEqual({ waiting: 0, checked: 1 });
    expect(countsAfterAnswer({ waiting: 0, checked: 3 }, 'confirmed')).toEqual({ waiting: 0, checked: 3 });
  });
  it.each([['matches', 'confirmed'], ['notResult', 'rejected']] as const)('STORY-120 OD-046 "%s" is told once, after the server accepted it, with the person the value belongs to', async (answer, kind) => {
    const { store, told } = await review(ok);
    store.answer(answer);
    expect(told).toEqual([]);
    await store.leave();
    expect(told).toEqual([['P', kind]]);
  });
  it('STORY-120 OD-046 a changed value is told as confirmed', async () => {
    const { store, told } = await review(ok);
    expect(await store.change({ value: '141', unit: 'mg/dL' })).toBe(true);
    expect(told).toEqual([['P', 'confirmed']]);
  });
  it('STORY-120 OD-046 undone or not saved: nothing is told', async () => {
    const undone = await review(ok);
    undone.store.answer('matches'); undone.store.undo(); await undone.store.leave();
    const failed = await review(async () => ({ ok: false, kind: 'server' }));
    failed.store.answer('matches'); await failed.store.leave();
    await failed.store.change({ value: '141', unit: 'mg/dL' });
    expect([...undone.told, ...failed.told]).toEqual([]);
  });
  it('STORY-120 OD-046 a write on its way is known until it ends, however it ends', async () => {
    let end!: () => void;
    const { store } = await review(() => new Promise((r) => { end = () => r({ ok: true }); }));
    const sending = createSendingTracker();
    expect(store.unsent()).toBeNull();
    store.answer('matches'); void store.leave();
    sending.track(store.unsent());
    store.clear();
    expect(sending.sending()).toBe(true);
    await Promise.resolve(); await Promise.resolve();
    end();
    await new Promise((r) => setTimeout(r, 0));
    expect(sending.sending()).toBe(false);
    expect(store.unsent()).toBeNull();
  });
});
