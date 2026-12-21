// STORY-096 AC4, M-86-1 (found by the logcat proof): the React Native renderer reports EVERY render error through ReactFiberErrorDialog.showErrorDialog, which hands it to ExceptionsManager and from there to the native
// side, where the message is written to logcat (tag ReactNative). The console patch does not reach that path, so in a release build the dialog is replaced.
import { describe, expect, it, vi } from 'vitest';
import { installReleaseLogging, silenceErrorDialog } from '../src/release-logging.ts';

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
