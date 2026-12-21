// The first module of the app (apps/mobile/index.ts imports it before expo-router/entry): its only effect is to quiet the device log in a release build, before the first render. See release-logging.ts.
import { log } from '@fhr/core';
import { installReleaseLogging } from './release-logging.ts';

// The console is read as a value by name, never called here: the logger stays the only code that prints.
// The renderer reports every render error through React Native's ReactFiberErrorDialog: that module is handed over so a release build can silence it (see silenceErrorDialog).
// eslint-disable-next-line @typescript-eslint/no-require-imports
const errorDialog = (require('react-native/Libraries/Core/ReactFiberErrorDialog') as { default?: { showErrorDialog?: unknown } }).default;
// In a release build a missing seam stops the app at start, loudly, instead of going back to writing error messages to the device log.
if (!__DEV__ && typeof errorDialog?.showErrorDialog !== 'function') throw new Error('release_logging_seam_missing');
const seams = installReleaseLogging({ console: Reflect.get(globalThis, 'console') as never, errorUtils: Reflect.get(globalThis, 'ErrorUtils') as never, release: !__DEV__, errorDialog: errorDialog as never, global: globalThis as never });
// One code-only line at start (no data): a release logcat that lacks it means this module did not run; its count is how many of the four seams were put in (console, global handler, error dialog, native handler).
if (!__DEV__) log('release_logging_installed', { count: seams });
