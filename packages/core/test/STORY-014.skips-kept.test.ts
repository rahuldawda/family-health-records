// STORY-014 AC-3 with STORY-127: a value that was skipped stays skipped for the whole visit, also when the list is read again on the way back from the page of a report (round 1 of the Android flows, 2 January 2027).
// A new visit, and another person, start without skips (STORY-014.review-controller).
import { describe, expect, it } from 'vitest';
import { createReview, type ReviewApi, type ReviewDoc, type ReviewValue } from '../src/review/index.ts';

const token = `x.${Buffer.from(JSON.stringify({ sub: 'acct-1' })).toString('base64url')}.y`;
const val = (id: string, o: Partial<ReviewValue> = {}): ReviewValue => ({ id, documentId: 'd1', profileId: 'p1', pageNo: 1, bbox: [0.1, 0.1, 0.8, 0.03], rawText: 'Synthetic row', markerCode: 'LDL_C', valueOriginal: '142', unitOriginal: 'mg/dL', valueNormalised: 142, unitNormalised: 'mg/dL', refRangeText: '150 - 199', refLow: 150, refHigh: 199, flag: null, origin: 'parser', status: 'pending', ...o });
const docs: ReviewDoc[] = [{ id: 'd1', status: 'ready', deletedAt: null, docDate: '2026-06-14', createdAt: '2026-06-15T10:00:00Z' }];
const rig = () => {
  const on = { values: [val('a'), val('b'), val('c')], offline: false };
  const api = { load: async () => (on.offline ? { ok: false as const, code: 'offline' as const } : { ok: true as const, values: on.values, docs }) } as unknown as ReviewApi;
  return { on, store: createReview({ api, token: async () => token, durationMs: () => 8000 }) };
};
const skipFirst = async () => { const r = rig(); await r.store.load('p1'); r.store.start(); r.store.skip(); const id = r.store.state().skipped[0]!; await r.store.back(); return { ...r, id }; };

describe('STORY-014 AC-3 the skips of a visit', () => {
  it('STORY-014 AC-3 the same visit, read again: the skipped value is still skipped and still last', async () => {
    const { store, id } = await skipFirst();
    await store.load('p1', { keepSkipped: true });
    expect(store.state()).toMatchObject({ status: 'ready', view: 'list', skipped: [id] });
    expect(store.state().visit.at(-1)!.id).toBe(id);
  });
  it('STORY-014 AC-3 a skipped value that was answered on the page of the report is no longer counted', async () => {
    const { store, on, id } = await skipFirst();
    on.values = on.values.map((v) => (v.id === id ? { ...v, status: 'confirmed' } : v));
    await store.load('p1', { keepSkipped: true });
    expect(store.state().skipped).toEqual([]); expect(store.state().visit).toHaveLength(2);
  });
  it('STORY-014 AC-3 the reading fails and is tried again: still the same visit', async () => {
    const { store, on, id } = await skipFirst();
    on.offline = true; await store.load('p1', { keepSkipped: true }); expect(store.state().status).toBe('offline');
    on.offline = false; await store.retry(); expect(store.state()).toMatchObject({ status: 'ready', skipped: [id] });
  });
  it('STORY-014 AC-3 a new visit and another person start without skips', async () => {
    const one = await skipFirst(); await one.store.load('p1'); expect(one.store.state().skipped).toEqual([]);
    const two = await skipFirst(); await two.store.load('p2', { keepSkipped: true }); expect(two.store.state().skipped).toEqual([]);
  });
});
