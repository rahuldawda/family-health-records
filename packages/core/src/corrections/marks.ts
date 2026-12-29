// STORY-114 AC6: the "Corrected" mark of the values on a screen, and the re-read after a correction. Ids only; nothing is stored or logged.
// A value that was corrected here carries the mark from that save on: the app does not have to be told by a second read, and a read that fails takes no mark away.

/** Pauses before the second and the third try of a read that failed. */
export const REREAD_PAUSES_MS: readonly number[] = [1000, 3000];
export type Wait = (ms: number) => Promise<void>;
const pause: Wait = (ms) => new Promise((done) => { setTimeout(done, ms); });

/** Reads until the answer is good, at most three times. The last answer, good or not; `live` false ends it early. */
export async function readAgain<T>(read: () => Promise<T>, good: (r: T) => boolean, o: { wait?: Wait; live?: () => boolean } = {}): Promise<T> {
  const wait = o.wait ?? pause;
  let r = await read();
  for (const ms of REREAD_PAUSES_MS) {
    if (good(r) || o.live?.() === false) return r;
    await wait(ms);
    if (o.live?.() === false) return r;
    r = await read();
  }
  return r;
}

export interface CorrectedMarksDeps {
  /** The ids of the corrected values; null, or a throw, when they could not be read. */
  read: () => Promise<ReadonlySet<string> | null>;
  wait?: Wait;
}

export function createCorrectedMarks(deps: CorrectedMarksDeps) {
  let ids: ReadonlySet<string> = new Set();
  let ticket = 0;
  const listeners = new Set<() => void>();
  // a correction is never taken back (each one is a new entry in the history), so a mark is only ever added
  const add = (more: Iterable<string>): void => {
    const next = new Set([...ids, ...more]);
    if (next.size === ids.size) return;
    ids = next;
    for (const l of [...listeners]) l();
  };
  return {
    ids: (): ReadonlySet<string> => ids,
    subscribe(l: () => void): () => void { listeners.add(l); return () => { listeners.delete(l); }; },
    async load(): Promise<void> {
      const mine = ++ticket;
      const live = () => mine === ticket;
      const got = await readAgain(() => deps.read().catch(() => null), (r) => r !== null, { live, ...(deps.wait ? { wait: deps.wait } : {}) });
      if (live() && got) add(got);
    },
    /** This value was corrected on this screen, and the server said so. */
    saved(valueId: string): void { add([valueId]); },
    /** The screen is gone: no further try, and a late answer is dropped. */
    stop(): void { ticket++; },
  };
}
export type CorrectedMarks = ReturnType<typeof createCorrectedMarks>;
