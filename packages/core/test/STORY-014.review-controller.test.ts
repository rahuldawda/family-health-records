// STORY-014 AC-1, 2, 3, 7, 8 and STORY-096 AC-3 (S5-A11): the review store end to end, with a fake server and a fake clock. This is where the team lead's decisions of 22 Dec 2026 are pinned as behaviour:
//   - "Yes, it matches" and "Not a test result" are HELD; Undo sends nothing; the end of the snackbar, leaving, backgrounding and the next answer each send the answer exactly once;
//   - a typed change (VR-3) and a typed row (VR-4) are NOT held: one PATCH at once, "Value changed." with no Undo;
//   - a held answer that fails after the person left shows `review-last-failed` (the store's `lastFailed`), and the value waits again; an answer someone else already gave is silent;
//   - an answer is never sent after the session ended, with no token, or under another account.
// Plan: docs/testing/s5/S5-A11.md; security: docs/security/S5-A11-plan.md section 4 (SEC-A11-05, SEC-A11-08). Words and ids: docs/design/contracts/S5-A11.md section 8.
// Module under test: packages/core/src/review/controller.ts `createReview({ api, token, durationMs, keepaliveOnLeave?, startTimer?, clearTimer?, onCode? })` with the actions load, start, openById, openSkipped, openUnreadable, carryOn, back, answer, undo, skip, change,
// retrySave, leave, background, signOut, endSession, and `state()`. Fake clock: every wait is a state, never a sleep.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createReview, type ReviewApi, type ReviewDoc, type ReviewValue, type ServerAnswer } from '../src/review/index.ts';

const settle = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
function clock() {
  let now = 0; let id = 0; const timers = new Map<number, { at: number; fn: () => void }>();
  return {
    startTimer: (fn: () => void, ms: number) => { const h = ++id; timers.set(h, { at: now + ms, fn }); return h; },
    clearTimer: (h: unknown) => { timers.delete(h as number); },
    advance: async (ms: number) => {
      const end = now + ms;
      for (;;) {
        const next = [...timers.entries()].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!next) break;
        timers.delete(next[0]); now = next[1].at; next[1].fn(); await settle();
      }
      now = end; await settle();
    },
  };
}
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = (sub: string | null) => (sub === null ? 'not-a-token' : `${b64({ alg: 'none' })}.${b64({ sub })}.sig`);

const ME = 'p-asha'; const ACCT = 'acct-1';
let n = 0;
const doc = (id: string, o: Partial<ReviewDoc> = {}): ReviewDoc => ({ id, status: 'ready', deletedAt: null, docDate: '2026-06-14', createdAt: '2026-06-15T10:00:00Z', ...o });
const val = (documentId: string, o: Partial<ReviewValue> = {}): ReviewValue => ({
  id: `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`, documentId, profileId: ME, pageNo: 1, bbox: [0.1, 0.1 + n / 1000, 0.8, 0.03], rawText: 'Synthetic row', markerCode: 'LDL_C', valueOriginal: '142', unitOriginal: 'mg/dL',
  valueNormalised: 142, unitNormalised: 'mg/dL', refRangeText: '150 - 199', refLow: 150, refHigh: 199, flag: null, origin: 'parser', status: 'pending', ...o,
});

interface Rig { store: ReturnType<typeof createReview>; api: { load: ReturnType<typeof vi.fn>; stillWaiting: ReturnType<typeof vi.fn>; answer: ReturnType<typeof vi.fn>; sign: ReturnType<typeof vi.fn> }; c: ReturnType<typeof clock>; codes: string[]; account: { sub: string | null }; values: ReviewValue[] }
function rig(o: { values?: ReviewValue[]; docs?: ReviewDoc[]; answer?: (token: string, id: string, body: unknown, opts: unknown) => Promise<ServerAnswer>; keepalive?: boolean; duration?: number; stillWaiting?: boolean } = {}): Rig {
  const c = clock(); const codes: string[] = []; const account = { sub: ACCT as string | null };
  const values = o.values ?? [val('d1'), val('d1'), val('d1')];
  const api = {
    load: vi.fn(async () => ({ ok: true as const, values, docs: o.docs ?? [doc('d1')] })),
    stillWaiting: vi.fn(async () => ({ ok: true as const, waiting: o.stillWaiting ?? false })),
    answer: vi.fn(o.answer ?? (async (): Promise<ServerAnswer> => ({ ok: true }))),
    sign: vi.fn(),
  };
  const store = createReview({ api: api as unknown as ReviewApi, token: async () => (account.sub === null ? null : jwt(account.sub)), durationMs: () => o.duration ?? 8000, keepaliveOnLeave: o.keepalive, startTimer: c.startTimer, clearTimer: c.clearTimer, onCode: (code) => { codes.push(code); } });
  return { store, api, c, codes, account, values };
}
const open = async (r: Rig) => { await r.store.load(ME); r.store.start(); return r; };
const sentBodies = (r: Rig) => r.api.answer.mock.calls.map((c) => c[2] as Record<string, unknown>);
const sentIds = (r: Rig) => r.api.answer.mock.calls.map((c) => c[1] as string);
afterEach(() => { vi.restoreAllMocks(); });

