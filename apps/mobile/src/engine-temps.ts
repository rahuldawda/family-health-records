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
