// STORY-014 AC-2 and AC-3 "hold" (S5-A11): the team lead's decision of 22 Dec 2026 (option A, contract question 1). "Yes, it matches" and "Not a test result" are HELD on the device while the Undo snackbar shows; Undo sends nothing; the answer is sent
// when the snackbar ends, when the next answer is given, when the screen is left or the app goes to the background, or when the person signs out. It is sent exactly once. A typed change (VR-3, VR-4) is never held.
// This file tests the hold itself; the whole flow through the store (Undo, leaving, backgrounding, sign-out, accounts, failures) is in STORY-014.review-controller.test.ts. Plan: docs/testing/s5/S5-A11.md ("The held answer"); security: docs/security/S5-A11-plan.md section 4, SEC-A11-05.
// Module under test: packages/core/src/review/held-answer.ts, exported through packages/core/src/review/index.ts
//   createAnswerHold<A>({ send(answer, reason): void | Promise, startTimer(fn, ms), clearTimer(handle), durationMs: number | (() => number) }) -> { hold(answer): void; undo(): boolean; flush(reason): Promise<void>; drop(): void; pending(): A | null; pause(): void; resume(): void }
//   reasons: 'timer' | 'leave' | 'background' | 'next' | 'signout'. pause() (web: the pointer is over the snackbar or focus is inside it) stops the timer without sending; resume() starts a full duration again.
//   REVIEW_CONFIG.snackbarMs: { android: 8000, androidScreenReader: 15000, web: 15000 }: the one place the durations are written.
// Fake clock, no real time: every wait is a state, never a sleep.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { REVIEW_CONFIG, createAnswerHold } from '../src/review/index.ts';

type Reason = 'timer' | 'leave' | 'background' | 'next' | 'signout';
const REASONS: Reason[] = ['timer', 'leave', 'background', 'next', 'signout'];
interface Answer { valueId: string; status: 'confirmed' | 'rejected' }
const settle = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };

/** a clock the test advances by hand; timers fire in order */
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
    timers: () => timers.size,
  };
}
const ans = (valueId: string, status: 'confirmed' | 'rejected' = 'confirmed'): Answer => ({ valueId, status });

function rig(duration: number | (() => number) = 8000, sendImpl?: (a: Answer, r: Reason) => void | Promise<unknown>) {
  const c = clock(); const sent: Array<{ answer: Answer; reason: Reason }> = [];
  const hold = createAnswerHold<Answer>({ send: (answer, reason) => { sent.push({ answer, reason }); return sendImpl?.(answer, reason); }, startTimer: c.startTimer, clearTimer: c.clearTimer, durationMs: duration });
  return { hold, c, sent, ids: () => sent.map((s) => s.answer.valueId) };
}

describe('STORY-014 AC-2 hold: the answer is held while the snackbar shows', () => {
  it('STORY-014 AC-2 hold: pressing the answer sends nothing at once; send has zero calls while the snackbar shows, and the answer is the one pending', async () => {
    const r = rig();
    r.hold.hold(ans('v1'));
    await r.c.advance(7999);
    expect(r.sent).toEqual([]);
    expect(r.hold.pending()).toEqual(ans('v1'));
  });
  it('STORY-014 AC-2 hold: when the duration ends the answer is sent exactly once, with its own body, for the reason "timer"', async () => {
    const r = rig();
    r.hold.hold(ans('v1'));
    await r.c.advance(7999); expect(r.sent).toHaveLength(0);
    await r.c.advance(1); expect(r.sent).toEqual([{ answer: ans('v1'), reason: 'timer' }]);
    await r.c.advance(3_600_000); expect(r.sent).toHaveLength(1);
    expect(r.hold.pending()).toBeNull();
  });
  it('STORY-014 AC-2 hold: the durations are written once, in the review configuration: Android 8000, Android with a screen reader 15000, web 15000', () => {
    expect(REVIEW_CONFIG.snackbarMs).toEqual({ android: 8000, androidScreenReader: 15000, web: 15000 });
  });
  it.each([[8000], [15000]])('STORY-014 AC-2 hold: with a duration of %i the answer goes out at that moment and not one tick before', async (ms) => {
    const r = rig(ms);
    r.hold.hold(ans('v1'));
    await r.c.advance(ms - 1); expect(r.sent).toHaveLength(0);
    await r.c.advance(1); expect(r.sent).toHaveLength(1);
  });
  it('STORY-014 AC-2 hold: the duration can be a function read when the answer is held (a screen reader switched on in between)', async () => {
    let ms = 8000; const r = rig(() => ms);
    r.hold.hold(ans('v1')); await r.c.advance(8000); expect(r.sent).toHaveLength(1);
    ms = 15000; r.hold.hold(ans('v2')); await r.c.advance(14999); expect(r.sent).toHaveLength(1); await r.c.advance(1); expect(r.sent).toHaveLength(2);
  });
});