describe('STORY-014 AC-1 loading and starting', () => {
  it('STORY-014 AC-1 load reads the person once, then the queue is ready: waiting, checked and report counts, status ready, the list view', async () => {
    const r = rig({ values: [val('d1'), val('d1'), val('d1', { status: 'confirmed' })] });
    await r.store.load(ME);
    const s = r.store.state();
    expect(r.api.load).toHaveBeenCalledTimes(1);
    expect(r.api.load.mock.calls[0]![1]).toBe(ME);
    expect(s).toMatchObject({ status: 'ready', view: 'list', personId: ME, currentId: null, answered: 0 });
    expect(s.queue.counts).toMatchObject({ waiting: 2, checked: 1, reports: 1 });
  });
  it('STORY-014 AC-1 O1: values the app accepted itself are not in the queue even if a read returned them', async () => {
    const r = rig({ values: [val('d1'), ...Array.from({ length: 10 }, () => val('d1', { status: 'auto_accepted' })), val('d1')] });
    await r.store.load(ME);
    expect(r.store.state().queue.counts).toMatchObject({ waiting: 2, checked: 0 });
    expect(r.store.state().visit).toHaveLength(2);
  });
  it('STORY-014 AC-1 an offline read gives status offline, any other failure gives error, each reports one registered code and no data; retry reads again', async () => {
    const r = rig();
    r.api.load.mockResolvedValueOnce({ ok: false, code: 'offline' });
    await r.store.load(ME);
    expect(r.store.state().status).toBe('offline'); expect(r.codes).toEqual(['review_load_failed']);
    r.api.load.mockResolvedValueOnce({ ok: false, code: 'failed' });
    await r.store.retry(); expect(r.store.state().status).toBe('error');
    await r.store.retry(); expect(r.store.state().status).toBe('ready');
    expect(r.api.load).toHaveBeenCalledTimes(3);
  });
  it('STORY-014 AC-1 no token: the load ends in error without asking the server', async () => {
    const r = rig(); r.account.sub = null;
    await r.store.load(ME);
    expect(r.store.state().status).toBe('error'); expect(r.api.load).not.toHaveBeenCalled();
  });
  it('STORY-014 AC-1 start opens the first value of the newest report: the check view, its progress, and focus asked for the progress line', async () => {
    const r = rig({ values: [val('d2'), val('d1'), val('d1'), val('d1', { status: 'confirmed' })], docs: [doc('d1'), doc('d2', { docDate: '2026-05-03' })] });
    await r.store.load(ME); const focus = r.store.state().focusSeq; r.store.start();
    const s = r.store.state();
    expect(s.view).toBe('check');
    expect(s.visit[0]!.documentId).toBe('d1'); expect(s.currentId).toBe(s.visit[0]!.id);
    expect(s.progress).toEqual({ n: 2, total: 3, left: 3 });
    expect(s.focusSeq).toBeGreaterThan(focus);
  });
  it('STORY-014 AC-1 start at a report opens that report\'s first waiting value (a report row, the Check them line of a report); an unknown value address opens nothing', async () => {
    const r = rig({ values: [val('d1'), val('d2'), val('d2')], docs: [doc('d1'), doc('d2', { docDate: '2026-05-03' })] });
    await r.store.load(ME); r.store.start('d2');
    expect(r.store.state().currentId).toBe(r.store.state().visit.find((v) => v.documentId === 'd2')!.id);
    r.store.back(); await settle();
    expect(r.store.openById('00000000-0000-4000-8000-ffffffffffff')).toBe(false);
    expect(r.store.openById(r.store.state().visit[1]!.id)).toBe(true);
  });
  it('STORY-014 AC-1 a value with no readable test opens the unreadable view (VR-4), and openUnreadable finds it', async () => {
    const r = rig({ values: [val('d1'), val('d1', { markerCode: null, valueOriginal: null })] });
    await r.store.load(ME);
    expect(r.store.state().queue.counts.unreadable).toBe(1);
    r.store.openUnreadable();
    expect(r.store.state().view).toBe('unreadable');
  });
});

