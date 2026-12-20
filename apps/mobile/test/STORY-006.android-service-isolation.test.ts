// ADR-010 D3 and THREAT_MODEL P-M5 (S5-A5): the PDFium service is the one place that parses a hostile file with native code, so it runs in an isolated process with nothing to steal and nowhere to send it.
// Static checks on apps/mobile/modules/fhr-pdf (the native module): the service is declared isolated and not exported; the module asks for no permission; its Kotlin code has no network, no storage of
// ours, no key store, no content resolver and no logging of values; the binding is the exact 2.0.3 release; only the three shipped ABIs are built; the pinned library is fetched against pdfium.lock.json and
// no binary is committed. Reads files only; the behaviour is in the emulator smoke test. Contract: docs/testing/s5/S5-A5.md.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const MOD = resolve(import.meta.dirname, '../modules/fhr-pdf');
const walk = (d: string): string[] => (existsSync(d) ? readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? (n === 'node_modules' || n === 'build' ? [] : walk(p)) : [p]; }) : []);
const files = () => walk(MOD);
const kotlin = () => files().filter((f) => /\.kt$/.test(f)).map((f) => ({ f, t: readFileSync(f, 'utf8') }));
const manifests = () => files().filter((f) => /AndroidManifest\.xml$/.test(f)).map((f) => ({ f, t: readFileSync(f, 'utf8') }));
const gradle = () => files().filter((f) => /\.gradle(\.kts)?$/.test(f)).map((f) => ({ f, t: readFileSync(f, 'utf8') }));

describe('ADR-010 D3 the module exists in the shape the app builds', () => {
  it('ADR-010 D3 it is an Expo module with an Android service in Kotlin, a lock file and an index', () => {
    for (const p of ['index.ts', 'package.json', 'expo-module.config.json', 'pdfium.lock.json']) expect(existsSync(join(MOD, p)), p).toBe(true);
    expect(kotlin().length).toBeGreaterThan(0);
    expect(JSON.parse(readFileSync(join(MOD, 'expo-module.config.json'), 'utf8')).platforms).toEqual(['android']);
  });
});

