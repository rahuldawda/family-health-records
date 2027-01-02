// JS side of the http-cache module (STORY-080): `purgeHttpCache()` deletes React Native's OkHttp disk-cache folder (cache/http-cache). The app's network client has no disk cache (the native side sets it
// at start-up and deletes an older folder then), so this is the sign-out guarantee for anything an older build left. The native module is required only when called (a missing module, in tests and on the web, is
// a no-op), and the call never throws. The same call empties the memory of the picture pipeline (report pages and the rows cut from them, STORY-134).
type Native = { purge(): Promise<void> };

// eslint-disable-next-line @typescript-eslint/no-require-imports
const loadNative = (): Native => (require('expo') as { requireNativeModule<T>(name: string): T }).requireNativeModule<Native>('FhrHttpCache');

export function purgeHttpCache(load: () => Native = loadNative): void {
  try { void load().purge().catch(() => undefined); } catch { /* no module: nothing to purge */ }
}
