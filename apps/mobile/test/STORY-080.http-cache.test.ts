// STORY-080 (sign-out wipes what the phone keeps) for React Native's OkHttp disk cache (security finding, 22 Dec 2026): RN 0.88.2's networking keeps a 10 MB cache in <cacheDir>/http-cache
// (OkHttpClientProvider.kt:61-77) and OkHttp 4.9.2 stores any 200 GET without `no-store`, so PostgREST reads and signed-download bodies sat there as plain files, and nothing wiped them.
// The native pieces run on a device and in the module's JVM test (HttpCachePurgeTest.kt); here: the JS call, where the app makes it, and what the native source does and does not do.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { purgeHttpCache } from '../modules/fhr-http-cache/index.ts';

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), 'utf8');
const kt = (name: string) => read(`../modules/fhr-http-cache/android/src/main/java/dev/fhr/httpcache/${name}`);

describe('STORY-080 the OkHttp disk cache', () => {
  it('STORY-080 purgeHttpCache reaches the native purge, and a missing module or a rejected call is a no-op, never an error', async () => {
    const purge = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
    purgeHttpCache(() => ({ purge }));
    expect(purge).toHaveBeenCalledTimes(1);
    purge.mockRejectedValue(new Error('io_failed'));
    expect(() => purgeHttpCache(() => ({ purge }))).not.toThrow();
    await Promise.resolve(); // the rejection is handled inside; an unhandled one would fail the run
    expect(() => purgeHttpCache(() => { throw new Error('module not found'); })).not.toThrow();
  });

  it('STORY-080 the app purges the http-cache folder on the auth SIGNED_OUT event and in signOut() itself', () => {
    const app = read('../src/AppRoot.tsx');
    expect(app).toMatch(/event === 'SIGNED_OUT'\) \{ sweepEngineTemps\(\); purgeHttpCache\(\);/);
    expect(app).toMatch(/await supabase\.auth\.signOut\(\{ scope: 'local' \}\);\s*sweepEngineTemps\(\);[^\n]*\n\s*purgeHttpCache\(\);/);
  });

  it('STORY-080 the app builds its network client with no disk cache: the factory uses RN\'s parameterless builder, never one that takes a context or a cache size', () => {
    const f = kt('NoDiskCacheClientFactory.kt');
    expect(f).toContain('OkHttpClientProvider.createClientBuilder().build()');
    expect(f.replace(/^\s*\/\/.*$/gm, '')).not.toMatch(/createClientBuilder\(\s*\w|\.cache\(|Cache\(/);
  });

  it('STORY-080 the factory is set in Application.onCreate (before the first request), and the old folder is deleted there', () => {
    const p = kt('FhrHttpCachePackage.kt');
    expect(p).toContain('import expo.modules.core.interfaces.Package'); // the autolinker finds the class by this import and the file name
    expect(p).toMatch(/override fun onCreate\(application: Application\) \{\s*OkHttpClientProvider\.setOkHttpClientFactory\(NoDiskCacheClientFactory\(\)\)\s*HttpCachePurge\.purge\(application\.cacheDir\)/);
  });

  it('STORY-080 the purge removes only the http-cache folder, logs nothing, and the native module is registered and exposes purge', () => {
    const purge = kt('HttpCachePurge.kt');
    expect(purge).toContain('const val DIR_NAME = "http-cache"');
    expect(purge).toContain('deleteRecursively()');
    expect(purge).not.toMatch(/\bLog\.|println|Timber/);
    expect(kt('FhrHttpCacheModule.kt')).toMatch(/Name\("FhrHttpCache"\)[\s\S]*AsyncFunction\("purge"\)/);
    expect(JSON.parse(read('../modules/fhr-http-cache/expo-module.config.json'))).toEqual({ platforms: ['android'], android: { modules: ['dev.fhr.httpcache.FhrHttpCacheModule'] } });
  });

  it('STORY-080 the Maestro harness asserts that no cache/http-cache files exist after reads (the STORY-080 sign-out wipe check)', () => {
    const sh = read('../../../scripts/ci/run-maestro.sh');
    expect(sh).toContain('assert_no_http_cache');
    expect(sh).toMatch(/assert_no_http_cache "after the STORY-080 sign-out wipe"/);
  });

  it('STORY-080 the harness check has a positive control (a probe file must be listed) and covers Fresco\'s image caches', () => {
    const fn = /assert_no_http_cache\(\) \{[\s\S]*?\n\}/.exec(read('../../../scripts/ci/run-maestro.sh'))?.[0] ?? '';
    expect(fn).toContain('.fhr-probe-');
    expect(fn).toMatch(/grep -qF "\$\{probe\}"/);
    expect(fn).toContain('rm -f "${probe}"');
    expect(fn).toContain('image_cache'); expect(fn).toContain('image_manager_disk_cache'); expect(fn).toContain('http-cache');
  });

  it('STORY-080 no source in apps/mobile/src or app/ shows a remote image or downloads a file with expo-file-system (so Fresco\'s image caches stay empty and nothing is saved to cache/)', () => {
    const files: string[] = [];
    const walk = (dir: string) => { for (const n of readdirSync(dir)) { const f = join(dir, n); if (statSync(f).isDirectory()) walk(f); else if (/\.(ts|tsx)$/.test(n) && !n.endsWith('.generated.ts')) files.push(f); } };
    walk(new URL('../src', import.meta.url).pathname); walk(new URL('../app', import.meta.url).pathname);
    expect(files.length).toBeGreaterThan(20);
    for (const f of files) {
      const src = readFileSync(f, 'utf8');
      expect(src, f).not.toMatch(/<(Image|ImageBackground)\b|from 'expo-image'|require\('expo-image'\)/);
      expect(src, f).not.toMatch(/uri\s*:\s*['"`]https?:/);
      expect(src, f).not.toMatch(/\bdownloadAsync\b|\bdownloadFileAsync\b|\bcreateDownloadResumable\b/);
    }
  });
});
