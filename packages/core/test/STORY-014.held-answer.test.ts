// STORY-014 AC-2 and AC-3 "hold" (S5-A11): the team lead's decision of 22 Dec 2026 (option A, contract question 1). "Yes, it matches" and "Not a test result" are HELD on the device while the Undo snackbar shows; Undo sends nothing; the answer is sent
// when the snackbar ends, when the next answer is given, when the screen is left, when the app goes to the background, or when the person signs out. It is sent exactly once. A typed change (VR-3, VR-4) is never held.
// Plan: docs/testing/s5/S5-A11.md ("The held answer"); security: docs/security/S5-A11-plan.md section 4 and SEC-A11-05. Fake clock, no real time: every wait is a state, never a sleep.
// Module under test (proposed by the qa-lead; tell the qa-lead before renaming): packages/core/src/review/held-answer.ts
//   holdDurationMs({ platform: 'android' | 'web', screenReader: boolean }): number            android 8000, android with a screen reader 15000, web 15000 (the screen reader does not shorten the web's 15000)
//   createAnswerHold({
//     send(answer, opts: { reason: Reason; keepalive: boolean }): Promise<{ ok: true } | { ok: false; kind: 'transient' | 'gone' | 'unauthorized' }>,   one PATCH; a rejection counts as 'transient'
//     accountId(): string | null,            the signed-in account NOW (null once the session has ended)
//     startTimer(fn: () => void, ms: number): unknown, clearTimer(handle: unknown): void,
//     durationMs: number, signOutWaitMs?: number,
//     onFailed?(answer, kind: 'transient' | 'gone'): void,     called once per failed send; 'unauthorized' is dropped silently (the person is signed out)
//   }) -> { hold(answer): Promise<void>; undo(): Answer | null; flush(reason: Reason): Promise<void>; pause(): void; resume(): void; drop(): void; pending(): Answer | null }
//   Answer = { accountId: string; valueId: string; body: { verification_status: 'confirmed' | 'rejected' } }; Reason = 'timer' | 'leave' | 'background' | 'next' | 'signout'
//   `send` gets `keepalive: true` for 'leave', 'background' and 'signout' (the web page may close) and false for 'timer' and 'next'.
//   pause() (web: pointer over the snackbar or focus inside it) stops the timer without sending; resume() starts a full duration again.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createAnswerHold, holdDurationMs } from '../src/review/held-answer.ts';

type Answer = { accountId: string; valueId: string; body: { verification_status: 'confirmed' | 'rejected' } };
type Reason = 'timer' | 'leave' | 'background' | 'next' | 'signout';
type Result = { ok: true } | { ok: false; kind: 'transient' | 'gone' | 'unauthorized' };
const REASONS: Reason[] = ['timer', 'leave', 'background', 'next', 'signout'];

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
        timers.delete(next[0]); now = next[1].at; next[1].fn(); await Promise.resolve();
      }
      now = end; await settle();
    },
    timers: () => timers.size,
  };
}
const settle = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
const ans = (valueId: string, status: 'confirmed' | 'rejected' = 'confirmed', accountId = 'acct-1'): Answer => ({ accountId, valueId, body: { verification_status: status } });

function rig(o: { result?: Result | (() => Promise<Result>); duration?: number; account?: string | null; signOutWaitMs?: number } = {}) {
  const c = clock(); const sent: Array<{ answer: Answer; reason: Reason; keepalive: boolean }> = []; const failed: Array<{ answer: Answer; kind: string }> = [];
  const state = { account: o.account === undefined ? 'acct-1' : o.account };
  const hold = createAnswerHold({
    send: async (answer: Answer, opts: { reason: Reason; keepalive: boolean }) => { sent.push({ answer, reason: opts.reason, keepalive: opts.keepalive }); return typeof o.result === 'function' ? o.result() : (o.result ?? { ok: true }); },
    accountId: () => state.account, startTimer: c.startTimer, clearTimer: c.clearTimer, durationMs: o.duration ?? 8000, signOutWaitMs: o.signOutWaitMs ?? 2000,
    onFailed: (answer: Answer, kind: string) => { failed.push({ answer, kind }); },
  } as Parameters<typeof createAnswerHold>[0]);
  return { hold, c, sent, failed, state, ids: () => sent.map((s) => s.answer.valueId) };
}