describe('STORY-014 AC-2 "Yes, it matches" is held while the snackbar shows (decision A)', () => {
  it('STORY-014 AC-2 answering sends nothing at once: no request, the snackbar says matches with Undo, the next value shows, the progress moved, focus is asked for', async () => {
    const r = await open(rig());
    const first = r.store.state().currentId; const focus = r.store.state().focusSeq;
    r.store.answer('matches');
    const s = r.store.state();
    expect(r.api.answer).not.toHaveBeenCalled();
    expect(s.snackbar).toMatchObject({ kind: 'matches', valueId: first, undo: true });
    expect(s.currentId).not.toBe(first); expect(s.view).toBe('check');
    expect(s.answered).toBe(1);
    expect(s.progress).toEqual({ n: 2, total: 3, left: 2 });
    expect(s.focusSeq).toBeGreaterThan(focus);
    expect(r.store.held()).toBe(true);
  });
  it('STORY-014 AC-2 when the snackbar ends the answer is sent exactly once, one PATCH body { verification_status: confirmed } for that value, with no keepalive', async () => {
    const r = await open(rig()); const first = r.store.state().currentId;
    r.store.answer('matches');
    await r.c.advance(7999); expect(r.api.answer).not.toHaveBeenCalled();
    await r.c.advance(1);
    expect(r.api.answer).toHaveBeenCalledTimes(1);
    const [token, id, body, opts] = r.api.answer.mock.calls[0]!;
    expect(token).toBe(jwt(ACCT)); expect(id).toBe(first); expect(body).toEqual({ verification_status: 'confirmed' });
    expect((opts as { keepalive?: boolean }).keepalive).toBeFalsy();
    await r.c.advance(3_600_000); expect(r.api.answer).toHaveBeenCalledTimes(1);
    expect(r.store.state().snackbar).toBeNull(); expect(r.store.held()).toBe(false);
  });
  it('STORY-014 AC-2 Undo sends nothing, ever: the value is shown again with its earlier progress, the counts are back, the snackbar is gone, focus is asked for', async () => {
    const r = await open(rig());
    const before = r.store.state(); const first = before.currentId; const progress = before.progress;
    r.store.answer('matches'); const focus = r.store.state().focusSeq;
    r.store.undo();
    const s = r.store.state();
    expect(s.currentId).toBe(first); expect(s.progress).toEqual(progress); expect(s.view).toBe('check');
    expect(s.snackbar).toBeNull(); expect(s.answered).toBe(0);
    expect(s.queue.counts).toEqual(before.queue.counts);
    expect(s.focusSeq).toBeGreaterThan(focus);
    await r.c.advance(3_600_000);
    expect(r.api.answer).not.toHaveBeenCalled(); expect(r.store.held()).toBe(false);
    // a second Undo, and Undo with nothing held, do nothing
    r.store.undo(); expect(r.store.state().currentId).toBe(first);
  });
  it('STORY-014 AC-2 Undo does not skip the next value that had loaded: after Undo, answering again goes to the same next value as before', async () => {
    const r = await open(rig());
    const [a, b] = r.store.state().visit.map((v) => v.id);
    r.store.answer('matches'); expect(r.store.state().currentId).toBe(b);
    r.store.undo(); expect(r.store.state().currentId).toBe(a);
    r.store.answer('matches'); expect(r.store.state().currentId).toBe(b);
  });
  it('STORY-014 AC-2 after Undo the same value can be answered again and only that second answer is sent', async () => {
    const r = await open(rig()); const first = r.store.state().currentId;
    r.store.answer('matches'); r.store.undo(); r.store.answer('notResult');
    await r.c.advance(8000);
    expect(sentIds(r)).toEqual([first]); expect(sentBodies(r)).toEqual([{ verification_status: 'rejected' }]);
  });
  it('STORY-014 AC-2 leaving the screen (Back) sends the held answer at once, once; the view is the list and a later clock advance sends nothing more', async () => {
    const r = await open(rig()); const first = r.store.state().currentId;
    r.store.answer('matches');
    await r.store.back();
    expect(sentIds(r)).toEqual([first]); expect(r.store.state().view).toBe('list'); expect(r.store.state().snackbar).toBeNull();
    await r.c.advance(3_600_000); expect(r.api.answer).toHaveBeenCalledTimes(1);
  });
  it('STORY-014 AC-2 leave() and background() send once each: a second call sends nothing; the web asks for keepalive on both, Android does not', async () => {
    for (const keepalive of [true, false]) {
      for (const how of ['leave', 'background'] as const) {
        const r = await open(rig({ keepalive }));
        r.store.answer('matches');
        await r.store[how](); await r.store[how](); await r.c.advance(60_000);
        expect(r.api.answer, `${how} ${keepalive}`).toHaveBeenCalledTimes(1);
        expect(Boolean((r.api.answer.mock.calls[0]![3] as { keepalive?: boolean }).keepalive), `${how} ${keepalive}`).toBe(keepalive);
      }
    }
  });
  it('STORY-014 AC-2 the next answer sends the held one first, in order, then holds the new one; five answers send four at once and hold the fifth', async () => {
    const r = await open(rig({ values: Array.from({ length: 6 }, () => val('d1')) }));
    const ids = r.store.state().visit.map((v) => v.id);
    for (let i = 0; i < 5; i++) r.store.answer(i % 2 === 0 ? 'matches' : 'notResult');
    await settle();
    expect(sentIds(r)).toEqual(ids.slice(0, 4));
    expect(sentBodies(r).map((b) => b.verification_status)).toEqual(['confirmed', 'rejected', 'confirmed', 'rejected']);
    await r.c.advance(8000); expect(sentIds(r)).toEqual(ids.slice(0, 5));
  });
  it('STORY-014 AC-2 the progress counts a held answer as answered (Value 2 of 3 after one answer) and VR-1 opened after leaving shows the server\'s count, because the flush happened first', async () => {
    const r = await open(rig());
    r.store.answer('matches');
    expect(r.store.state().queue.counts).toMatchObject({ waiting: 2, checked: 1 });
    await r.store.back();
    expect(r.api.answer).toHaveBeenCalledTimes(1);
    r.api.load.mockResolvedValueOnce({ ok: true, values: r.values.map((v, i) => (i === 0 ? { ...v, status: 'confirmed' as const } : v)), docs: [doc('d1')] });
    await r.store.load(ME);
    expect(sentIds(r)).toEqual([r.values[0]!.id]);
    expect(r.store.state().queue.counts).toMatchObject({ waiting: 2, checked: 1 });
  });
  it('STORY-014 AC-2 loading again sends the held answer BEFORE reading (the read must include what was just answered)', async () => {
    const order: string[] = [];
    const r = rig();
    r.api.answer.mockImplementation(async () => { order.push('answer'); return { ok: true }; });
    r.api.load.mockImplementation(async () => { order.push('load'); return { ok: true, values: r.values, docs: [doc('d1')] }; });
    await r.store.load(ME); r.store.start(); r.store.answer('matches');
    await r.store.load(ME);
    expect(order).toEqual(['load', 'answer', 'load']);
  });
  it('STORY-014 AC-2 pausing the snackbar (pointer over it, focus inside it) stops the clock without sending; resuming gives a full duration again', async () => {
    const r = await open(rig({ duration: 15000 }));
    r.store.answer('matches'); await r.c.advance(14000); r.store.pauseSnackbar();
    await r.c.advance(600_000); expect(r.api.answer).not.toHaveBeenCalled();
    r.store.resumeSnackbar(); await r.c.advance(14999); expect(r.api.answer).not.toHaveBeenCalled();
    await r.c.advance(1); expect(r.api.answer).toHaveBeenCalledTimes(1);
  });
  it('STORY-014 AC-2 after the last value of a report with another report waiting the view is the rest view (VR-5) with the report just finished and the next one; carryOn opens the next report\'s first value', async () => {
    const r = await open(rig({ values: [val('d1'), val('d2'), val('d2')], docs: [doc('d1'), doc('d2', { docDate: '2026-05-03' })] }));
    r.store.answer('matches');
    expect(r.store.state()).toMatchObject({ view: 'rest', currentId: null, rest: { doneId: 'd1', nextId: 'd2' } });
    r.store.carryOn();
    expect(r.store.state().view).toBe('check'); expect(r.store.state().visit.find((v) => v.id === r.store.state().currentId)!.documentId).toBe('d2');
  });
  it('STORY-014 AC-2 after the last value of the last report the view is the list, which shows the done state (nothing waits); the answer is still held until the snackbar ends', async () => {
    const r = await open(rig({ values: [val('d1')] }));
    r.store.answer('matches');
    expect(r.store.state()).toMatchObject({ view: 'list', rest: null }); expect(r.store.state().queue.counts.waiting).toBe(0);
    expect(r.api.answer).not.toHaveBeenCalled();
    await r.c.advance(8000); expect(r.api.answer).toHaveBeenCalledTimes(1);
  });
  it('STORY-014 AC-2 "Stop for now" on VR-5 is Back: the held answer goes out and VR-1 says Carry on checking (answered is above zero)', async () => {
    const r = await open(rig({ values: [val('d1'), val('d2')], docs: [doc('d1'), doc('d2', { docDate: '2026-05-03' })] }));
    r.store.answer('matches'); await r.store.back();
    expect(r.api.answer).toHaveBeenCalledTimes(1); expect(r.store.state().view).toBe('list'); expect(r.store.state().answered).toBeGreaterThan(0);
  });
});

