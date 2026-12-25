// STORY-067 AC10 (developer tests, Android): the verified App Link is prepared and stays off until the release settings exist (OD-022).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { appLinkSettings, assetLinksJson, PLACEHOLDER_PACKAGE, withAppLink } from '../app-link.ts';

const FP = Array.from({ length: 32 }, (_, i) => i.toString(16).padStart(2, '0')).join(':').toUpperCase();
const env = { EXPO_PUBLIC_WEB_ORIGIN: 'https://fhr.example.test', ANDROID_APP_LINK_CERT_SHA256: FP };
const pkg = 'org.example.family';
const base = { name: 'x', slug: 'x', android: { package: pkg } };

afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

describe('STORY-067 AC10 App Link build settings', () => {
  it('STORY-067 AC10 all settings present: the host, package and fingerprints', () => {
    expect(appLinkSettings(env, pkg)).toEqual({ host: 'fhr.example.test', packageName: pkg, fingerprints: [FP] });
    expect(appLinkSettings({ ...env, ANDROID_APP_LINK_CERT_SHA256: `${FP.toLowerCase()}, ${FP}` }, pkg)?.fingerprints).toEqual([FP]);
  });
  it.each([
    ['no fingerprint', { EXPO_PUBLIC_WEB_ORIGIN: env.EXPO_PUBLIC_WEB_ORIGIN }, pkg],
    ['no origin', { ANDROID_APP_LINK_CERT_SHA256: FP }, pkg],
    ['an http origin', { ...env, EXPO_PUBLIC_WEB_ORIGIN: 'http://fhr.example.test' }, pkg],
    ['an origin with a port (the link and the file must be on the default one)', { ...env, EXPO_PUBLIC_WEB_ORIGIN: 'https://fhr.example.test:8443' }, pkg],
    ['a wildcard host (Android would read it as one)', { ...env, EXPO_PUBLIC_WEB_ORIGIN: 'https://*.example.test' }, pkg],
    ['a malformed fingerprint', { ...env, ANDROID_APP_LINK_CERT_SHA256: 'AB:CD' }, pkg],
    ['one good and one bad fingerprint', { ...env, ANDROID_APP_LINK_CERT_SHA256: `${FP},nope` }, pkg],
    ['the placeholder package (OD-022 open)', env, PLACEHOLDER_PACKAGE],
    ['no package', env, undefined],
  ] as const)('STORY-067 AC10 off with %s', (_n, e, p) => {
    expect(appLinkSettings(e, p)).toBeNull();
  });
  it('STORY-067 AC10 off: the config is returned unchanged', () => {
    expect(withAppLink(base, {})).toBe(base);
  });
  it('STORY-067 AC10 on: one verified https filter for /join only', () => {
    expect(withAppLink(base, env).android).toEqual({
      package: pkg,
      intentFilters: [{ action: 'VIEW', autoVerify: true, data: [{ scheme: 'https', host: 'fhr.example.test', path: '/join' }], category: ['BROWSABLE', 'DEFAULT'] }],
    });
  });
  it('STORY-067 AC10 assetlinks.json names the package and the fingerprints', () => {
    expect(JSON.parse(assetLinksJson(appLinkSettings(env, pkg)!))).toEqual([
      { relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: pkg, sha256_cert_fingerprints: [FP] } },
    ]);
  });
  it('STORY-067 AC10 the release config has the filter for /join once the settings are set, and none without them (the certificate does not exist yet)', async () => {
    const load = async () => { vi.resetModules(); return (await import('../app.config.ts')).default; };
    vi.stubEnv('EXPO_PUBLIC_E2E_STANDIN', '');
    vi.stubEnv('EXPO_PUBLIC_WEB_ORIGIN', env.EXPO_PUBLIC_WEB_ORIGIN);
    vi.stubEnv('ANDROID_APP_LINK_CERT_SHA256', '');
    expect((await load()).android?.intentFilters).toBeUndefined();
    vi.stubEnv('ANDROID_APP_LINK_CERT_SHA256', FP);
    const config = await load();
    expect(config.android?.package).not.toBe(PLACEHOLDER_PACKAGE);
    expect(JSON.stringify(config.android?.intentFilters)).toContain('"path":"/join"');
  });
  it('STORY-067 AC10 off in the test APK, even with the settings set: its package id is pinned to the placeholder', async () => {
    vi.stubEnv('EXPO_PUBLIC_WEB_ORIGIN', env.EXPO_PUBLIC_WEB_ORIGIN);
    vi.stubEnv('ANDROID_APP_LINK_CERT_SHA256', FP);
    vi.stubEnv('EXPO_PUBLIC_E2E_STANDIN', '1');
    vi.resetModules();
    const config = (await import('../app.config.ts')).default;
    expect(config.name).toBe('FHR TEST BUILD');
    expect(appLinkSettings(process.env, config.android?.package)).toBeNull();
    expect(JSON.stringify(config.android?.intentFilters ?? [])).not.toContain('/join');
  });
});