describe('P-M5 the service is isolated', () => {
  it('P-M5 exactly one service is declared, with android:isolatedProcess="true" and android:exported="false"', () => {
    const services = manifests().flatMap(({ t }) => t.match(/<service\b[^>]*>/g) ?? []);
    expect(services).toHaveLength(1);
    expect(services[0]).toMatch(/android:isolatedProcess="true"/);
    expect(services[0]).toMatch(/android:exported="false"/);
    expect(services[0]).not.toMatch(/android:permission=|android:foregroundServiceType|<intent-filter/);
  });
  it('P-M5 the module asks for no permission at all (no network, no storage, no wake lock), and declares no other component that other apps can reach', () => {
    for (const { f, t } of manifests()) {
      expect(t, f).not.toMatch(/<uses-permission|<permission/);
      expect(t, f).not.toMatch(/<(activity|receiver|provider)\b/);
    }
  });
  it('P-M5 the Kotlin code has no network: no java.net, no okhttp, no sockets, no android.net, no WebView, no Retrofit', () => {
    for (const { f, t } of kotlin()) expect(t, f).not.toMatch(/java\.net\.|javax\.net\.|okhttp|Retrofit|\bSocket\b|HttpURLConnection|android\.net\.|WebView|ktor/);
  });
  it('P-M5 nothing of ours is reachable from the service: no shared preferences, no secure store, no key store, no content resolver, no database, no file of the app\'s own directories by name', () => {
    for (const { f, t } of kotlin()) expect(t, f).not.toMatch(/SharedPreferences|EncryptedSharedPreferences|securestore|SecureStore|AndroidKeyStore|KeyStore|ContentResolver|SQLiteDatabase|expo\.modules\.sqlite|getSharedPreferences|filesDir|cacheDir|externalCacheDir/);
  });
  it('P-M5 the service reads the file it is given as a file descriptor (it does not open paths of its own choosing)', () => {
    const service = kotlin().filter(({ t }) => /Service\b/.test(t) && /ParcelFileDescriptor|FileDescriptor|fd\b/.test(t));
    expect(service.length, 'a Kotlin service that takes a ParcelFileDescriptor').toBeGreaterThan(0);
    for (const { f, t } of kotlin()) expect(t, f).not.toMatch(/File\(\s*[^)]*\)\.(readBytes|inputStream)|FileInputStream\(\s*"|openFileInput|Uri\.parse/);
  });
  it('STORY-096 the service never prints a value: no println, no Log call that interpolates a variable, no stack trace printing, no message of an exception passed on', () => {
    for (const { f, t } of kotlin()) {
      expect(t, f).not.toMatch(/println\(|printStackTrace\(|System\.(out|err)/);
      for (const m of t.matchAll(/\bLog\.[a-z]\s*\(([^)]*)\)/g)) expect(m[1], `${f}: ${m[0]}`).not.toMatch(/\$|\+\s*\w|\.message|\.toString\(\)|\.localizedMessage/);
      expect(t, f).not.toMatch(/\bcatch\s*\(\s*\w+\s*:\s*\w+\s*\)\s*\{[^}]*\.(message|localizedMessage)/);
    }
  });
  it('P-M5 the faults leave the service as codes: oom, crash, password and bad_pdf appear as literals in the Kotlin code', () => {
    const text = kotlin().map((k) => k.t).join('\n');
    for (const code of ['oom', 'crash', 'password', 'bad_pdf']) expect(text, code).toContain(`"${code}"`);
    expect(text).toMatch(/OutOfMemoryError/);
  });
});

describe('ADR-010 D3.1 the binding and the pinned library', () => {
  it('ADR-010 D3 the binding is io.legere:pdfiumandroid at exactly 2.0.3: no alpha, no range, no snapshot, no second PDF engine', () => {
    const g = gradle().map((x) => x.t).join('\n');
    expect(g).toMatch(/io\.legere:pdfiumandroid(-core|-api)?:2\.0\.3['"]/);
    expect(g).not.toMatch(/pdfiumandroid[^'"\n]*:(\+|[^'"\n]*(alpha|beta|SNAPSHOT|rc))/i);
    expect(g).not.toMatch(/pdfbox|mupdf|androidx\.pdf|barteksc|tom-roush/i);
  });
  it('ADR-010 D3.1 only arm64-v8a, armeabi-v7a and x86_64 are built (x86 only if the team asks, with this test amended)', () => {
    const g = gradle().map((x) => x.t).join('\n') + '\n' + readFileSync(resolve(import.meta.dirname, '../app.config.ts'), 'utf8');
    const m = /abiFilters[^\n]*?\[?([^\]\n]*)/.exec(g) ?? /reactNativeArchitectures[^\n]*/.exec(g);
    expect(m, 'abiFilters or reactNativeArchitectures are set').not.toBeNull();
    const line = g.split('\n').find((l) => /abiFilters|reactNativeArchitectures/.test(l)) ?? '';
    for (const abi of ['arm64-v8a', 'armeabi-v7a', 'x86_64']) expect(line, abi).toContain(abi);
    expect(line).not.toMatch(/\bx86\b(?!_)/);
  });
  it('ADR-010 D3.1 the build fetches the pinned library against pdfium.lock.json and makes our libpdfium.so win over the AAR\'s (the APK gate proves it)', () => {
    const g = gradle().map((x) => x.t).join('\n');
    expect(g).toMatch(/pdfium\.lock\.json/);
    expect(g).toMatch(/pickFirsts?|jniLibs|useLegacyPackaging|doNotStrip/);
  });
  it('ADR-010 D3.1 no binary is committed: no .so, .tgz, .aar or .jar in the module', () => {
    expect(files().filter((f) => /\.(so|tgz|aar|jar|a)$/.test(f))).toEqual([]);
  });
  it('ADR-010 D3.1 the open-source notices of the pinned build are listed: the licences folder of the archives goes into the app (a licences entry in the module)', () => {
    const t = [...gradle(), ...files().filter((f) => /\.(md|json|ts)$/.test(f)).map((f) => ({ f, t: readFileSync(f, 'utf8') }))].map((x) => x.t).join('\n');
    expect(t).toMatch(/licenses?\//i);
  });
});