describe('STORY-014 AC-3 "Not a test result" is held the same way', () => {
  it('STORY-014 AC-3 the answer is held, the snackbar says removed with Undo; the end sends one PATCH { verification_status: rejected }', async () => {
    const r = await open(rig()); const first = r.store.state().currentId;
    r.store.answer('notResult');
    expect(r.store.state().snackbar).toMatchObject({ kind: 'removed', undo: true }); expect(r.api.answer).not.toHaveBeenCalled();
    await r.c.advance(8000);
    expect(sentIds(r)).toEqual([first]); expect(sentBodies(r)).toEqual([{ verification_status: 'rejected' }]);
  });
  it('STORY-014 AC-3 Undo on "Not a test result" sends no PATCH and the value is shown again and later answered normally', async () => {
    const r = await open(rig()); const first = r.store.state().currentId;
    r.store.answer('notResult'); r.store.undo();
    expect(r.store.state().currentId).toBe(first);
    r.store.answer('matches'); await r.c.advance(8000);
    expect(sentBodies(r)).toEqual([{ verification_status: 'confirmed' }]);
  });
  it('STORY-014 AC-3 VR-4: "Not a test result" on an unreadable row is the same held rejected answer (Q7)', async () => {
    const r = await open(rig({ values: [val('d1', { markerCode: null, valueOriginal: null })] }));
    expect(r.store.state().view).toBe('unreadable');
    r.store.answer('notResult'); await r.c.advance(8000);
    expect(sentBodies(r)).toEqual([{ verification_status: 'rejected' }]);
  });
});

