// STORY-096 AC4, M-86-1 (found by the logcat proof): the React Native renderer reports EVERY render error through ReactFiberErrorDialog.showErrorDialog, which hands it to ExceptionsManager and from there to the native
// side, where the message is written to logcat (tag ReactNative). The console patch does not reach that path, so in a release build the dialog is replaced.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { installReleaseLogging, silenceErrorDialog, silenceNativeExceptionPath } from '../src/release-logging.ts';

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
  it('STORY-096 in a release build a dialog that is handed over without showErrorDialog is an error at install, not a silent return', () => {
    expect(() => silenceErrorDialog({} as never, {}, true)).toThrow('release_logging_seam_missing');
    expect(() => silenceErrorDialog({ showErrorDialog: 'not a function' } as never, {}, true)).toThrow('release_logging_seam_missing');
    expect(() => silenceErrorDialog({} as never, {}, false)).not.toThrow();
    expect(() => silenceErrorDialog(undefined, {}, true)).not.toThrow(); // nothing handed over (a test, a web target)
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
  it('STORY-096 the private interface hands out the same module the app patches (the getter returns the default export of Libraries/Core/ReactFiberErrorDialog)', () => {
    const t = read('src/react-private-interface.js');
    expect(t).toMatch(/get ReactFiberErrorDialog\(\)[^{]*\{\s*return require\('\.\.\/Libraries\/Core\/ReactFiberErrorDialog'\)\.default;/);
    expect(existsSync(join(rn, 'Libraries/Core/ReactFiberErrorDialog.js'))).toBe(true);
  });
});

describe('STORY-096 M-86-1 the install module stops a release build whose seam is gone', () => {
  it('STORY-096 install-release-logging.ts throws when ReactFiberErrorDialog.showErrorDialog is not a function, in a release build only', () => {
    const t = readFileSync(join(import.meta.dirname, '../src/install-release-logging.ts'), 'utf8');
    expect(t).toMatch(/if \(!__DEV__ && typeof errorDialog\?\.showErrorDialog !== 'function'\) throw new Error\('release_logging_seam_missing'\)/);
  });
});

describe('STORY-096 M-86-1 the C++ error handler every JS route ends in (RN$handleException)', () => {
  it('STORY-096 in release it is handed a new error whose message is the code, with no stack, and the other arguments as they were', () => {
    const original = vi.fn(() => true); const g: Record<string, unknown> = { RN$handleException: original };
    expect(silenceNativeExceptionPath(g, true)).toBe(true);
    expect((g.RN$handleException as (...a: unknown[]) => unknown)(Object.assign(new Error(SECRET), { code: 'sync_failed' }), false, true)).toBe(true);
    const [given, fatal, report] = original.mock.calls[0] as unknown as [Error, boolean, boolean];
    expect(given.message).toBe('sync_failed'); expect(given.stack).toBeUndefined(); expect([fatal, report]).toEqual([false, true]);
    (g.RN$handleException as (...a: unknown[]) => unknown)(SECRET, true, true);
    expect((original.mock.calls[1] as unknown as [Error])[0].message).toBe('render_error');
  });
  it('STORY-096 if it is defined later, the one assigned later is wrapped too', () => {
    const g: Record<string, unknown> = {}; expect(silenceNativeExceptionPath(g, true)).toBe(true);
    const later = vi.fn(); g.RN$handleException = later;
    (g.RN$handleException as (...a: unknown[]) => unknown)(new Error(SECRET), false, true);
    expect(JSON.stringify((later.mock.calls[0] as unknown as [Error])[0].message)).not.toMatch(/Hemoglobin/);
  });
  it('STORY-096 in development nothing is changed, and installReleaseLogging says how many seams are in place', () => {
    const original = vi.fn(); const g: Record<string, unknown> = { RN$handleException: original };
    expect(silenceNativeExceptionPath(g, false)).toBe(false); expect(g.RN$handleException).toBe(original);
    const c = { log: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn(), trace: vi.fn(), info: vi.fn() };
    expect(installReleaseLogging({ console: c as never, errorUtils: { setGlobalHandler: vi.fn() }, release: true, errorDialog: dialog() as never, global: { RN$handleException: vi.fn() }, log: vi.fn() })).toBe(4);
    expect(installReleaseLogging({ console: c as never, errorUtils: undefined, release: false })).toBe(0);
  });
});
