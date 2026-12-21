// STORY-096 AC4, M-86-1 (found by the logcat proof): the React Native renderer reports EVERY render error through ReactFiberErrorDialog.showErrorDialog, which hands it to ExceptionsManager and from there to the native
// side, where the message is written to logcat (tag ReactNative). The console patch does not reach that path, so in a release build the dialog is replaced.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { installReleaseLogging, silenceErrorDialog, silenceExceptionsManager } from '../src/release-logging.ts';

const SECRET = 'Hemoglobin 13.2 g/dL for Test Patient A';
const dialog = () => { const original = vi.fn((_c?: unknown) => true); return { showErrorDialog: original, original }; };

describe('STORY-096 M-86-1 the renderer\'s error dialog in a release build', () => {
  it('STORY-096 an error a boundary caught is not handed to the native reporter: the dialog answers "handled" and does nothing', () => {
    const d = dialog(); const eu = { reportFatalError: vi.fn() };
    silenceErrorDialog(d as never, eu, true);
    expect(d.showErrorDialog({ errorBoundary: {}, error: new Error(SECRET), componentStack: `at Row (${SECRET})` })).toBe(false);
    expect(d.original).not.toHaveBeenCalled(); expect(eu.reportFatalError).not.toHaveBeenCalled();
  });
  it('STORY-096 an error no boundary caught goes to ErrorUtils (whose handler logs a code and hands on a clean error), once, and the dialog answers "handled"', () => {
    const d = dialog(); const eu = { reportFatalError: vi.fn() }; const err = new Error(SECRET);
    silenceErrorDialog(d as never, eu, true);
    expect(d.showErrorDialog({ errorBoundary: null, error: err })).toBe(false);
    expect(eu.reportFatalError).toHaveBeenCalledTimes(1); expect(eu.reportFatalError).toHaveBeenCalledWith(err);
    expect(d.original).not.toHaveBeenCalled();
  });
  it('STORY-096 a failing ErrorUtils does not break the renderer', () => {
    const d = dialog();
    silenceErrorDialog(d as never, { reportFatalError: () => { throw new Error(SECRET); } }, true);
    expect(() => d.showErrorDialog({ errorBoundary: null, error: new Error(SECRET) })).not.toThrow();
  });
  it('STORY-096 without ErrorUtils.reportFatalError the previous global handler gets the uncaught error as fatal', () => {
    const d = dialog(); const handler = vi.fn(); const err = new Error(SECRET);
    silenceErrorDialog(d as never, { getGlobalHandler: () => handler }, true);
    d.showErrorDialog({ errorBoundary: null, error: err });
    expect(handler).toHaveBeenCalledWith(err, true);
  });
  it('STORY-096 a dialog without showErrorDialog (the seam changed) is skipped, not thrown on: the install never throws at runtime', () => {
    expect(silenceErrorDialog({} as never, {}, true)).toBe(false);
    expect(silenceErrorDialog({ showErrorDialog: 'not a function' } as never, {}, true)).toBe(false);
    expect(silenceErrorDialog(undefined, {}, true)).toBe(false);
    expect(silenceErrorDialog(dialog() as never, {}, true)).toBe(true);
  });
  it('STORY-096 in development the dialog is left as it is (the red box is the developer\'s)', () => {
    const d = dialog(); silenceErrorDialog(d as never, {}, false);
    expect(d.showErrorDialog).toBe(d.original);
  });
  it('STORY-096 installReleaseLogging silences it in release and not in development, and a missing dialog is not an error', () => {
    const rel = dialog(); const dev = dialog(); const c = { log: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn(), trace: vi.fn(), info: vi.fn() };
    installReleaseLogging({ console: c as never, errorUtils: undefined, release: true, errorDialog: rel as never, log: vi.fn() });
    installReleaseLogging({ console: c as never, errorUtils: undefined, release: false, errorDialog: dev as never });
    expect(rel.showErrorDialog({ errorBoundary: {}, error: new Error(SECRET) })).toBe(false);
    expect(dev.showErrorDialog).toBe(dev.original);
    expect(() => installReleaseLogging({ console: c as never, errorUtils: undefined, release: true })).not.toThrow();
  });
});

