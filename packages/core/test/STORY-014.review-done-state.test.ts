// STORY-014 AC-1 (design ruling s5-b9-a11, part 2): the done state says only what is true, and the review knows which value ids are this person's.
import { describe, expect, it } from 'vitest';
import { createReview, doneKind, type ReviewApi, type ReviewDoc, type ReviewValue } from '../src/index.ts';

const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
const TOKEN = `${b64({ alg: 'none' })}.${b64({ sub: 'acct-1' })}.sig`;
const doc: ReviewDoc = { id: 'd1', status: 'ready', deletedAt: null, docDate: '2026-06-14', createdAt: '2026-06-15T10:00:00Z' };
let n = 0;
const val = (status: ReviewValue['status'], documentId = 'd1'): ReviewValue => ({
  id: `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`, documentId, profileId: 'p1', pageNo: 1, bbox: [0.1, 0.1, 0.8, 0.03], rawText: 'x', markerCode: 'LDL_C', valueOriginal: '1', unitOriginal: 'mg/dL',
  valueNormalised: 1, unitNormalised: 'mg/dL', refRangeText: null, refLow: null, refHigh: null, flag: null, origin: 'parser', status,
});

async function world(values: Record<string, ReviewValue[]>) {
  const api = { load: async (_t: string, id: string) => ({ ok: true as const, values: values[id] ?? [], docs: [doc] }), answer: async () => ({ ok: true as const }), stillWaiting: async () => ({ ok: true as const, waiting: false }) };
  const store = createReview({ api: api as unknown as ReviewApi, token: async () => TOKEN, durationMs: () => 15000, startTimer: () => 0, clearTimer: () => {} });
  await store.load('p1');
  return store;
}

describe('STORY-014 AC-1 which done state', () => {
  const none = { confirmed: 0, rejected: 0 };
  it('STORY-014 AC-1 at least one confirmed: "All done." with the line about Trends', () => {
    expect(doneKind({ checked: { confirmed: 1, rejected: 0 }, answered: 0 })).toBe('some');
  });
  it('STORY-014 AC-1 none confirmed but one rejected or answered: "All done." with no line; nothing at all: "No values to check."', () => {
    expect(doneKind({ checked: { confirmed: 0, rejected: 2 }, answered: 0 })).toBe('plain');
    expect(doneKind({ checked: none, answered: 1 })).toBe('plain');
    expect(doneKind({ checked: none, answered: 0 })).toBe('none');
  });
  it('STORY-014 AC-1 confirmed and rejected are counted over the loaded values of live reports, not the accepted ones', async () => {
    const store = await world({ p1: [val('confirmed'), val('rejected'), val('rejected'), val('auto_accepted'), val('confirmed', 'trashed'), val('pending')] });
    expect(store.state().checked).toEqual({ confirmed: 1, rejected: 2 });
    store.start(); store.answer('matches');
    expect(store.state().checked).toEqual({ confirmed: 2, rejected: 2 });
  });
});

describe('STORY-014 AC-5 the value ids of this person', () => {
  it('STORY-014 AC-5 waiting, confirmed and rejected ids are known; another person\'s and an unknown id are not', async () => {
    const mine = [val('pending'), val('confirmed'), val('rejected')]; const theirs = [val('pending')];
    const store = await world({ p1: mine, p2: theirs });
    expect(mine.map((v) => store.knows(v.id))).toEqual([true, true, true]);
    expect([store.knows(theirs[0]!.id), store.knows('nothing')]).toEqual([false, false]);
    await store.load('p2');
    expect([store.knows(mine[0]!.id), store.knows(theirs[0]!.id)]).toEqual([false, true]);
  });
  it('STORY-014 AC-5 an id seen in this visit stays known after the same person is read again without it', async () => {
    const values = { p1: [val('pending')] }; const id = values.p1[0]!.id;
    const store = await world(values);
    values.p1 = [];
    await store.retry();
    expect(store.knows(id)).toBe(true);
  });
});
