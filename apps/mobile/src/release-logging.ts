// STORY-096 AC4, SR-50 (security review M-86-1): in an Android RELEASE build nothing of an error or a value reaches the device log (logcat, bug reports). Every console method except `info` (the logger's one
// sink) does nothing, so React's own print of a caught render error, with its message and component stack, goes nowhere; and an error that reaches no boundary goes through ErrorUtils, where only its CODE is logged
// and the default handler (which keeps its fatal behaviour) is given a NEW error whose message is that code: no stack, no text of the original. Contract: docs/testing/s5/S5-0b.md, "Release logging on Android".
import { appErrorCode, logRenderFailure } from '@fhr/core';

/** A new error whose message is the code and that has no stack. `delete` may throw on an engine's own property, so it is tried, never trusted. */
function cleanError(code: string): Error {
  const clean = new Error(code);
  try { delete clean.stack; } catch { /* the stack stays, but it is the stack of THIS new error, not of the original */ }
  return clean;
}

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
export function silenceErrorDialog(dialog: ErrorDialogLike | undefined, errorUtils: ErrorUtilsLike | undefined, release: boolean): boolean {
  if (!release || !dialog) return false;
  // If React Native changes this seam the replacement is skipped (the caller says so with a code): the loud failure is the CI test that reads React Native's own files, never a crash at start.
  if (typeof dialog.showErrorDialog !== 'function') return false;
  dialog.showErrorDialog = ({ errorBoundary, error }) => {
    if (!errorBoundary) {
      try {
        if (typeof errorUtils?.reportFatalError === 'function') errorUtils.reportFatalError(error);
        else errorUtils?.getGlobalHandler?.()?.(error, true); // no reportFatalError: the global handler gets it as a fatal error, as ErrorUtils would
      } catch { /* nothing of the error is shown or kept */ }
    }
    return false;
  };
  return true;
}

export function installGlobalErrorHandler(errorUtils: ErrorUtilsLike | undefined, log?: (event: string, fields?: unknown) => void): void {
  if (!errorUtils?.setGlobalHandler) return;
  const previous = errorUtils.getGlobalHandler?.();
  errorUtils.setGlobalHandler((error, isFatal) => {
    const code = appErrorCode(error);
    try {
      if (log) log('render_failed', { errorCode: code }); else logRenderFailure(error);
    } catch { /* a failing log never changes what happens next */ }
    const clean = cleanError(code);
    try { previous?.(clean, isFatal); } catch { /* the default handler's own failure is not reported either */ }
  });
}

/** React Native's ExceptionsManager (Libraries/Core/ExceptionsManager, default export). `handleException` is where every JS route (the renderer's error dialog, the default global handler, console.error) hands an error to the
 *  C++ handler, whose glog line (tag unknown:ReactNative) carries the message. `global.RN$handleException` itself cannot be replaced: React Native defines it read-only, and assigning to it threw at start. */
export interface ExceptionsManagerLike { handleException?: (e: unknown, isFatal: boolean) => void }

/** Release only: `handleException` is wrapped so the C++ handler only ever gets a new error whose message is the code, with no stack. Returns true when it is in place. */
export function silenceExceptionsManager(manager: ExceptionsManagerLike | undefined, release: boolean): boolean {
  if (!release || !manager || typeof manager.handleException !== 'function') return false;
  const original = manager.handleException.bind(manager);
  manager.handleException = (e, isFatal) => { original(cleanError(appErrorCode(e)), isFatal); };
  return true;
}

export type Seam = 'console' | 'dialog' | 'handler' | 'manager';

/** Release: the four seams, each on its own: one that cannot be put in is skipped and named in `degraded` (a fixed word), and nothing here ever throws. Development: none (the red box and the console are the developer's). */
export function installReleaseLogging(o: {
  console: Parameters<typeof silenceConsole>[0]; errorUtils: ErrorUtilsLike | undefined; release: boolean; log?: (event: string, fields?: unknown) => void;
  errorDialog?: ErrorDialogLike; exceptionsManager?: ExceptionsManagerLike;
}): { installed: number; degraded: Seam[] } {
  const degraded: Seam[] = [];
  if (!o.release) return { installed: 0, degraded };
  const seam = (name: Seam, put: () => boolean | void): void => { try { if (put() === false) degraded.push(name); } catch { degraded.push(name); } };
  seam('console', () => { silenceConsole(o.console, true); });
  seam('handler', () => { if (!o.errorUtils?.setGlobalHandler) return false; installGlobalErrorHandler(o.errorUtils, o.log); });
  seam('dialog', () => silenceErrorDialog(o.errorDialog, o.errorUtils, true));
  seam('manager', () => silenceExceptionsManager(o.exceptionsManager, true));
  return { installed: 4 - degraded.length, degraded };
}