describe('STORY-014 AC-2 hold the answer is held while the snackbar shows', () => {
  it('STORY-014 AC-2 hold: pressing the answer sends nothing at once; send has zero calls while the snackbar shows', async () => {
    const r = rig();
    await r.hold.hold(ans('v1'));
    await r.c.advance(7999);
    expect(r.sent).toEqual([]);
    expect(r.hold.pending()).toEqual(ans('v1'));
  });
  it('STORY-014 AC-2 hold: when the duration ends the answer is sent exactly once, with its own body and the account that gave it', async () => {
    const r = rig();
    await r.hold.hold(ans('v1'));
    await r.c.advance(7999); expect(r.sent).toHaveLength(0);
    await r.c.advance(1); expect(r.sent).toHaveLength(1);
    expect(r.sent[0]).toEqual({ answer: ans('v1'), reason: 'timer', keepalive: false });
    await r.c.advance(3_600_000); expect(r.sent).toHaveLength(1);
    expect(r.hold.pending()).toBeNull();
  });
  it('STORY-014 AC-2 hold: the durations are Android 8000, Android with a screen reader 15000, web 15000 (one config, never typed in a screen)', () => {
    expect(holdDurationMs({ platform: 'android', screenReader: false })).toBe(8000);
    expect(holdDurationMs({ platform: 'android', screenReader: true })).toBe(15000);
    expect(holdDurationMs({ platform: 'web', screenReader: false })).toBe(15000);
    expect(holdDurationMs({ platform: 'web', screenReader: true })).toBe(15000);
  });
  it.each([[8000], [15000]])('STORY-014 AC-2 hold: with a duration of %i the answer goes out at that moment and not one tick before', async (ms) => {
    const r = rig({ duration: ms });
    await r.hold.hold(ans('v1'));
    await r.c.advance(ms - 1); expect(r.sent).toHaveLength(0);
    await r.c.advance(1); expect(r.sent).toHaveLength(1);
  });
});

describe('STORY-014 AC-2 hold Undo sends nothing', () => {
  it('STORY-014 AC-2 hold: Undo cancels. After Undo, advancing the clock by an hour sends nothing; pending() is empty; a second Undo does nothing', async () => {
    const r = rig();
    await r.hold.hold(ans('v1'));
    await r.c.advance(2000);
    expect(r.hold.undo()).toEqual(ans('v1'));
    await r.c.advance(3_600_000);
    expect(r.sent).toEqual([]); expect(r.hold.pending()).toBeNull(); expect(r.c.timers()).toBe(0);
    expect(r.hold.undo()).toBeNull();
    await r.c.advance(3_600_000); expect(r.sent).toEqual([]);
  });
  it('STORY-014 AC-3 hold: Undo on "Not a test result" sends nothing either, and a later flush of any kind sends nothing for it', async () => {
    const r = rig();
    await r.hold.hold(ans('v9', 'rejected'));
    r.hold.undo();
    for (const reason of REASONS) await r.hold.flush(reason);
    expect(r.sent).toEqual([]);
  });
  it('STORY-014 AC-2 hold: after Undo the same value can be answered again and that second answer is sent once', async () => {
    const r = rig();
    await r.hold.hold(ans('v1')); r.hold.undo();
    await r.hold.hold(ans('v1', 'rejected'));
    await r.c.advance(8000);
    expect(r.sent.map((s) => [s.answer.valueId, s.answer.body.verification_status])).toEqual([['v1', 'rejected']]);
  });
});

