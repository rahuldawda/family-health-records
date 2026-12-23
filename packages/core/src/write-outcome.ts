// STORY-051: a write that gets no answer may have been saved, so "it did not work" may be false. The state is read again and what is there is shown.
export type WriteOutcome =
  /** The change is there. */
  | 'done'
  /** It is not: the screen's failure sentence is true. */
  | 'failed'
  /** It could not be read: say nothing about the change. */
  | 'unread';

/** `answer` null: nothing was sent (no session). `isDone` null: what was read cannot tell. */
export async function writeOutcome<S>(answer: { ok: boolean; code?: string } | null, read: () => Promise<S | null>, isDone: (now: S) => boolean | null): Promise<WriteOutcome> {
  if (!answer) return 'failed';
  if (answer.ok) return 'done';
  if (answer.code !== 'offline') return 'failed';
  const now = await read().catch(() => null);
  const there = now === null ? null : isDone(now);
  return there === null ? 'unread' : there ? 'done' : 'failed';
}
