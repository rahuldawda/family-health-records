// STORY-089 (developer): when the app asks, which version it compares, what About shows, and that no install permission is asked for.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const native = vi.hoisted(() => ({ version: '2.3.4' as string | null, missing: false, saved: new Map<string, string>(), asked: [] as Array<{ url: string; agent: string | null }>, front: null as ((s: string) => void) | null, network: null as ((online: boolean) => void) | null, effects: [] as Array<() => unknown>, said: [] as string[] }));
vi.mock('expo', () => ({ requireNativeModule: () => { if (native.missing) throw new Error('no module'); return { versionName: () => native.version }; } }));
vi.mock('expo-secure-store', () => ({ getItemAsync: async (k: string) => native.saved.get(k) ?? null, setItemAsync: async (k: string, v: string) => { native.saved.set(k, v); } }));
vi.mock('react', async (original) => ({ ...(await original<typeof import('react')>()), useEffect: (f: () => unknown) => { native.effects.push(f); } }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('react-native', () => ({ AccessibilityInfo: { announceForAccessibility: (s: string) => { native.said.push(s); } }, AppState: { addEventListener: (_: string, f: (s: string) => void) => { native.front = f; return { remove: () => { native.front = null; } }; } } }));
vi.mock('../src/online.ts', () => ({ watchOnline: (f: (online: boolean) => void) => { native.network = f; return () => {}; } }));

const root = resolve(import.meta.dirname, '..');
const source = (f: string) => readFileSync(resolve(root, f), 'utf8');

// The first read of the modules is slow on a busy machine, so it does not count in a test's time; every test still gets modules of its own.
beforeAll(async () => { await import('../src/update/useUpdateCheck.ts'); vi.resetModules(); }, 60_000);
beforeEach(() => { native.version = '2.3.4'; native.missing = false; });

describe('STORY-089 the installed version is the APK\'s versionName', () => {
  it('STORY-089 AC4 the module answers with it, and with null when it cannot be read', async () => {
    const { appInfo } = await import('../modules/fhr-app-info/index.ts');
    expect(appInfo.versionName()).toBe('2.3.4');
    native.version = null;
    expect(appInfo.versionName()).toBeNull();
    native.missing = true;
    expect(appInfo.versionName()).toBeNull();
  });
  it('STORY-089 AC4 About shows it, not the config\'s 0.1.0', async () => {
    const { attachAppInfo, shownVersion } = await import('../src/update/installed-version.ts');
    expect(shownVersion('0.1.0')).toBe('0.1.0');
    attachAppInfo({ versionName: () => '2.3.4' });
    expect(shownVersion('0.1.0')).toBe('2.3.4');
    attachAppInfo({ versionName: () => null });
    expect(shownVersion('0.1.0')).toBe('0.1.0');
    expect(source('src/AppRoot.tsx')).toContain('version={shownVersion(Constants.expoConfig?.version)}');
    expect(source('src/update/useUpdateCheck.ts')).toContain('attachAppInfo(appInfo);');
  });
  it('STORY-089 AC4 the native module reads the package\'s own versionName, the one release.yml sets', () => {
    expect(source('modules/fhr-app-info/android/src/main/java/dev/fhr/appinfo/FhrAppInfoModule.kt')).toContain('getPackageInfo(it.packageName, 0).versionName');
    expect(source('modules/fhr-app-info/expo-module.config.json')).toContain('dev.fhr.appinfo.FhrAppInfoModule');
    expect(source('../../.github/workflows/release.yml')).toContain('versionName \\"${VERSION_NAME}\\"');
  });
});

describe('STORY-089 AC3 when the app asks', () => {
  it('STORY-089 AC3 on start and on return to the front, with one request a day, as the installed version', async ({ signal }) => {
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      native.asked.push({ url, agent: new Headers(init.headers).get('user-agent') });
      return new Response(JSON.stringify({ tag_name: 'v9.0.0', assets: [{ browser_download_url: 'https://github.com/rahuldawda/family-health-records/releases/download/v9.0.0/family-health-records-9.0.0.apk' }] }));
    });
    const { useUpdateCheck } = await import('../src/update/useUpdateCheck.ts');
    const { updateStore } = await import('../src/update/store.ts');
    signal.throwIfAborted(); // out of time: a late request would be counted by another test
    useUpdateCheck();
    const stop = native.effects.at(-1)!() as () => void;
    await vi.waitFor(() => expect(updateStore.view().offer?.version).toBe('9.0.0'));
    await updateStore.download('x', async () => {});
    native.front!('active');
    native.front!('active');
    expect(native.said).toEqual(['update.next']);
    await updateStore.dismiss();
    native.front!('active');
    native.front!('background');
    await new Promise((r) => setTimeout(r, 0));
    expect(native.asked).toEqual([{ url: 'https://api.github.com/repos/rahuldawda/family-health-records/releases/latest', agent: 'family-health-records/2.3.4' }]);
    expect([...native.saved.keys()]).toEqual(['fhr_update']);
    stop();
    expect(native.front).toBeNull();
    vi.unstubAllGlobals();
  });
});

describe('STORY-089 AC3 the app starts the check', () => {
  it('STORY-089 AC3 the route that draws the app mounts it', () => {
    expect(source('app/index.tsx')).toContain('useUpdateCheck();');
  });
});

describe('STORY-089 AC6 network events', () => {
  it('STORY-089 AC6 after a failed check only a change between offline and online asks again, not every event', async ({ signal }) => {
    vi.resetModules();
    native.saved.clear(); native.effects.length = 0;
    let asks = 0;
    vi.stubGlobal('fetch', async () => { asks += 1; return new Response('', { status: 429 }); });
    const { useUpdateCheck } = await import('../src/update/useUpdateCheck.ts');
    signal.throwIfAborted();
    useUpdateCheck();
    const stop = native.effects.at(-1)!() as () => void;
    const settle = () => new Promise((r) => setTimeout(r, 0));
    await settle();
    for (const online of [true, true, true]) { native.network!(online); await settle(); }
    expect(asks).toBe(1);
    native.network!(false); await settle();
    expect(asks).toBe(1);
    native.network!(true); await settle();
    expect(asks).toBe(2);
    stop();
    vi.unstubAllGlobals();
  });
});

describe('STORY-089 AC3 the return to the front shows what was kept back', () => {
  it('STORY-089 AC3 reveals before it asks', async () => {
    vi.resetModules();
    native.saved.clear(); native.effects.length = 0;
    vi.stubGlobal('fetch', async () => new Response('', { status: 429 }));
    const { useUpdateCheck } = await import('../src/update/useUpdateCheck.ts');
    const { updateStore } = await import('../src/update/store.ts');
    const reveal = vi.spyOn(updateStore, 'reveal');
    useUpdateCheck();
    const stop = native.effects.at(-1)!() as () => void;
    native.front!('background');
    expect(reveal).not.toHaveBeenCalled();
    native.front!('active');
    expect(reveal).toHaveBeenCalledTimes(1);
    stop();
    vi.unstubAllGlobals();
  });
});

describe('STORY-089 no install permission', () => {
  it('STORY-089 AC3 the app never asks to install packages itself (ADR-009 4.3)', () => {
    expect(source('app.config.ts')).not.toContain('REQUEST_INSTALL_PACKAGES');
    expect(source('modules/fhr-app-info/android/src/main/AndroidManifest.xml')).not.toContain('uses-permission');
  });
});
