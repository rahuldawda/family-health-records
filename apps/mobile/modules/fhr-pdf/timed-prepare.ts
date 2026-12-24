// One timed engine call of the self-test (selftest.ts). The temporary copy of the test file is the test's own setup: it is encoded in slices that yield and the meter starts after it is written, so the longest
// JS-thread block is the engine's. (Encoded in one go inside the metered part, the 4.8 MB of many-objects was the longest block of the whole run.)
import { encodeBase64Async } from './base64.ts';

export interface TempWriter { write(base64: string): Promise<string>; remove(path: string): Promise<void> }

export async function timedPrepare<R>(meter: { lap(): number }, file: TempWriter, bytes: Uint8Array, prepare: (path: string) => Promise<R>): Promise<{ r: R; ms: number; blockMs: number }> {
  const now = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const t0 = now();
  const path = await file.write(await encodeBase64Async(bytes));
  try {
    meter.lap(); // forget what the setup did
    const r = await prepare(path);
    return { r, ms: Math.round(now() - t0), blockMs: meter.lap() };
  } finally { await file.remove(path); }
}