// The seam is React Native's own code. If a React Native upgrade changes it, this fails here, not on a phone.
describe('STORY-096 M-86-1 the React Native seam is still what the fix relies on', () => {
  const rn = dirname(createRequire(import.meta.url).resolve('react-native/package.json'));
  const read = (f: string) => readFileSync(join(rn, f), 'utf8');
  it('STORY-096 ReactFiberErrorDialog.js exports a default object with showErrorDialog, which hands the error to ExceptionsManager', () => {
    const t = read('Libraries/Core/ReactFiberErrorDialog.js');
    expect(t).toMatch(/const ReactFiberErrorDialog = \{[\s\S]*showErrorDialog\(/);
    expect(t).toMatch(/export default ReactFiberErrorDialog;/);
    expect(t).toContain('ExceptionsManager.handleException(');
  });
  it('STORY-096 the renderer calls it through reactPrivateInterface.ReactFiberErrorDialog.showErrorDialog, for caught and uncaught errors, and treats `false` as handled', () => {
    const dir = join(rn, 'Libraries/Renderer/implementations');
    const prod = readdirSync(dir).filter((f) => /-prod\.js$/.test(f) && !/profiling/.test(f));
    expect(prod.length).toBeGreaterThan(0);
    for (const f of prod) {
      const t = readFileSync(join(dir, f), 'utf8');
      expect(t, f).toMatch(/function nativeOnUncaughtError\([^)]*\)\s*\{\s*!1 !==\s*reactPrivateInterface\.ReactFiberErrorDialog\.showErrorDialog\(/);
      expect(t, f).toMatch(/function nativeOnCaughtError\([^)]*\)\s*\{\s*!1 !==\s*reactPrivateInterface\.ReactFiberErrorDialog\.showErrorDialog\(/);
    }
  });
  it('STORY-096 ExceptionsManager.js: a default-export object with handleException, which tries global.RN$handleException (the C++ handler) before its own JS path', () => {
    const t = read('Libraries/Core/ExceptionsManager.js');
    expect(t).toMatch(/const ExceptionsManager = \{[\s\S]*?\bhandleException,[\s\S]*?\};/);
    expect(t).toMatch(/export default ExceptionsManager;/);
    expect(t).toMatch(/function handleException\(e: unknown, isFatal: boolean\) \{[\s\S]*?!global\.RN\$handleException\s*\|\|\s*!global\.RN\$handleException\(e, isFatal, reportToConsole\)/);
  });
  it('STORY-096 the default global handler reaches it as ExceptionsManager.handleException(e, isFatal) (a property of the object the app wraps)', () => {
    expect(read('Libraries/Core/setUpErrorHandling.js')).toContain('ExceptionsManager.handleException(e, isFatal)');
  });
  it('STORY-096 global.RN$handleException is defined READ-ONLY by the runtime (so it is wrapped one level up, never assigned: assigning to it threw at start in run 50769550545)', () => {
    expect(read('ReactCommon/react/runtime/ReactInstance.cpp')).toMatch(/defineReadOnlyGlobal\(\s*runtime,\s*"RN\$handleException"/);
  });
  it('STORY-096 the private interface hands out the same module the app patches (the getter returns the default export of Libraries/Core/ReactFiberErrorDialog)', () => {
    const t = read('src/react-private-interface.js');
    expect(t).toMatch(/get ReactFiberErrorDialog\(\)[^{]*\{\s*return require\('\.\.\/Libraries\/Core\/ReactFiberErrorDialog'\)\.default;/);
    expect(existsSync(join(rn, 'Libraries/Core/ReactFiberErrorDialog.js'))).toBe(true);
  });
});

describe('STORY-096 M-86-1 ExceptionsManager.handleException, where every JS route reaches the C++ handler', () => {
  it('STORY-096 in release it hands on a new error whose message is the code, with no stack of the original, and the same isFatal', () => {
    const original = vi.fn(); const m = { handleException: original };
    expect(silenceExceptionsManager(m, true)).toBe(true);
    m.handleException(Object.assign(new Error(SECRET), { code: 'sync_failed' }), false);
    const [given, fatal] = original.mock.calls[0] as unknown as [Error, boolean];
    expect(given.message).toBe('sync_failed'); expect(fatal).toBe(false);
    expect(`${given.stack ?? ''}`).not.toMatch(/Hemoglobin|13\.2|Patient/);
    m.handleException(SECRET as never, true);
    expect((original.mock.calls[1] as unknown as [Error])[0].message).toBe('render_error');
  });
  it('STORY-096 in development, or without a handleException, nothing is changed', () => {
    const original = vi.fn(); const m = { handleException: original };
    expect(silenceExceptionsManager(m, false)).toBe(false); expect(m.handleException).toBe(original);
    expect(silenceExceptionsManager({}, true)).toBe(false); expect(silenceExceptionsManager(undefined, true)).toBe(false);
  });
});

describe('STORY-096 M-86-1 the install never throws, whatever React Native or the engine does (a fatal at start in run 50769550545)', () => {
  const c = () => ({ log: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn(), trace: vi.fn(), info: vi.fn() });
  it('STORY-096 React Native defines global.RN$handleException read-only: assigning to it throws, which is what b107031 did at start; the install does not touch it', () => {
    const g: Record<string, unknown> = {}; Object.defineProperty(g, 'RN$handleException', { value: () => true, writable: false, configurable: false });
    expect(() => { 'use strict'; g.RN$handleException = () => false; }).toThrow(TypeError);
    const before = g.RN$handleException;
    expect(() => installReleaseLogging({ console: c() as never, errorUtils: { setGlobalHandler: vi.fn() }, release: true, errorDialog: dialog() as never, exceptionsManager: { handleException: vi.fn() } })).not.toThrow();
    expect(g.RN$handleException).toBe(before);
  });
  it('STORY-096 each seam is on its own: one that throws is skipped and named, the others are still put in, and the count says how many', () => {
    const r = installReleaseLogging({ console: Object.freeze(c()) as never, errorUtils: { setGlobalHandler: () => { throw new Error('x'); } }, release: true, errorDialog: dialog() as never, exceptionsManager: { handleException: vi.fn() } });
    expect([...r.degraded].sort()).toEqual(['console', 'handler']);
    expect(r.installed).toBe(2);
  });
  it('STORY-096 all four in place: installed 4, nothing degraded; in development nothing is installed and nothing is degraded', () => {
    expect(installReleaseLogging({ console: c() as never, errorUtils: { setGlobalHandler: vi.fn() }, release: true, errorDialog: dialog() as never, exceptionsManager: { handleException: vi.fn() } })).toEqual({ installed: 4, degraded: [] });
    expect(installReleaseLogging({ console: c() as never, errorUtils: undefined, release: false })).toEqual({ installed: 0, degraded: [] });
  });
});

describe('STORY-096 M-86-1 the install module itself', () => {
  const t = readFileSync(join(import.meta.dirname, '../src/install-release-logging.ts'), 'utf8');
  it('STORY-096 it does not throw: no throw statement, each React Native module is found inside a try, and a degraded seam is named with a registered code', () => {
    expect(t).not.toMatch(/\bthrow\b/);
    expect(t).toMatch(/function seamModule[\s\S]*try \{[\s\S]*catch/);
    for (const code of ['seam_console', 'seam_handler', 'seam_dialog', 'seam_manager']) expect(t).toContain(`log('release_logging_degraded', { errorCode: '${code}' })`);
    expect(t).toContain("log('release_logging_installed', { count: result.installed })");
  });
});
