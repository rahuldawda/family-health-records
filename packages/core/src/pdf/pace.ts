// S5-A5/S5-A7: cooperative scheduling shared by the strip and the drawn-area measurement, in a file of their own so neither loads the other.
/** Cooperative scheduling: every step that works over the whole input hands control back to the event loop after `sliceMs` of work (default 25), by `yieldNow` (default: a zero-delay timer), so a phone's JS thread
 * never blocks for seconds on a large file. Nothing about the result depends on it: `sliceMs: Infinity` never yields and gives the same bytes. */
export interface StripPace { sliceMs?: number; yieldNow?: () => Promise<void> }
const SLICE_MS = 25; // work between two hand-backs
export type Pace = () => Promise<void>;
export function makePace(p: StripPace | undefined, tick: () => void): Pace {
  const slice = p?.sliceMs ?? SLICE_MS; const yieldNow = p?.yieldNow ?? (() => new Promise<void>((r) => setTimeout(r, 0)));
  let last = Date.now();
  // every call checks the deadline and the abort signal, and so does every hand-back: on a phone this is the only limit on how long the strip may run
  return async () => { tick(); if (Date.now() - last >= slice) { await yieldNow(); last = Date.now(); tick(); } };
}

export const BYTES_PER_STEP = 16384; // bytes turned into text per call
/** Bytes as one character each. `apply` is several times faster than spreading the bytes, and the text is built a slice at a time with a hand-back between slices. */
export const latin1Sync = (b: Uint8Array): string => String.fromCharCode.apply(null, b as unknown as number[]);
export async function latin1(b: Uint8Array, pace: Pace): Promise<string> {
  const parts: string[] = [];
  for (let i = 0; i < b.length; i += BYTES_PER_STEP) { parts.push(latin1Sync(b.subarray(i, Math.min(b.length, i + BYTES_PER_STEP)))); await pace(); }
  return parts.join('');
}