describe('STORY-014 AC-3 skip writes nothing', () => {
  it('STORY-014 AC-3 skip: no request, the value goes to the end of this visit, the next value shows, VR-1 will list it as skipped; counts do not change', async () => {
    const r = await open(rig()); const [a, b, c] = r.store.state().visit.map((v) => v.id); const counts = r.store.state().queue.counts;
    r.store.skip();
    const s = r.store.state();
    expect(r.api.answer).not.toHaveBeenCalled(); await r.c.advance(60_000); expect(r.api.answer).not.toHaveBeenCalled();
    expect(s.skipped).toEqual([a]); expect(s.visit.map((v) => v.id)).toEqual([b, c, a]); expect(s.currentId).toBe(b); expect(s.queue.counts).toEqual(counts);
  });
  it('STORY-014 AC-3 when only skipped values are left the view is the list, and openSkipped opens the first skipped; a reload forgets the skips (not stored)', async () => {
    const r = await open(rig({ values: [val('d1'), val('d1')] }));
    r.store.skip(); r.store.skip();
    expect(r.store.state().view).toBe('list'); expect(r.store.state().skipped).toHaveLength(2);
    r.store.openSkipped(); expect(r.store.state().view).toBe('check');
    await r.store.load(ME); expect(r.store.state().skipped).toEqual([]);
  });
});

