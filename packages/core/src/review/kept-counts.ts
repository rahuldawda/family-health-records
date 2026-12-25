// OD-046: "Values to check" stands above the results on Home, so Home's first drawing must already have the right count. The apps keep the counts they read; each answer the server
// accepts moves them at once, with no extra read. The next read is still the truth. Counts and nothing else: no value, name or id is kept or logged here.
export interface KeptCounts { waiting: number; checked: number }

/** The kept counts after one accepted answer: one value fewer waits, never below none. A confirmed or changed value is checked; "Not a test result" is not. */
export function countsAfterAnswer(c: KeptCounts, answer: 'confirmed' | 'rejected'): KeptCounts {
  if (c.waiting <= 0) return c;
  return { waiting: c.waiting - 1, checked: answer === 'confirmed' ? c.checked + 1 : c.checked };
}

/** Answers still on their way when the review is left ("Home" tapped while "Undo" shows): the card reads the count only after them, so that the server's count and the kept one never take the same answer off twice. */
export function createSendingTracker() {
  const open = new Set<Promise<unknown>>();
  const listeners = new Set<() => void>();
  const tell = (): void => { for (const l of [...listeners]) l(); };
  return {
    track(write: Promise<unknown> | null): void {
      if (!write) return;
      open.add(write);
      const done = (): void => { open.delete(write); tell(); };
      void write.then(done, done);
      tell();
    },
    sending: (): boolean => open.size > 0,
    subscribe: (l: () => void): (() => void) => { listeners.add(l); return () => { listeners.delete(l); }; },
  };
}
export const countsSending = createSendingTracker();
