import { log } from '@fhr/core';
// Sign-out sweep of the PDF engines' temporary copies (THREAT_MODEL P-M5: deleted at job end, on sign-out and by a sweep at app start; the module does the start sweep itself).
// The native module is required only here and only when called (typed locally: a type import of native.ts would pull the Expo global types into the Node-side typecheck), so a missing module (tests, web) is a no-op.
type Sweeper = { sweepEngineTemps(): Promise<void> };
// eslint-disable-next-line @typescript-eslint/no-require-imports
const loadNative = (): Sweeper => require('../modules/fhr-pdf/native.ts') as Sweeper;

let last: Promise<void> = Promise.resolve();
export function sweepEngineTemps(load: () => Sweeper = loadNative): void {
  last = (async () => { try { await load().sweepEngineTemps(); } catch { /* nothing to sweep */ } })();
}
/** Settles when the last sweep has finished (never rejects): sign-out waits for it before the sign-in screen draws (security L-A7-1). */
export const sweepSettled = (): Promise<void> => last;

/** Sign-out waits for the sweep, but not for ever: after `ms` (5 s) it goes on to the sign-in screen and logs one registered code; the sweep at the next app start still cleans up. Never rejects. */
export async function sweepSettledWithin(ms = 5000): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<'timeout'>((r) => { timer = setTimeout(() => r('timeout'), ms); });
  const r = await Promise.race([last.then(() => 'done' as const), timeout]);
  clearTimeout(timer);
  if (r === 'timeout') log('upload_failed', { errorCode: 'upload_sweep_timeout' });
}
