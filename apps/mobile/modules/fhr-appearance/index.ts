// JS side of the module that keeps the colours-and-mode choice (STORY-102) in its own SharedPreferences file, so MainActivity can read it before
// JavaScript runs. get() and set() are synchronous. The native module is looked up on each call, so a missing module cannot break startup.

interface Native {
  get(): string | null;
  set(value: string): void;
  setNavigationBar(dark: boolean): void;
}
// `expo` is required inside the loader, typed locally (as modules/fhr-intake does): the screens import this file, and Node-side tests cannot load expo.
const native = (): Native => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { requireNativeModule } = require('expo') as { requireNativeModule<T>(name: string): T };
  return requireNativeModule<Native>('FhrAppearance');
};

/** The stored text, or null when nothing is stored or it cannot be read. */
export function get(): string | null {
  try { return native().get() ?? null; } catch { return null; }
}
/** Throws when the value could not be written. */
export function set(value: string): void {
  native().set(value);
}
/** Navigation bar buttons light (dark app) or dark (light app). Android 8 and newer; older versions keep theirs. */
export function setNavigationBar(dark: boolean): void {
  try { native().setNavigationBar(dark); } catch { /* the bar keeps its buttons */ }
}