describe('STORY-014 AC-2 a typed change (VR-3) and a typed row (VR-4) are written at once, never held, and say "Value changed." with no Undo', () => {
  it('STORY-014 AC-2 change: one PATCH at once with value, unit and confirmed; the snackbar is changed with NO Undo; nothing is held; the next value shows', async () => {
    const r = await open(rig()); const first = r.store.state().currentId;
    const ok = await r.store.change({ value: '182', unit: 'mg/dL' });
    expect(ok).toBe(true);
    expect(r.api.answer).toHaveBeenCalledTimes(1);
    const [, id, body] = r.api.answer.mock.calls[0]!;
    expect(id).toBe(first);
    expect(Object.keys(body as object).sort()).toEqual(['unit_normalised', 'unit_original', 'value_normalised', 'value_original', 'verification_status']);
    expect(body).toMatchObject({ value_original: '182', unit_original: 'mg/dL', value_normalised: 182, unit_normalised: 'mg/dL', verification_status: 'confirmed' });
    const s = r.store.state();
    expect(s.snackbar).toMatchObject({ kind: 'changed', valueId: first, undo: false }); expect(s.saving).toBe(false); expect(r.store.held()).toBe(false);
    expect(s.currentId).not.toBe(first); expect(s.answered).toBe(1);
  });
  it('STORY-014 AC-2 change: Undo does nothing after a typed change (no second request, the next value stays), and the snackbar goes away by itself after the duration', async () => {
    const r = await open(rig({ duration: 8000 })); await r.store.change({ value: '182', unit: 'mg/dL' });
    const at = r.store.state().currentId;
    r.store.undo(); expect(r.store.state().currentId).toBe(at); expect(r.api.answer).toHaveBeenCalledTimes(1);
    await r.c.advance(8000); expect(r.store.state().snackbar).toBeNull();
  });
  it('STORY-014 AC-8 change: a number that is not a number, and a unit that does not fit the test, send nothing and show the field problem', async () => {
    const r = await open(rig());
    expect(await r.store.change({ value: 'abc', unit: 'mg/dL' })).toBe(false); expect(r.store.state().problem).toBe('field');
    expect(await r.store.change({ value: '182', unit: 'kg' })).toBe(false); expect(r.store.state().problem).toBe('field');
    expect(await r.store.change({ value: '1,82', unit: 'mg/dL' })).toBe(false);
    expect(r.api.answer).not.toHaveBeenCalled();
  });
  it('STORY-014 AC-2 change: an answer held earlier is sent first, in order, then the change', async () => {
    const r = await open(rig({ values: [val('d1'), val('d1'), val('d1')] })); const [a, b] = r.store.state().visit.map((v) => v.id);
    r.store.answer('matches'); await r.store.change({ value: '182', unit: 'mg/dL' });
    expect(sentIds(r)).toEqual([a, b]); expect(sentBodies(r)[0]).toEqual({ verification_status: 'confirmed' });
    expect(sentBodies(r)[1]).toHaveProperty('value_original', '182');
  });
  it('STORY-014 AC-2 change: a network failure, a 5xx or a time-out: the problem is saveError, the value stays on screen, nothing moves on; retry sends the same body once more and then moves on', async () => {
    let calls = 0;
    const r = await open(rig({ answer: async () => (++calls === 1 ? { ok: false, kind: 'network' } : { ok: true }) })); const first = r.store.state().currentId;
    expect(await r.store.change({ value: '182', unit: 'mg/dL' })).toBe(false);
    expect(r.store.state()).toMatchObject({ problem: 'saveError', saving: false, currentId: first, snackbar: null });
    expect(r.codes).toEqual(['review_save_failed']);
    await r.store.retrySave();
    expect(r.api.answer).toHaveBeenCalledTimes(2); expect(sentBodies(r)[1]).toEqual(sentBodies(r)[0]);
    expect(r.store.state().currentId).not.toBe(first); expect(r.store.state().problem).toBeNull();
  });
  it('STORY-014 AC-2 change: invalid_transition (someone else answered it): the value is re-read, the problem is gone, and then the next value loads', async () => {
    const r = await open(rig({ answer: async () => ({ ok: false, kind: 'invalid_transition' }), stillWaiting: false })); const first = r.store.state().currentId;
    expect(await r.store.change({ value: '182', unit: 'mg/dL' })).toBe(false);
    expect(r.api.stillWaiting).toHaveBeenCalledTimes(1);
    expect(r.store.state().problem).toBe('gone');
    await r.c.advance(0);
    expect(r.store.state().currentId).not.toBe(first); expect(r.store.state().queue.items.some((v) => v.id === first)).toBe(false);
  });
  it('STORY-014 AC-7 change: not_allowed while the value still waits (the role changed): the problem is refused, no next value, and the controls stay removed', async () => {
    const r = await open(rig({ answer: async () => ({ ok: false, kind: 'not_allowed' }), stillWaiting: true })); const first = r.store.state().currentId;
    await r.store.change({ value: '182', unit: 'mg/dL' });
    expect(r.store.state()).toMatchObject({ problem: 'refused', currentId: first });
  });
  it('STORY-014 AC-2 change: rate_limited shows the limit problem and does not retry in a loop', async () => {
    const r = await open(rig({ answer: async () => ({ ok: false, kind: 'rate_limited' }) }));
    await r.store.change({ value: '182', unit: 'mg/dL' }); await r.c.advance(60_000);
    expect(r.store.state().problem).toBe('limit'); expect(r.api.answer).toHaveBeenCalledTimes(1);
  });
  it('STORY-014 AC-8 change: invalid_value from the server is a field problem, the sheet stays', async () => {
    const r = await open(rig({ answer: async () => ({ ok: false, kind: 'invalid_value' }) }));
    await r.store.change({ value: '182', unit: 'mg/dL' });
    expect(r.store.state().problem).toBe('field');
  });
  it('STORY-014 AC-2 VR-4: an unreadable row is saved with the test the person chose: the body is the change body plus marker_code, confirmed, and the row leaves the queue', async () => {
    const r = await open(rig({ values: [val('d1', { markerCode: null, valueOriginal: null, unitOriginal: null })] })); const first = r.store.state().currentId;
    expect(r.store.state().view).toBe('unreadable');
    expect(await r.store.change({ markerCode: 'LDL_C', value: '142', unit: 'mg/dL' })).toBe(true);
    expect(sentIds(r)).toEqual([first]);
    expect(Object.keys(sentBodies(r)[0]!).sort()).toEqual(['marker_code', 'unit_normalised', 'unit_original', 'value_normalised', 'value_original', 'verification_status']);
    expect(sentBodies(r)[0]).toMatchObject({ marker_code: 'LDL_C', verification_status: 'confirmed' });
    expect(r.store.state().queue.counts.waiting).toBe(0);
  });
  it('STORY-014 AC-8 VR-4: no test chosen gives the field problem and nothing is sent; a unit of another test is refused', async () => {
    const r = await open(rig({ values: [val('d1', { markerCode: null, valueOriginal: null })] }));
    expect(await r.store.change({ value: '142', unit: 'mg/dL' })).toBe(false); expect(r.store.state().problem).toBe('field');
    expect(await r.store.change({ markerCode: 'LDL_C', value: '6.1', unit: '%' })).toBe(false);
    expect(r.api.answer).not.toHaveBeenCalled();
  });
  it('STORY-014 AC-2 a second press while saving is ignored (the buttons ignore a second press)', async () => {
    let release: (a: ServerAnswer) => void = () => {};
    const r = await open(rig({ answer: () => new Promise<ServerAnswer>((res) => { release = res; }) }));
    const one = r.store.change({ value: '182', unit: 'mg/dL' });
    expect(r.store.state().saving).toBe(true);
    expect(await r.store.change({ value: '182', unit: 'mg/dL' })).toBe(false);
    r.store.answer('matches');
    await settle(); expect(r.api.answer).toHaveBeenCalledTimes(1);
    release({ ok: true }); await one;
    expect(r.api.answer).toHaveBeenCalledTimes(1);
  });
});