describe('STORY-014 AC-2 hold: Undo sends nothing', () => {
  it('STORY-014 AC-2 hold: Undo cancels. After Undo, advancing the clock by an hour sends nothing; pending() is empty; a second Undo does nothing', async () => {
    const r = rig();
    r.hold.hold(ans('v1'));
    await r.c.advance(2000);
    expect(r.hold.undo()).toBe(true);
    await r.c.advance(3_600_000);
    expect(r.sent).toEqual([]); expect(r.hold.pending()).toBeNull(); expect(r.c.timers()).toBe(0);
    expect(r.hold.undo()).toBe(false);
    await r.c.advance(3_600_000); expect(r.sent).toEqual([]);
  });
  it('STORY-014 AC-3 hold: Undo on "Not a test result" sends nothing either, and a later flush of any kind sends nothing for it', async () => {
    const r = rig();
    r.hold.hold(ans('v9', 'rejected'));
    r.hold.undo();
    for (const reason of REASONS) await r.hold.flush(reason);
    expect(r.sent).toEqual([]);
  });
  it('STORY-014 AC-2 hold: after Undo the same value can be answered again and that second answer is sent once', async () => {
    const r = rig();
    r.hold.hold(ans('v1')); r.hold.undo();
    r.hold.hold(ans('v1', 'rejected'));
    await r.c.advance(8000);
    expect(r.sent.map((s) => [s.answer.valueId, s.answer.status])).toEqual([['v1', 'rejected']]);
  });
  it('STORY-014 AC-2 hold: Undo with nothing held is false and sends nothing', () => {
    const r = rig(); expect(r.hold.undo()).toBe(false); expect(r.sent).toEqual([]);
  });
});

describe('STORY-014 AC-2 hold: the other ways the answer goes out', () => {
  it('STORY-014 AC-2 hold: leaving the screen flushes: sent once at once, the timer is cleared, a later clock advance sends nothing more', async () => {
    const r = rig();
    r.hold.hold(ans('v1'));
    await r.hold.flush('leave');
    expect(r.sent).toEqual([{ answer: ans('v1'), reason: 'leave' }]);
    expect(r.c.timers()).toBe(0);
    await r.c.advance(3_600_000); expect(r.sent).toHaveLength(1); expect(r.hold.pending()).toBeNull();
  });
  it('STORY-014 AC-2 hold: the app going to the background flushes once; flushing again, or returning later, does not send again', async () => {
    const r = rig();
    r.hold.hold(ans('v1'));
    await r.hold.flush('background');
    expect(r.sent).toEqual([{ answer: ans('v1'), reason: 'background' }]);
    await r.hold.flush('background'); await r.c.advance(60_000);
    expect(r.sent).toHaveLength(1);
  });
  it('STORY-014 AC-2 hold: a second answer while the first is held sends the first first (reason "next"), in order, then holds the second; two answers send two requests, each once', async () => {
    const r = rig();
    r.hold.hold(ans('v1'));
    r.hold.hold(ans('v2', 'rejected'));
    await settle();
    expect(r.sent).toEqual([{ answer: ans('v1'), reason: 'next' }]);
    expect(r.hold.pending()).toEqual(ans('v2', 'rejected'));
    await r.c.advance(8000);
    expect(r.ids()).toEqual(['v1', 'v2']);
    await r.c.advance(60_000); expect(r.sent).toHaveLength(2);
  });
  it('STORY-014 AC-2 hold: at most one answer is held at a time; five quick answers send four at once, in order, and hold the fifth', async () => {
    const r = rig();
    for (const id of ['v1', 'v2', 'v3', 'v4', 'v5']) r.hold.hold(ans(id));
    await settle();
    expect(r.ids()).toEqual(['v1', 'v2', 'v3', 'v4']);
    expect(r.hold.pending()?.valueId).toBe('v5');
    await r.c.advance(8000); expect(r.ids()).toEqual(['v1', 'v2', 'v3', 'v4', 'v5']);
  });
  it('STORY-014 AC-2 hold: the second answer restarts the snackbar time: the first answer going out does not shorten the second one\'s Undo', async () => {
    const r = rig();
    r.hold.hold(ans('v1')); await r.c.advance(5000);
    r.hold.hold(ans('v2'));
    await r.c.advance(7999); expect(r.ids()).toEqual(['v1']);
    expect(r.hold.pending()?.valueId).toBe('v2');
    await r.c.advance(1); expect(r.ids()).toEqual(['v1', 'v2']);
  });
  it('STORY-014 AC-2 hold: pause stops the timer without sending, resume starts a full duration again (web: pointer over or focus inside the snackbar)', async () => {
    const r = rig(15000);
    r.hold.hold(ans('v1'));
    await r.c.advance(14000); r.hold.pause();
    await r.c.advance(600_000); expect(r.sent).toEqual([]); expect(r.hold.pending()).not.toBeNull();
    r.hold.resume();
    await r.c.advance(14999); expect(r.sent).toEqual([]);
    await r.c.advance(1); expect(r.ids()).toEqual(['v1']);
    // a pause and a resume with nothing held do nothing
    r.hold.pause(); r.hold.resume(); await r.c.advance(60_000); expect(r.sent).toHaveLength(1); expect(r.c.timers()).toBe(0);
  });
  it('STORY-014 AC-2 hold: Undo while paused still works and sends nothing; a flush while paused (the person leaves) still sends once', async () => {
    const a = rig(15000);
    a.hold.hold(ans('v1')); a.hold.pause(); expect(a.hold.undo()).toBe(true);
    a.hold.resume(); await a.c.advance(600_000); expect(a.sent).toEqual([]);
    const b = rig(15000);
    b.hold.hold(ans('v1')); b.hold.pause(); await b.hold.flush('leave'); b.hold.resume(); await b.c.advance(600_000);
    expect(b.sent).toEqual([{ answer: ans('v1'), reason: 'leave' }]);
  });
});

