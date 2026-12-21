// STORY-096 AC4, SR-50 (security review M-86-1): in an Android RELEASE build nothing of an error or a value reaches the device log (logcat, bug reports). Every console method except `info` (the logger's one
// sink) does nothing, so React's own print of a caught render error, with its message and component stack, goes nowhere; and an error that reaches no boundary goes through ErrorUtils, where only its CODE is logged
// and the default handler (which keeps its fatal behaviour) is given a NEW error whose message is that code: no stack, no text of the original. Contract: docs/testing/s5/S5-0b.md, "Release logging on Android".
import { appErrorCode, logRenderFailure } from '@fhr/core';

const SILENCED = ['log', 'warn', 'error', 'debug', 'trace'] as const;
type Method = (typeof SILENCED)[number];

/** Release only: log, warn, error, debug and trace become no-ops; `info` is left exactly as it was. Not release: nothing changes. */
export function silenceConsole(target: Partial<Record<Method | 'info', (...a: unknown[]) => void>>, release: boolean): void {
  if (!release) return;
  for (const m of SILENCED) target[m] = () => {};
}

export interface ErrorUtilsLike {
  getGlobalHandler?: () => ((e: unknown, isFatal?: boolean) => void) | undefined;
  setGlobalHandler?: (h: (e: unknown, isFatal?: boolean) => void) => void;
}

/** One handler: one `render_failed` line with the code of the error (never its text), then the previous handler gets a new Error whose message is that code. A failing log or no previous handler changes nothing. */
export function installGlobalErrorHandler(errorUtils: ErrorUtilsLike | undefined, log?: (event: string, fields?: unknown) => void): void {
  if (!errorUtils?.setGlobalHandler) return;
  const previous = errorUtils.getGlobalHandler?.();
  errorUtils.setGlobalHandler((error, isFatal) => {
    const code = appErrorCode(error);
    try {
      if (log) log('render_failed', { errorCode: code }); else logRenderFailure(error);
    } catch { /* a failing log never changes what happens next */ }
    const clean = new Error(code);
    delete clean.stack;
    try { previous?.(clean, isFatal); } catch { /* the default handler's own failure is not reported either */ }
  });
}

/** Release: both of the above. Development: neither (the red box and the console are the developer's). */
export function installReleaseLogging(o: { console: Parameters<typeof silenceConsole>[0]; errorUtils: ErrorUtilsLike | undefined; release: boolean; log?: (event: string, fields?: unknown) => void }): void {
  silenceConsole(o.console, o.release);
  if (o.release) installGlobalErrorHandler(o.errorUtils, o.log);
}