describe('STORY-014 AC-2 hold the other ways the answer goes out', () => {
  it('STORY-014 AC-2 hold: leaving the screen (Back, route change) flushes: sent once at once, the timer is cleared, a later clock advance sends nothing more', async () => {
    const r = rig();
    await r.hold.hold(ans('v1'));
    await r.hold.flush('leave');
    expect(r.sent).toEqual([{ answer: ans('v1'), reason: 'leave', keepalive: true }]);
    expect(r.c.timers()).toBe(0);
    await r.c.advance(3_600_000); expect(r.sent).toHaveLength(1);
  });
  it('STORY-014 AC-2 hold: the app going to the background flushes once; returning later does not send again (web uses a request that survives the page: keepalive)', async () => {
    const r = rig();
    await r.hold.hold(ans('v1'));
    await r.hold.flush('background');
    expect(r.sent).toEqual([{ answer: ans('v1'), reason: 'background', keepalive: true }]);
    await r.hold.flush('background'); await r.c.advance(60_000);
    expect(r.sent).toHaveLength(1);
  });
  it('STORY-014 AC-2 hold: a second answer while the first is held flushes the first first, in order, then holds the second; two answers send two requests, each once', async () => {
    const r = rig();
    await r.hold.hold(ans('v1'));
    await r.hold.hold(ans('v2', 'rejected'));
    expect(r.ids()).toEqual(['v1']); expect(r.sent[0]!.reason).toBe('next'); expect(r.sent[0]!.keepalive).toBe(false);
    expect(r.hold.pending()).toEqual(ans('v2', 'rejected'));
    await r.c.advance(8000);
    expect(r.ids()).toEqual(['v1', 'v2']);
    await r.c.advance(60_000); expect(r.sent).toHaveLength(2);
  });
  it('STORY-014 AC-2 hold: at most one answer is held at a time; five quick answers send four at once and hold the fifth', async () => {
    const r = rig();
    for (const id of ['v1', 'v2', 'v3', 'v4', 'v5']) await r.hold.hold(ans(id));
    expect(r.ids()).toEqual(['v1', 'v2', 'v3', 'v4']);
    expect(r.hold.pending()?.valueId).toBe('v5');
    await r.c.advance(8000); expect(r.ids()).toEqual(['v1', 'v2', 'v3', 'v4', 'v5']);
  });
  it('STORY-014 AC-2 hold: the next answer is sent after the first one finished (slow first send: no overtaking)', async () => {
    let release: (r: Result) => void = () => {};
    const order: string[] = [];
    const c = clock();
    const hold = createAnswerHold({
      send: (a: Answer) => { order.push(`start ${a.valueId}`); return a.valueId === 'v1' ? new Promise<Result>((res) => { release = (x) => { order.push('end v1'); res(x); }; }) : Promise.resolve({ ok: true } as Result).then((x) => { order.push('end v2'); return x; }); },
      accountId: () => 'acct-1', startTimer: c.startTimer, clearTimer: c.clearTimer, durationMs: 8000,
    } as unknown as Parameters<typeof createAnswerHold>[0]);
    await hold.hold(ans('v1'));
    const second = hold.hold(ans('v2'));
    await settle();
    release({ ok: true }); await second; await c.advance(8000);
    expect(order).toEqual(['start v1', 'end v1', 'start v2', 'end v2']);
  });
  it('STORY-014 AC-2 hold: pause stops the timer without sending, resume starts a full duration again (web: pointer over or focus inside the snackbar)', async () => {
    const r = rig({ duration: 15000 });
    await r.hold.hold(ans('v1'));
    await r.c.advance(14000); r.hold.pause();
    await r.c.advance(600_000); expect(r.sent).toEqual([]); expect(r.hold.pending()).not.toBeNull();
    r.hold.resume();
    await r.c.advance(14999); expect(r.sent).toEqual([]);
    await r.c.advance(1); expect(r.ids()).toEqual(['v1']);
    // a pause with nothing held, and a resume with nothing held, do nothing
    r.hold.pause(); r.hold.resume(); await r.c.advance(60_000); expect(r.sent).toHaveLength(1);
  });
  it('STORY-014 AC-2 hold: Undo while paused still works and sends nothing', async () => {
    const r = rig({ duration: 15000 });
    await r.hold.hold(ans('v1')); r.hold.pause(); expect(r.hold.undo()).toEqual(ans('v1'));
    r.hold.resume(); await r.c.advance(600_000); expect(r.sent).toEqual([]);
  });
});

