// The first module of the app (apps/mobile/index.ts imports it before expo-router/entry): its only job is to quiet the device log in a release build, before the first render. See release-logging.ts.
// It never throws: each seam is put in on its own, one that cannot be is skipped and named by a code-only line, and a one-line count says how many are in place. The loud failure is in CI, not on a phone.
import { log } from '@fhr/core';
import { installReleaseLogging } from './release-logging.ts';

// React Native's own modules, found by name: a missing one only means that seam is skipped.
function seamModule(load: () => unknown): never | undefined {
  try { return (load() as { default?: never } | undefined)?.default; } catch { return undefined; }
}
/* eslint-disable @typescript-eslint/no-require-imports */
const errorDialog = seamModule(() => require('react-native/Libraries/Core/ReactFiberErrorDialog'));
const exceptionsManager = seamModule(() => require('react-native/Libraries/Core/ExceptionsManager'));
/* eslint-enable @typescript-eslint/no-require-imports */

// The console is read as a value by name, never called here: the logger stays the only code that prints.
const result = installReleaseLogging({
  console: Reflect.get(globalThis, 'console') as never, errorUtils: Reflect.get(globalThis, 'ErrorUtils') as never, release: !__DEV__, errorDialog, exceptionsManager,
});

if (!__DEV__) {
  try {
    for (const seam of result.degraded) {
      if (seam === 'console') log('release_logging_degraded', { errorCode: 'seam_console' });
      else if (seam === 'handler') log('release_logging_degraded', { errorCode: 'seam_handler' });
      else if (seam === 'dialog') log('release_logging_degraded', { errorCode: 'seam_dialog' });
      else log('release_logging_degraded', { errorCode: 'seam_manager' });
    }
    // One code-only line at start (no data): a release logcat that lacks it means this module did not run; the count is how many of the four seams are in place.
    log('release_logging_installed', { count: result.installed });
  } catch { /* a failing log never stops the app */ }
}