describe('STORY-014 AC-2 a held answer that fails, and the session that ends (decision D3, SEC-A11-05)', () => {
  it('STORY-014 AC-2 a network failure, a 5xx or a time-out after the person left: lastFailed is shown once (review-last-failed), the value waits again and is first in the queue; one registered code, no data', async () => {
    for (const kind of ['network', 'server'] as const) {
      const r = await open(rig({ answer: async () => ({ ok: false, kind }) })); const first = r.store.state().currentId;
      r.store.answer('matches'); await r.store.back();
      const s = r.store.state();
      expect(s.lastFailed, kind).toBe(true);
      expect(s.queue.items[0]!.id, kind).toBe(first); expect(s.queue.counts.waiting, kind).toBe(3);
      expect(r.codes, kind).toEqual(['review_save_failed']);
      r.store.dismissLastFailed(); expect(r.store.state().lastFailed).toBe(false);
      await r.c.advance(3_600_000); expect(r.api.answer, `${kind}: never retried`).toHaveBeenCalledTimes(1);
    }
  });
  it('STORY-014 AC-2 the same failure at the end of the snackbar (the person is still on the review) is told the same way, and the value is back in the queue', async () => {
    const r = await open(rig({ answer: async () => ({ ok: false, kind: 'network' }) })); const first = r.store.state().currentId;
    r.store.answer('matches'); await r.c.advance(8000);
    expect(r.store.state().lastFailed).toBe(true); expect(r.store.state().queue.items.some((v) => v.id === first)).toBe(true);
  });
  it('STORY-014 AC-2 invalid_transition and not_allowed on a left screen are silent: nothing is shown, nothing is restored (the value is not waiting any more, someone else answered it or the report went to Trash)', async () => {
    for (const kind of ['invalid_transition', 'not_allowed'] as const) {
      const r = await open(rig({ answer: async () => ({ ok: false, kind }), stillWaiting: false }));
      r.store.answer('matches'); await r.store.back();
      expect(r.store.state().lastFailed, kind).toBe(false); expect(r.store.state().problem, kind).toBeNull();
      expect(r.api.stillWaiting, kind).toHaveBeenCalledTimes(1);
    }
  });
  it('STORY-014 AC-7 a role lost while holding: not_allowed with the value still waiting restores it, and the open screen shows refused', async () => {
    const r = await open(rig({ answer: async () => ({ ok: false, kind: 'not_allowed' }), stillWaiting: true })); const first = r.store.state().currentId;
    r.store.answer('matches'); await r.c.advance(8000);
    expect(r.store.state().problem).toBe('refused'); expect(r.store.state().queue.items.some((v) => v.id === first)).toBe(true);
  });
  it('STORY-014 AC-2 a failed answer does not stop the next one: v1 fails, v2 is sent', async () => {
    let n2 = 0; const r = await open(rig({ answer: async () => (++n2 === 1 ? { ok: false, kind: 'network' } : { ok: true }) }));
    r.store.answer('matches'); r.store.answer('matches'); await r.c.advance(8000);
    expect(r.api.answer).toHaveBeenCalledTimes(2);
  });
  it('STORY-014 AC-2 sign-out flushes first: the held answer is sent with the same account\'s token, then the hold is empty', async () => {
    const r = await open(rig()); const first = r.store.state().currentId;
    r.store.answer('matches');
    const p = r.store.signOut(); await settle(); await p;
    expect(sentIds(r)).toEqual([first]); expect(r.api.answer.mock.calls[0]![0]).toBe(jwt(ACCT)); expect(r.store.held()).toBe(false);
  });
  it('STORY-014 AC-2 sign-out does not wait for ever: a send that never answers lets the sign-out go on after the limit', async () => {
    const r = await open(rig({ answer: () => new Promise<ServerAnswer>(() => {}) }));
    r.store.answer('matches');
    let done = false; const p = r.store.signOut().then(() => { done = true; });
    await settle(); expect(done).toBe(false);
    await r.c.advance(10_000); await p; expect(done).toBe(true);
    expect(r.api.answer).toHaveBeenCalledTimes(1);
  });
  it('STORY-014 AC-2 after the session ended (endSession) nothing is sent: the held answer is dropped, the timer does nothing, the state is empty', async () => {
    const r = await open(rig());
    r.store.answer('matches'); r.store.endSession();
    await r.c.advance(60_000); await r.store.leave(); await r.store.background();
    expect(r.api.answer).not.toHaveBeenCalled(); expect(r.store.state().status).toBe('idle'); expect(r.store.held()).toBe(false);
  });
  it('STORY-014 AC-2 with no token any more (the session is gone) the held answer is not sent, for every trigger', async () => {
    for (const how of ['timer', 'leave', 'background'] as const) {
      const r = await open(rig()); r.store.answer('matches'); r.account.sub = null;
      if (how === 'timer') await r.c.advance(8000); else await r.store[how]();
      expect(r.api.answer, how).not.toHaveBeenCalled();
    }
  });
  it('STORY-014 AC-2 under another account the first account\'s answer is never sent (the token no longer names the account that answered)', async () => {
    for (const how of ['timer', 'leave'] as const) {
      const r = await open(rig()); r.store.answer('matches'); r.account.sub = 'acct-2';
      if (how === 'timer') await r.c.advance(8000); else await r.store.leave();
      expect(r.api.answer, how).not.toHaveBeenCalled();
    }
  });
});

