// STORY-096 AC4, SR-50 (security review M-86-1): in a release build only one JSON code line reaches the system log, and an uncaught error is logged as a code.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { installUncaughtHandler, silenceConsole, type ErrorUtilsLike } from '../src/log-hardening.ts';

const SECRET = 'Hemoglobin 13.2 g/dL for Test Patient A';
afterEach(() => vi.restoreAllMocks());

describe('STORY-096 AC4 the console in a release build', () => {
  it('STORY-096 AC4 log, warn, error, debug and trace do nothing, info is left as it is', () => {
    const info = vi.fn(); const spies = { log: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn(), trace: vi.fn() };
    const target = { ...spies, info };
    silenceConsole(target as never, false);
    for (const m of ['log', 'warn', 'error', 'debug', 'trace'] as const) target[m](SECRET);
    for (const s of Object.values(spies)) expect(s).not.toHaveBeenCalled();
    expect(target.info).toBe(info);
  });
  it('STORY-096 AC4 in development nothing is changed', () => {
    const log = vi.fn(); const target = { log };
    silenceConsole(target as never, true);
    expect(target.log).toBe(log);
  });
});

describe('STORY-096 AC4 an error that reaches no boundary', () => {
  function eu(previous = vi.fn()) {
    let handler: ((e: unknown, f?: boolean) => void) | undefined;
    const utils: ErrorUtilsLike = { getGlobalHandler: () => previous, setGlobalHandler: (h) => { handler = h; } };
    installUncaughtHandler(utils);
    return { fire: (e: unknown, fatal?: boolean) => handler!(e, fatal), previous };
  }
  it('STORY-096 AC4 one line with the event "uncaught" and a code, and the default handler gets an error with no message and no stack of the original', () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => {});
    const { fire, previous } = eu();
    fire(Object.assign(new Error(SECRET), { code: 'sync_failed' }), true);
    expect(info.mock.calls.map((c) => JSON.parse(String(c[0])))).toEqual([{ event: 'uncaught', errorCode: 'sync_failed' }]);
    const [passed, fatal] = previous.mock.calls[0] as [Error & { code: string }, boolean];
    expect(fatal).toBe(true);
    expect(passed.code).toBe('sync_failed');
    expect(`${passed.message}${passed.stack ?? ''}`).not.toMatch(/Hemoglobin|Patient|13\.2/);
  });
  it('STORY-096 AC4 an error with data in its text and a code of the wrong shape is logged as render_error', () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => {});
    eu().fire(Object.assign(new Error(SECRET), { code: SECRET }));
    expect(JSON.parse(String(info.mock.calls[0]![0]))).toEqual({ event: 'uncaught', errorCode: 'render_error' });
  });
  it('STORY-096 AC4 no ErrorUtils (a test environment) is not an error', () => {
    expect(() => installUncaughtHandler(undefined)).not.toThrow();
  });
});