describe('STORY-014 AC-2 hold exactly once, whatever the order of the triggers', () => {
  it.each(REASONS)('STORY-014 AC-2 hold: flush(%s) twice sends once; flush after the timer sends nothing more; the timer firing after a flush sends nothing', async (reason) => {
    const a = rig(); await a.hold.hold(ans('v1')); await a.hold.flush(reason); await a.hold.flush(reason); await a.c.advance(60_000);
    expect(a.sent).toHaveLength(1);
    const b = rig(); await b.hold.hold(ans('v1')); await b.c.advance(8000); await b.hold.flush(reason); expect(b.sent).toHaveLength(1);
    const c = rig(); await c.hold.hold(ans('v1')); const both = Promise.all([c.hold.flush(reason), c.hold.flush('leave'), c.hold.flush('background')]); await both; await c.c.advance(60_000);
    expect(c.sent).toHaveLength(1);
  });
  it('STORY-014 AC-2 hold: flush with nothing held sends nothing, for every reason', async () => {
    const r = rig();
    for (const reason of REASONS) await r.hold.flush(reason);
    expect(r.sent).toEqual([]);
  });
  it('STORY-014 AC-2 hold: the flush reasons are passed to send as they are, and keepalive follows the reason (true for leave, background, signout)', async () => {
    for (const reason of REASONS) {
      const r = rig(); await r.hold.hold(ans('v1')); await r.hold.flush(reason);
      expect(r.sent[0]).toMatchObject({ reason, keepalive: reason === 'leave' || reason === 'background' || reason === 'signout' });
    }
  });
});

describe('STORY-014 AC-2 hold sign-out and the end of the session: an answer is never written under another account or after the session ended', () => {
  it('STORY-014 AC-2 hold: a sign-out the person starts flushes the held answer first, with the same account, and waits for it', async () => {
    const r = rig();
    await r.hold.hold(ans('v1'));
    await r.hold.flush('signout');
    expect(r.sent).toEqual([{ answer: ans('v1'), reason: 'signout', keepalive: true }]);
  });
  it('STORY-014 AC-2 hold: sign-out does not wait for ever: after signOutWaitMs it lets the sign-out go on; a late result is not reported twice', async () => {
    const r = rig({ result: () => new Promise<Result>(() => {}), signOutWaitMs: 2000 });
    await r.hold.hold(ans('v1'));
    let done = false; const p = r.hold.flush('signout').then(() => { done = true; });
    await r.c.advance(1999); expect(done).toBe(false);
    await r.c.advance(1); await p; expect(done).toBe(true);
    expect(r.sent).toHaveLength(1); expect(r.failed).toEqual([]);
  });
  it('STORY-014 AC-2 hold: after the session ended (accountId is null) the answer is dropped, never sent, for every reason', async () => {
    for (const reason of REASONS) {
      const r = rig(); await r.hold.hold(ans('v1')); r.state.account = null;
      await r.hold.flush(reason); await r.c.advance(60_000);
      expect(r.sent, reason).toEqual([]); expect(r.hold.pending(), reason).toBeNull();
    }
  });
  it('STORY-014 AC-2 hold: when another account is signed in now, the first account\'s answer is dropped, never sent with the new account\'s token', async () => {
    const r = rig();
    await r.hold.hold(ans('v1', 'confirmed', 'acct-1')); r.state.account = 'acct-2';
    await r.hold.flush('leave'); await r.c.advance(60_000);
    expect(r.sent).toEqual([]); expect(r.hold.pending()).toBeNull();
    // and an answer held by the new account is sent normally
    await r.hold.hold(ans('v2', 'confirmed', 'acct-2')); await r.c.advance(8000);
    expect(r.ids()).toEqual(['v2']);
  });
  it('STORY-014 AC-2 hold: a timer that ends after the session ended sends nothing (the idle sign-out has already taken the token)', async () => {
    const r = rig(); await r.hold.hold(ans('v1')); await r.c.advance(5000); r.state.account = null; await r.c.advance(5000);
    expect(r.sent).toEqual([]);
  });
  it('STORY-014 AC-2 hold: a 401 from the server drops the answer and does not retry or report a failure', async () => {
    const r = rig({ result: { ok: false, kind: 'unauthorized' } });
    await r.hold.hold(ans('v1')); await r.c.advance(8000); await r.c.advance(60_000);
    expect(r.sent).toHaveLength(1); expect(r.failed).toEqual([]); expect(r.hold.pending()).toBeNull();
  });
  it('STORY-014 AC-2 hold: drop() forgets the answer without sending (the sign-out that has already ended the session)', async () => {
    const r = rig(); await r.hold.hold(ans('v1')); r.hold.drop(); await r.c.advance(60_000);
    expect(r.sent).toEqual([]); expect(r.hold.pending()).toBeNull(); expect(r.c.timers()).toBe(0);
  });
});