describe('STORY-014 AC-2 what is written is the columns S5-A10 grants, one row, and never a move back', () => {
  it('STORY-014 AC-2 across every answer kind the bodies hold only granted columns, never raw_text, origin, confidence, bbox, page_no, ref_*, verified_by or verified_at, and never the status pending or auto_accepted', async () => {
    const r = await open(rig({ values: [val('d1'), val('d1'), val('d1'), val('d1', { markerCode: null, valueOriginal: null })] }));
    r.store.answer('matches'); r.store.answer('notResult');
    await r.store.change({ value: '182', unit: 'mg/dL' });
    r.store.openUnreadable(); await r.store.change({ markerCode: 'LDL_C', value: '142', unit: 'mg/dL' });
    await r.store.leave(); await r.c.advance(60_000);
    expect(r.api.answer).toHaveBeenCalledTimes(4);
    const granted = new Set(['value_original', 'unit_original', 'value_normalised', 'unit_normalised', 'marker_code', 'verification_status']);
    for (const body of sentBodies(r)) {
      for (const k of Object.keys(body)) expect(granted.has(k), k).toBe(true);
      expect(['confirmed', 'rejected']).toContain(body.verification_status);
    }
    // one row at a time: every call names one value id, and no id is written twice
    expect(new Set(sentIds(r)).size).toBe(4);
  });
  it('STORY-014 AC-2 the range is read-only: change() takes no range fields, and a body built from a call that offers some still holds no ref_* key', async () => {
    const r = await open(rig());
    await r.store.change({ value: '182', unit: 'mg/dL', ...({ refLow: 1, refHigh: 2, ref_low: 1, ref_high: 2 } as object) } as { value: string; unit: string });
    for (const body of sentBodies(r)) for (const k of Object.keys(body)) expect(k).not.toMatch(/^ref_/);
  });
});

describe('STORY-096 AC-3 the review store leaves no name, marker, value or raw text in any output', () => {
  it('STORY-096 AC-3 a flow over canary values, with failures of every kind, writes only registered codes to onCode and nothing to the console', async () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
    const canary = (o: Partial<ReviewValue> = {}) => val('d1', { rawText: 'CANARY-RAW', markerCode: 'LDL_C', valueOriginal: '987.65', unitOriginal: 'mg/dL', ...o });
    const kinds: ServerAnswer[] = [{ ok: false, kind: 'network' }, { ok: false, kind: 'server' }, { ok: false, kind: 'rate_limited' }, { ok: false, kind: 'invalid_value' }, { ok: false, kind: 'invalid_transition' }, { ok: false, kind: 'not_allowed' }];
    const all: string[] = [];
    for (const kind of kinds) {
      const r = await open(rig({ values: [canary(), canary(), canary({ markerCode: null })], answer: async () => kind }));
      r.store.answer('matches'); await r.store.back();
      r.store.start(); await r.store.change({ value: '182', unit: 'mg/dL' }); await r.store.retrySave();
      all.push(...r.codes);
    }
    const registered = new Set((JSON.parse(readFileSync(resolve(import.meta.dirname, '../src/log-codes.json'), 'utf8')) as { events: string[] }).events);
    expect(all.length).toBeGreaterThan(0);
    for (const c of all) { expect(c).not.toMatch(/CANARY|987|LDL|mg/i); expect(registered.has(c), `code ${c} is registered in log-codes.json`).toBe(true); }
    for (const s of spies) expect(s).not.toHaveBeenCalled();
  });
});