describe('STORY-014 AC-2 hold: exactly once, whatever the order of the triggers', () => {
  it.each(REASONS)('STORY-014 AC-2 hold: flush(%s) twice sends once; a flush after the timer sends nothing more; the timer firing after a flush sends nothing', async (reason) => {
    const a = rig(); a.hold.hold(ans('v1')); await a.hold.flush(reason); await a.hold.flush(reason); await a.c.advance(60_000);
    expect(a.sent).toHaveLength(1);
    const b = rig(); b.hold.hold(ans('v1')); await b.c.advance(8000); await b.hold.flush(reason); expect(b.sent).toHaveLength(1);
    const c = rig(); c.hold.hold(ans('v1')); await Promise.all([c.hold.flush(reason), c.hold.flush('leave'), c.hold.flush('background')]); await c.c.advance(60_000);
    expect(c.sent).toHaveLength(1);
  });
  it('STORY-014 AC-2 hold: flush with nothing held sends nothing, for every reason', async () => {
    const r = rig();
    for (const reason of REASONS) await r.hold.flush(reason);
    expect(r.sent).toEqual([]);
  });
  it('STORY-014 AC-2 hold: the flush reason is passed to send as it is', async () => {
    for (const reason of REASONS) { const r = rig(); r.hold.hold(ans('v1')); await r.hold.flush(reason); expect(r.sent[0]!.reason).toBe(reason); }
  });
  it('STORY-014 AC-2 hold: a send that throws or rejects does not break the hold: nothing is thrown out of flush, and the next answer is held and sent normally', async () => {
    const r = rig(8000, () => { throw new Error('boom'); });
    r.hold.hold(ans('v1')); await expect(r.hold.flush('leave')).resolves.toBeUndefined();
    r.hold.hold(ans('v2')); await r.c.advance(8000);
    expect(r.ids()).toEqual(['v1', 'v2']);
    const q = rig(8000, () => Promise.reject(new Error('boom')));
    q.hold.hold(ans('v1')); q.hold.hold(ans('v2')); await expect(q.hold.flush('background')).resolves.toBeUndefined();
    expect(q.ids()).toEqual(['v1', 'v2']);
  });
  it('STORY-014 AC-2 hold: a failed send is never retried by the hold (no queue): one call, then nothing, however long the clock runs', async () => {
    const r = rig(8000, () => Promise.reject(new Error('network')));
    r.hold.hold(ans('v1')); await r.c.advance(8000); await r.c.advance(3_600_000);
    expect(r.sent).toHaveLength(1);
  });
  it('STORY-014 AC-2 hold: drop() forgets the held answer without sending it, clears the timer, and a later flush sends nothing (the session ended)', async () => {
    const r = rig(); r.hold.hold(ans('v1')); r.hold.drop();
    await r.hold.flush('signout'); await r.c.advance(60_000);
    expect(r.sent).toEqual([]); expect(r.hold.pending()).toBeNull(); expect(r.c.timers()).toBe(0);
  });
});

describe('STORY-014 AC-2 hold: memory only (SEC-A11-05)', () => {
  it('STORY-014 AC-2 hold: the module imports nothing but its own folder and names no storage, network, history or logging API', () => {
    const src = readFileSync(resolve(import.meta.dirname, '../src/review/held-answer.ts'), 'utf8');
    for (const i of [...src.matchAll(/^\s*import\s[^;]*?from\s+['"]([^'"]+)['"]/gm)].map((m) => m[1]!)) expect(i, i).toMatch(/^\.\//);
    expect(src).not.toMatch(/\b(localStorage|sessionStorage|indexedDB|AsyncStorage|MMKV|SQLite|caches\b|navigator\.|history\.|document\.|fetch\(|XMLHttpRequest|WebSocket|console\.)/);
  });
  it('STORY-014 AC-2 hold: the review code that holds answers keeps them in no storage: no storage API and no persisted state in the whole of packages/core/src/review', () => {
    const dir = resolve(import.meta.dirname, '../src/review');
    for (const f of ['held-answer.ts', 'controller.ts', 'queue.ts', 'answer.ts', 'api.ts']) {
      const src = readFileSync(resolve(dir, f), 'utf8');
      expect(src, f).not.toMatch(/\b(localStorage|sessionStorage|indexedDB|AsyncStorage|MMKV|SQLite|caches\.open|history\.(push|replace)State|console\.)/);
    }
  });
});
