// STORY-096 AC4 and security M-86-1 (mobile, S5-0b): in an Android RELEASE build nothing of an error or a value reaches the device log (logcat, bug reports) through console.* or through an uncaught error.
// Seams (docs/testing/s5/S5-0b.md "Release logging"):
//   apps/mobile/src/release-logging.ts exports
//     silenceConsole(target: { log, warn, error, debug, trace, info }, release: boolean): void     release: log, warn, error, debug and trace become no-ops; info is left exactly as it was (the logger's one sink). Not release: nothing changes.
//     installGlobalErrorHandler(errorUtils: { getGlobalHandler(), setGlobalHandler(h) }, log?: (event: string, fields?: unknown) => void): void
//        sets ONE handler (error, isFatal): logs ONE line log('render_failed', { errorCode }) with the code of packages/core/src/error-code.ts and nothing else, then hands the previous handler (the default one, which keeps its
//        fatal behaviour) a NEW Error whose message is that code, with no stack and no code of the original, and the same isFatal; never the original error. A failing log or a missing previous handler changes nothing.
//     installReleaseLogging({ console, errorUtils, release, log? }): void     release: both of the above; not release: neither (the development error screen and console stay)
//   apps/mobile/src/install-release-logging.ts: a module whose only effect is installReleaseLogging({ console, errorUtils: globalThis.ErrorUtils, release: !__DEV__ }).
//   apps/mobile/index.ts: the entry (package.json "main"); its FIRST import is './src/install-release-logging.ts' and its second 'expo-router/entry', so the console is quiet before the first render.
// Why the console, not React's callbacks: Expo Router owns the root, so React Native's own print of a caught render error (console.error with the message and the component stack) cannot be switched off with onCaughtError.
// Synthetic text only.
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { installGlobalErrorHandler, installReleaseLogging, silenceConsole } from '../src/release-logging.ts';

const SECRET = 'Hemoglobin 13.2 g/dL for Test Patient A';
const METHODS = ['log', 'warn', 'error', 'debug', 'trace'] as const;
const sink = () => { const s = { log: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn(), trace: vi.fn(), info: vi.fn() }; return { ...s, originals: s }; };
const consoleLike = () => { const o = sink(); return { c: { log: o.log, warn: o.warn, error: o.error, debug: o.debug, trace: o.trace, info: o.info } as Record<string, (...a: unknown[]) => void>, o }; };
const secretError = () => Object.assign(new Error(SECRET), { stack: `Error: ${SECRET}\n    at Row (${SECRET}.js:1:1)`, name: `Name ${SECRET}` });

