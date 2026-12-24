// One timed engine call of the self-test (selftest.ts). The meter covers writing the temporary copy and the engine call: the product's `writeTemp` does the same, and hands the whole base64 string to
// `createTemp` on the JS thread. The copy is encoded in slices that yield, as the product's is. (Encoded in one go, the 4.8 MB of many-objects was a block the product does not have.)
import { encodeBase64Async } from './base64.ts';

export interface TempWriter { write(base64: string): Promise<string>; remove(path: string): Promise<void> }

export async function timedPrepare<R>(meter: { lap(): number }, file: TempWriter, bytes: Uint8Array, prepare: (path: string) => Promise<R>): Promise<{ r: R; ms: number; blockMs: number }> {
  const now = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  meter.lap(); // forget what came before
  const t0 = now();
  const path = await file.write(await encodeBase64Async(bytes));
  try {
    const r = await prepare(path);
    return { r, ms: Math.round(now() - t0), blockMs: meter.lap() };
  } finally { await file.remove(path); }
}
