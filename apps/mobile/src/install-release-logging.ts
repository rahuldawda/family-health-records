// The first module of the app (apps/mobile/index.ts imports it before expo-router/entry): its only effect is to quiet the device log in a release build, before the first render. See release-logging.ts.
import { installReleaseLogging } from './release-logging.ts';

// The console is read as a value by name, never called here: the logger stays the only code that prints.
// The renderer reports every render error through React Native's ReactFiberErrorDialog: that module is handed over so a release build can silence it (see silenceErrorDialog).
// eslint-disable-next-line @typescript-eslint/no-require-imports
const errorDialog = (require('react-native/Libraries/Core/ReactFiberErrorDialog') as { default: never }).default;
installReleaseLogging({ console: Reflect.get(globalThis, 'console') as never, errorUtils: Reflect.get(globalThis, 'ErrorUtils') as never, release: !__DEV__, errorDialog });
