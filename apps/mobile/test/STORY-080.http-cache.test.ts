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

  it('STORY-080 the app purges the http-cache folder on the auth SIGNED_OUT event and in signOut() itself (the order among the other clean-up steps does not matter)', () => {
    const app = read('../src/AppRoot.tsx');
    const handler = /if \(event === 'SIGNED_OUT'\) \{[^\n]*/.exec(app)?.[0] ?? '';
    expect(handler).toContain('sweepEngineTemps();'); expect(handler).toContain('purgeHttpCache();');
    const signOut = /async function signOut\(\) \{[\s\S]*?\n {2}\}/.exec(app)?.[0] ?? '';
    expect(signOut).toContain("supabase.auth.signOut({ scope: 'local' })");
    expect(signOut).toContain('purgeHttpCache();');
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
    // the pictures decoded in memory go too, and before the folder, whose deletion can fail
    expect(kt('FhrHttpCacheModule.kt')).toMatch(/AsyncFunction\("purge"\) \{\s*if \(Fresco\.hasBeenInitialized\(\)\) Fresco\.getImagePipeline\(\)\.clearMemoryCaches\(\)\s*val cacheDir/);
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

  // Fresco 3.7.0 (the version React Native 0.88.2 pins, gradle/libs.versions.toml:26; source read on 22 Dec 2026 at github.com/facebook/fresco, tag v3.7.0): ImageRequestBuilder.isDiskCacheEnabled()
  // (imagepipeline/.../request/ImageRequestBuilder.java:363-367) is true only for a network URI (UriUtil.isNetworkUri) or a custom network scheme; ImageRequest.java:177-184 then adds DISK_READ and DISK_WRITE
  // to the disabled caches, and DiskCacheWriteProducer.kt:56-58 writes only when DISK_WRITE is enabled. So a file:// picture never reaches image_cache or image_manager_disk_cache. React Native's own sources
  // (ReactAndroid/.../views/image, modules/fresco) neither set a custom network scheme nor a disk-cache config. Hence an <Image> is allowed only for the validated private file; a remote URI is not.
  // A data: address is no network URI either, so the pieces of a page that are cut in memory (pages/Cut.tsx, STORY-134) never reach a disk cache.
  it('STORY-080 the only <Image>s are the page picture, shown from a validated private file:// address, and a piece of it from memory; no remote image, no expo-image, no download call', () => {
    const files: string[] = [];
    const walk = (dir: string) => { for (const n of readdirSync(dir)) { const f = join(dir, n); if (statSync(f).isDirectory()) walk(f); else if (/\.(ts|tsx)$/.test(n) && !n.endsWith('.generated.ts')) files.push(f); } };
    walk(new URL('../src', import.meta.url).pathname); walk(new URL('../app', import.meta.url).pathname);
    expect(files.length).toBeGreaterThan(20);
    const allowed = new URL('../src/pages/PageImage.tsx', import.meta.url).pathname;
    const cut = new URL('../src/pages/Cut.tsx', import.meta.url).pathname;
    for (const f of files) {
      const src = readFileSync(f, 'utf8');
      if (f !== allowed && f !== cut) expect(src, f).not.toMatch(/<(Image|ImageBackground)\b/);
      expect(src, f).not.toMatch(/from 'expo-image'|require\('expo-image'\)/);
      expect(src, f).not.toMatch(/uri\s*:\s*['"`]https?:/);
      expect(src, f).not.toMatch(/\bdownloadAsync\b|\bdownloadFileAsync\b|\bcreateDownloadResumable\b/);
    }
    const page = readFileSync(allowed, 'utf8');
    expect(page).toMatch(/const prefix = `file:\/\/\$\{privateDir\}\/`/); // isPrivateFile: file:// + the private folder only
    expect(page).toMatch(/!isPrivateFile\(p\.uri, p\.privateDir\)/); // refused before any <Image> is drawn
    expect(page.indexOf('isPrivateFile(p.uri')).toBeLessThan(page.indexOf('<Image'));
    expect(page.match(/<Image\b/g)?.length).toBe(1);
    expect(page).toContain('source={{ uri: p.uri }}');
    expect(page).not.toMatch(/https?:/);
    const piece = readFileSync(cut, 'utf8');
    expect(piece).toContain("const DATA = 'data:image/png;base64,';");
    expect(piece.indexOf('if (!src.startsWith(DATA)) return null;')).toBeGreaterThan(-1); // refused before any <Image> is drawn
    expect(piece.indexOf('if (!src.startsWith(DATA)) return null;')).toBeLessThan(piece.indexOf('<Image'));
    expect(piece.match(/<Image\b/g)?.length).toBe(1);
    expect(piece).toContain('source={{ uri: src }}');
  });
});