describe('STORY-014 AC-2 hold a write that fails is told once, never retried, never queued', () => {
  it('STORY-014 AC-2 hold: a network failure, a 5xx or a time-out (transient) on a flush after the person left: onFailed once with kind transient; nothing is sent again', async () => {
    for (const result of [{ ok: false, kind: 'transient' } as Result, (async () => { throw new Error('network'); }) as unknown as () => Promise<Result>]) {
      const r = rig({ result });
      await r.hold.hold(ans('v1')); await r.hold.flush('leave'); await r.c.advance(3_600_000);
      expect(r.sent).toHaveLength(1);
      expect(r.failed).toEqual([{ answer: ans('v1'), kind: 'transient' }]);
      expect(r.hold.pending()).toBeNull();
    }
  });
  it('STORY-014 AC-2 hold: a failure at the end of the snackbar and at the next answer is told the same way (the value is waiting again), once', async () => {
    const a = rig({ result: { ok: false, kind: 'transient' } }); await a.hold.hold(ans('v1')); await a.c.advance(8000);
    expect(a.failed.map((f) => f.kind)).toEqual(['transient']);
    const b = rig({ result: { ok: false, kind: 'transient' } }); await b.hold.hold(ans('v1')); await b.hold.hold(ans('v2')); expect(b.failed.map((f) => f.answer.valueId)).toEqual(['v1']);
  });
  it('STORY-014 AC-2 hold: invalid_transition and not_allowed (someone else answered it, or the report went to Trash) come back as kind gone, once; the screen keeps silent about them', async () => {
    const r = rig({ result: { ok: false, kind: 'gone' } });
    await r.hold.hold(ans('v1')); await r.hold.flush('leave');
    expect(r.failed).toEqual([{ answer: ans('v1'), kind: 'gone' }]);
  });
  it('STORY-014 AC-2 hold: a failed answer does not stop the next one: v1 fails, v2 is sent', async () => {
    let n = 0; const r = rig({ result: async () => (++n === 1 ? ({ ok: false, kind: 'transient' } as Result) : ({ ok: true } as Result)) });
    await r.hold.hold(ans('v1')); await r.hold.hold(ans('v2')); await r.c.advance(8000);
    expect(r.ids()).toEqual(['v1', 'v2']); expect(r.failed.map((f) => f.answer.valueId)).toEqual(['v1']);
  });
});

describe('STORY-014 AC-2 hold is memory only', () => {
  it('STORY-014 AC-2 hold: the module imports no storage and no network module, and names none', () => {
    const src = readFileSync(resolve(import.meta.dirname, '../src/review/held-answer.ts'), 'utf8');
    for (const i of [...src.matchAll(/^\s*import\s[^;]*?from\s+['"]([^'"]+)['"]/gm)].map((m) => m[1]!)) expect(i, i).toMatch(/^\.\//);
    expect(src).not.toMatch(/\b(localStorage|sessionStorage|indexedDB|AsyncStorage|MMKV|SQLite|caches\b|navigator\.|history\.|document\.|fetch\(|XMLHttpRequest|WebSocket|console\.)/);
  });
  it('STORY-014 AC-2 hold: the held answer holds a status word and ids, nothing else (no value, no marker, no name in what is kept)', async () => {
    const r = rig(); await r.hold.hold(ans('v1'));
    expect(Object.keys(r.hold.pending()!).sort()).toEqual(['accountId', 'body', 'valueId']);
    expect(Object.keys(r.hold.pending()!.body)).toEqual(['verification_status']);
  });
});
