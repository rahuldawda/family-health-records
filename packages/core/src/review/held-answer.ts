// S5-A11, team lead decision A (contract question 1): "Yes, it matches" and "Not a test result" are held on the device while the Undo snackbar shows, and sent when it ends,
// when the person gives the next answer, leaves the screen or the app goes to the background. Undo sends nothing. At most one answer is held at a time. Memory only: no storage
// import, nothing logged, and nothing is ever sent twice. The hold knows nothing about the answer; the caller's `send` does.
export type FlushReason = 'timer' | 'leave' | 'background' | 'next' | 'signout';

export interface HoldDeps<A> {
  /** Writes one answer. Called at most once per answer. */
  send: (answer: A, reason: FlushReason) => void | Promise<unknown>;
  startTimer: (fn: () => void, ms: number) => unknown;
  clearTimer: (handle: unknown) => void;
  durationMs: number | (() => number);
}

export interface AnswerHold<A> {
  /** Holds an answer. A held one is sent first, in order. */
  hold(answer: A): void;
  /** Drops the held answer and sends nothing. False when none was held. */
  undo(): boolean;
  /** Sends the held answer now, once. Nothing held: nothing happens. */
  flush(reason: FlushReason): Promise<void>;
  /** Forgets the held answer without sending it (the session ended or the account changed). */
  drop(): void;
  pending(): A | null;
  /** Stops the timer for a while (the pointer or focus is on the snackbar) and starts it again, with the full time. */
  pause(): void;
  resume(): void;
}

export function createAnswerHold<A>(deps: HoldDeps<A>): AnswerHold<A> {
  let held: { answer: A } | null = null;
  let timer: unknown = null;
  const stop = (): void => { if (timer !== null) { deps.clearTimer(timer); timer = null; } };
  const start = (): void => { stop(); timer = deps.startTimer(() => { timer = null; void flush('timer'); }, typeof deps.durationMs === 'function' ? deps.durationMs() : deps.durationMs); };
  async function flush(reason: FlushReason): Promise<void> {
    stop();
    const mine = held;
    held = null; // cleared before the send, so a second flush, or a timer that fires late, finds nothing
    if (!mine) return;
    try { await deps.send(mine.answer, reason); } catch { /* the caller's send reports its own failure; the hold never throws */ }
  }
  return {
    hold(answer) {
      if (held) { const first = held; held = null; stop(); try { void Promise.resolve(deps.send(first.answer, 'next')).catch(() => undefined); } catch { /* the caller's send reports its own failure */ } }
      held = { answer };
      start();
    },
    undo() { const was = held !== null; held = null; stop(); return was; },
    flush,
    drop() { held = null; stop(); },
    pending: () => (held ? held.answer : null),
    pause() { if (held) stop(); },
    resume() { if (held && timer === null) start(); },
  };
}
