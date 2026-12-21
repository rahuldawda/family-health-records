// STORY-096 AC1, AC2: the Edge Function copy of packages/core/src/logger.ts (Deno cannot import from packages/). Same contract, same rules: an event code plus
// a closed set of non-health fields, values checked, nothing thrown, nothing printed except one JSON line. Keep the two files in step.

/** The closed list of field names, in the order they are written. Adding one needs the qa-lead, the security-engineer and the team lead. */
export const ALLOWED_LOG_FIELDS = ['appVersion', 'count', 'durationMs', 'errorCode'] as const;

const EVENT_CODE = /^[a-z][a-z0-9_.]{0,63}$/;
const ERROR_CODE = /^[a-z0-9_]{1,64}$/;
const APP_VERSION = /^\d{1,9}\.\d{1,9}\.\d{1,9}(?:[-+][0-9A-Za-z.-]{1,32})?$/;

const SAFE: Record<(typeof ALLOWED_LOG_FIELDS)[number], (v: unknown) => boolean> = {
  appVersion: (v) => typeof v === 'string' && APP_VERSION.test(v),
  count: (v) => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0,
  durationMs: (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0,
  errorCode: (v) => typeof v === 'string' && ERROR_CODE.test(v),
};

/** One line of JSON: `event` first, then the kept fields in the order of ALLOWED_LOG_FIELDS. Never throws. */
export function formatLogLine(event: string, fields?: unknown): string {
  if (typeof event !== 'string' || !EVENT_CODE.test(event)) return JSON.stringify({ event: 'invalid_event_code' });
  const out: Record<string, unknown> = { event };
  if (typeof fields === 'object' && fields !== null && !Array.isArray(fields)) {
    for (const name of ALLOWED_LOG_FIELDS) {
      try {
        // own properties only, read once; a throwing getter or Proxy costs this field only
        if (!Object.prototype.hasOwnProperty.call(fields, name)) continue;
        const value: unknown = (fields as Record<string, unknown>)[name];
        if (SAFE[name](value)) out[name] = value;
      } catch { /* dropped on purpose: the error may carry the value */ }
    }
  }
  return JSON.stringify(out);
}

/** A logger that hands `write` exactly one filtered line per call. A sink that throws never breaks the caller. */
export function createLogger(write: (line: string) => void): { log(event: string, fields?: unknown): void } {
  return {
    log(event, fields) {
      try { write(formatLogLine(event, fields)); } catch { /* a failing sink is not worth failing the app */ }
    },
  };
}

/** The default logger: the only code in the product that touches `console` (one call, one string). */
export const { log } = createLogger((line) => { console.info(line); });

/** The boundary's default log call (STORY-096 AC4): one `handler_failed` line with the code of the answer. Lives here because it passes the code on as a value. */
export function logHandlerFailure(errorCode: string): void {
  log('handler_failed', { errorCode });
}
