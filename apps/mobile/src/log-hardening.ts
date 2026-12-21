// STORY-096 AC4, SR-50 (security review M-86-1): nothing but one JSON code line may reach the Android system log (logcat, readable over adb and in bug reports).
// In a release build every console method except `info` (the logger's one sink) does nothing, so React's own print of a caught render error, with its message, goes nowhere; and an error
// that reaches no boundary goes through ErrorUtils, where only its CODE is logged and the default handler is given an error with no message and no stack.
import { appErrorCode, logUncaught } from '@fhr/core';

type Method = 'log' | 'warn' | 'error' | 'debug' | 'trace';
const SILENCED: readonly Method[] = ['log', 'warn', 'error', 'debug', 'trace'];

/** Release builds only (`isDev` false): the five console methods become no-ops. `console.info` stays. */
export function silenceConsole(target: Partial<Record<Method, (...a: unknown[]) => void>>, isDev: boolean): void {
  if (isDev) return;
  for (const m of SILENCED) target[m] = () => {};
}

export interface ErrorUtilsLike {
  getGlobalHandler?: () => ((e: unknown, isFatal?: boolean) => void) | undefined;
  setGlobalHandler?: (h: (e: unknown, isFatal?: boolean) => void) => void;
}

/** Logs the code of an uncaught error and hands the default handler (which keeps the fatal behaviour) an error that carries the code and nothing else. */
export function installUncaughtHandler(eu: ErrorUtilsLike | undefined): void {
  if (!eu?.setGlobalHandler) return;
  const previous = eu.getGlobalHandler?.();
  eu.setGlobalHandler((e, isFatal) => {
    try { logUncaught(e); } catch { /* a failing logger never changes what happens next */ }
    const clean = Object.assign(new Error('uncaught'), { code: appErrorCode(e) });
    try { previous?.(clean, isFatal); } catch { /* the default handler's own failure is not reported either */ }
  });
}

/** Called once, before the first render. */
export function hardenLogging(isDev: boolean): void {
  silenceConsole((globalThis as { console: Record<string, unknown> }).console as never, isDev);
  installUncaughtHandler((globalThis as { ErrorUtils?: ErrorUtilsLike }).ErrorUtils);
}