describe('STORY-096 M-86-1 in a release build console.log, warn, error, debug and trace do nothing; info works', () => {
  it.each(METHODS)('STORY-096 release: console.%s reaches nothing, whatever it is given', (m) => {
    const { c, o } = consoleLike(); silenceConsole(c as never, true);
    expect(() => c[m]!(SECRET, secretError(), { a: SECRET })).not.toThrow();
    expect(o[m]).not.toHaveBeenCalled();
  });
  it('STORY-096 release: console.info is the logger\'s sink and still works, untouched (the same function)', () => {
    const { c, o } = consoleLike(); silenceConsole(c as never, true);
    expect(c.info).toBe(o.info); c.info!('{"event":"render_failed","errorCode":"render_error"}');
    expect(o.info).toHaveBeenCalledWith('{"event":"render_failed","errorCode":"render_error"}');
  });
  it('STORY-096 release: React\'s own print of a caught render error (console.error with the message and a component stack) reaches nothing', () => {
    const { c, o } = consoleLike(); silenceConsole(c as never, true);
    c.error!(`The above error occurred in the <Row> component:\n    at Row\n    at Screen\n\n${SECRET}`);
    c.error!(secretError());
    for (const m of METHODS) expect(o[m]).not.toHaveBeenCalled();
  });
  it('STORY-096 release: asking twice changes nothing more (info is still the original)', () => {
    const { c, o } = consoleLike(); silenceConsole(c as never, true); silenceConsole(c as never, true);
    expect(c.info).toBe(o.info); c.error!(SECRET); expect(o.error).not.toHaveBeenCalled();
  });
  it('STORY-096 not release: development keeps every method (the red box and the console are the developer\'s)', () => {
    const { c, o } = consoleLike(); silenceConsole(c as never, false);
    for (const m of [...METHODS, 'info'] as const) { expect(c[m], m).toBe((o as Record<string, unknown>)[m]); c[m]!('x'); expect((o as unknown as Record<string, ReturnType<typeof vi.fn>>)[m]).toHaveBeenCalledWith('x'); }
  });
  it('STORY-096 silencing prints nothing itself', () => {
    const spies = (['log', 'warn', 'error', 'debug', 'info'] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
    const { c } = consoleLike(); silenceConsole(c as never, true);
    for (const s of spies) { expect(s).not.toHaveBeenCalled(); s.mockRestore(); }
  });
});

describe('STORY-096 M-86-1 the global error handler logs a code only and hands on a clean error', () => {
  const setup = (prev: unknown = vi.fn()) => { let handler: ((e: unknown, fatal?: boolean) => void) | undefined; const eu = { getGlobalHandler: vi.fn(() => prev), setGlobalHandler: vi.fn((h: typeof handler) => { handler = h; }) }; return { eu, run: (e: unknown, fatal?: boolean) => handler!(e, fatal), get set() { return handler !== undefined; } }; };
  it('STORY-096 one handler is set, nothing is called yet', () => {
    const log = vi.fn(); const s = setup(); installGlobalErrorHandler(s.eu as never, log);
    expect(s.eu.setGlobalHandler).toHaveBeenCalledTimes(1); expect(log).not.toHaveBeenCalled();
  });
  it('STORY-096 an error whose message, name and stack hold health-like text logs exactly one line with the code render_error, and none of the text reaches the log', () => {
    const log = vi.fn(); const s = setup(); installGlobalErrorHandler(s.eu as never, log); s.run(secretError(), true);
    expect(log).toHaveBeenCalledTimes(1); expect(log).toHaveBeenCalledWith('render_failed', { errorCode: 'render_error' });
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/Hemoglobin|13\.2|Patient/);
  });
  it('STORY-096 a code-shaped own code is logged as it is; a code of any other shape, a getter and a thrown string are render_error', () => {
    const cases: [unknown, string][] = [[Object.assign(new Error(SECRET), { code: 'sync_failed' }), 'sync_failed'], [Object.assign(new Error('x'), { code: SECRET }), 'render_error'], [SECRET, 'render_error'], [{ get code() { throw new Error(SECRET); } }, 'render_error'], [null, 'render_error'], [undefined, 'render_error']];
    for (const [e, code] of cases) { const log = vi.fn(); const s = setup(); installGlobalErrorHandler(s.eu as never, log); expect(() => s.run(e, false)).not.toThrow(); expect(log).toHaveBeenCalledWith('render_failed', { errorCode: code }); expect(log).toHaveBeenCalledTimes(1); }
  });
  it('STORY-096 the previous (default) handler is still called once, with the same isFatal, and with a new Error that holds the code and none of the original text, stack or code', () => {
    for (const fatal of [true, false]) {
      const prev = vi.fn(); const s = setup(prev); installGlobalErrorHandler(s.eu as never, vi.fn()); const original = Object.assign(secretError(), { code: 'sync_failed' }); s.run(original, fatal);
      expect(prev).toHaveBeenCalledTimes(1); const [given, f] = prev.mock.calls[0] as [Error, boolean];
      expect(f).toBe(fatal); expect(given).not.toBe(original); expect(given).toBeInstanceOf(Error);
      expect(given.message).toBe('sync_failed'); expect(`${given.name} ${given.message} ${given.stack ?? ''}`).not.toMatch(/Hemoglobin|13\.2|Patient|Row/);
    }
  });
  it('STORY-096 a thrown string or object is not handed on either', () => {
    const prev = vi.fn(); const s = setup(prev); installGlobalErrorHandler(s.eu as never, vi.fn()); s.run(SECRET, true); s.run({ message: SECRET }, false);
    for (const [given] of prev.mock.calls as [unknown][]) { expect(given).toBeInstanceOf(Error); expect(JSON.stringify(given) + String((given as Error).message) + String((given as Error).stack)).not.toMatch(/Hemoglobin/); }
  });
  it('STORY-096 a log that throws changes nothing: the previous handler is still called, and nothing is thrown', () => {
    const prev = vi.fn(); const s = setup(prev); installGlobalErrorHandler(s.eu as never, () => { throw new Error(SECRET); });
    expect(() => s.run(secretError(), true)).not.toThrow(); expect(prev).toHaveBeenCalledTimes(1);
  });
  it('STORY-096 no previous handler: nothing is thrown', () => {
    const s = setup(undefined); installGlobalErrorHandler(s.eu as never, vi.fn()); expect(() => s.run(secretError(), true)).not.toThrow();
  });
  it('STORY-096 the handler prints nothing itself (no console call at all, whatever happens)', () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
    const s = setup(); installGlobalErrorHandler(s.eu as never, vi.fn()); s.run(secretError(), true);
    for (const sp of spies) { expect(sp).not.toHaveBeenCalled(); sp.mockRestore(); }
  });
});

