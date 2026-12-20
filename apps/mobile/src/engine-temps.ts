// Sign-out sweep of the PDF engines' temporary copies (THREAT_MODEL P-M5: deleted at job end, on sign-out and by a sweep at app start; the module does the start sweep itself).
// The native module is required only here and only when called, so a missing module (tests, web) is a no-op.
export function sweepEngineTemps(): void {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    void (require('../modules/fhr-pdf/native.ts') as typeof import('../modules/fhr-pdf/native.ts')).sweepEngineTemps();
  } catch { /* nothing to sweep */ }
}
