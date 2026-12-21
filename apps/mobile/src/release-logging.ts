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
  reportFatalError?: (e: unknown) => void;
}

/** React Native's ReactFiberErrorDialog (the object the React renderer calls for EVERY render error, caught or not). Its default hands the error to ExceptionsManager, which reports it to the native side. */
export interface ErrorDialogLike { showErrorDialog?: (captured: { errorBoundary?: unknown; error?: unknown; componentStack?: unknown }) => boolean }

/** Release only. The renderer's own path for a render error is `ReactFiberErrorDialog.showErrorDialog` -> `ExceptionsManager.handleException` -> the native ExceptionsManager, which writes "Error: <message>" to logcat
 *  (tag ReactNative) below the console and below ErrorUtils: the console patch does not reach it (found by the logcat proof of the Maestro flow, M-86-1). So the dialog is replaced: an error a boundary catches is the
 *  boundary's to report (it logs the CODE), and an error no boundary catches goes to ErrorUtils, whose handler logs the code and hands on a clean error. Returning false tells the renderer it is handled. */
export function silenceErrorDialog(dialog: ErrorDialogLike | undefined, errorUtils: ErrorUtilsLike | undefined, release: boolean): void {
  if (!release || !dialog) return;
  // Fail loudly: if React Native changes this seam, the build must not quietly go back to writing messages to logcat.
  if (typeof dialog.showErrorDialog !== 'function') throw new Error('release_logging_seam_missing');
  dialog.showErrorDialog = ({ errorBoundary, error }) => {
    if (!errorBoundary) {
      try {
        if (typeof errorUtils?.reportFatalError === 'function') errorUtils.reportFatalError(error);
        else errorUtils?.getGlobalHandler?.()?.(error, true); // no reportFatalError: the global handler gets it as a fatal error, as ErrorUtils would
      } catch { /* nothing of the error is shown or kept */ }
    }
    return false;
  };
}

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

/** The path below ErrorUtils and the console: React Native's ExceptionsManager.handleException first tries the C++ error handler, `global.RN$handleException(error, isFatal, reportToConsole)`, which writes
 *  "Error: <message>" to logcat (a glog line, tag unknown:ReactNative) whatever the JS side does. Every JS route to it (the renderer's error dialog, console.error, the default global handler) goes through that one function,
 *  so in release it is wrapped: it is handed a new error whose message is the CODE, with no stack. If it is not defined yet, the wrapper is put in when it is. Returns true when it is in place. */
export function silenceNativeExceptionPath(target: Record<string, unknown>, release: boolean): boolean {
  if (!release) return false;
  const wrap = (original: unknown): unknown => (typeof original !== 'function' ? original : (e: unknown, isFatal?: boolean, reportToConsole?: boolean) => {
    const clean = new Error(appErrorCode(e));
    delete clean.stack;
    return (original as (...a: unknown[]) => unknown)(clean, isFatal, reportToConsole);
  });
  const KEY = 'RN$handleException';
  if (typeof target[KEY] === 'function') { target[KEY] = wrap(target[KEY]); return true; }
  // not assigned yet: whoever assigns it gets the wrapped one
  let value: unknown = target[KEY];
  try {
    Object.defineProperty(target, KEY, { configurable: true, enumerable: true, get: () => value, set: (v: unknown) => { value = wrap(v); } });
  } catch { return false; }
  return true;
}

/** Release: all of the above. Development: neither (the red box and the console are the developer's). */
export function installReleaseLogging(o: { console: Parameters<typeof silenceConsole>[0]; errorUtils: ErrorUtilsLike | undefined; release: boolean; log?: (event: string, fields?: unknown) => void; errorDialog?: ErrorDialogLike; global?: Record<string, unknown> }): number {
  silenceConsole(o.console, o.release);
  silenceErrorDialog(o.errorDialog, o.errorUtils, o.release);
  if (o.release) installGlobalErrorHandler(o.errorUtils, o.log);
  // how many of the four seams are in place (the startup line says so, so a logcat shows whether the install ran)
  return o.release ? 2 + (o.errorDialog ? 1 : 0) + (o.global && silenceNativeExceptionPath(o.global, true) ? 1 : 0) : 0;
}