describe('STORY-096 M-86-1 installReleaseLogging: release does both, development neither', () => {
  it('STORY-096 release: the console is silenced and the handler is set', () => {
    const { c, o } = consoleLike(); const eu = { getGlobalHandler: vi.fn(), setGlobalHandler: vi.fn() };
    installReleaseLogging({ console: c as never, errorUtils: eu as never, release: true, log: vi.fn() });
    c.error!(SECRET); expect(o.error).not.toHaveBeenCalled(); expect(eu.setGlobalHandler).toHaveBeenCalledTimes(1);
  });
  it('STORY-096 development: neither (the red box and the console stay)', () => {
    const { c, o } = consoleLike(); const eu = { getGlobalHandler: vi.fn(), setGlobalHandler: vi.fn() };
    installReleaseLogging({ console: c as never, errorUtils: eu as never, release: false, log: vi.fn() });
    c.error!('x'); expect(o.error).toHaveBeenCalledWith('x'); expect(eu.setGlobalHandler).not.toHaveBeenCalled();
  });
  it('STORY-096 release without ErrorUtils (a test or a web target): the console is still silenced and nothing is thrown', () => {
    const { c, o } = consoleLike();
    expect(() => installReleaseLogging({ console: c as never, errorUtils: undefined, release: true, log: vi.fn() })).not.toThrow();
    c.warn!(SECRET); expect(o.warn).not.toHaveBeenCalled();
  });
});

describe('STORY-096 M-86-1 the entry installs it before anything renders', () => {
  const root = resolve(import.meta.dirname, '..');
  const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8')) as { main: string };
  const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  it('STORY-096 package.json main is a file of this app (not expo-router/entry itself) whose first import is the install module and the second is expo-router/entry', () => {
    expect(pkg.main).not.toBe('expo-router/entry'); const file = resolve(root, pkg.main); expect(existsSync(file)).toBe(true);
    const imports = [...strip(readFileSync(file, 'utf8')).matchAll(/(?:import\s+(?:[^'";]*?from\s+)?|require\()\s*['"]([^'"]+)['"]/g)].map((m) => m[1]);
    expect(imports.slice(0, 2)).toEqual(['./src/install-release-logging.ts', 'expo-router/entry']);
  });
  it('STORY-096 the install module calls installReleaseLogging with the release flag from __DEV__ and the real console and ErrorUtils, and nothing else', () => {
    const src = strip(readFileSync(resolve(root, 'src/install-release-logging.ts'), 'utf8'));
    expect(src).toMatch(/installReleaseLogging\(\s*\{[\s\S]*release\s*:\s*!__DEV__/); expect(src).toMatch(/console/); expect(src).toMatch(/ErrorUtils/);
    expect(src).not.toMatch(/console\.(log|warn|error|debug|info)\(/);
  });
});
