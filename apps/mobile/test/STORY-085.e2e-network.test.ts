// STORY-085 / STORY-067 (test build only): cleartext HTTP is allowed for 10.0.2.2 in the E2E build and never in a release build.
import { describe, expect, it, vi } from 'vitest';
import { checkE2eNetworkConfig, checkNoCleartext } from '../scripts/check-target-sdk.ts';
import { E2E_INVITE_ORIGIN, e2eIntentFilters, networkSecurityConfigXml } from '../plugins/with-e2e-network.ts';
import { allowedInviteOrigins } from '../src/invite-origins.ts';

describe('STORY-085 E2E network configuration', () => {
  it('STORY-085 the network security config allows cleartext for 10.0.2.2 only', () => {
    const x = networkSecurityConfigXml();
    expect(x.match(/<domain /g)).toHaveLength(1);
    expect(x).toContain('>10.0.2.2</domain>');
    expect(x).toContain('includeSubdomains="false"');
    expect(x).not.toContain('<base-config');
  });
  it('STORY-085 the E2E intent filters cover the invite preview origin, the identity link and the crash link only', () => {
    const d = e2eIntentFilters().flatMap((f) => f.data.map((x) => x.$));
    expect(d).toEqual([
      { 'android:scheme': 'http', 'android:host': '10.0.2.2', 'android:port': '4173', 'android:pathPrefix': '/join' },
      { 'android:scheme': 'fhr-e2e', 'android:host': 'identity' },
      { 'android:scheme': 'fhr-e2e', 'android:host': 'crash' },
    ]);
  });
  it('STORY-085 the plugin is applied only when the E2E flag is set', async () => {
    const load = async (flag?: string) => {
      vi.resetModules();
      if (flag === undefined) delete process.env.EXPO_PUBLIC_E2E_STANDIN; else process.env.EXPO_PUBLIC_E2E_STANDIN = flag;
      return (await import('../app.config.ts')).default as { mods?: unknown };
    };
    expect((await load()).mods).toBeUndefined();
    expect((await load('0')).mods).toBeUndefined();
    expect((await load('1')).mods).toBeDefined();
    delete process.env.EXPO_PUBLIC_E2E_STANDIN;
  });
});

describe('STORY-067 invite origins', () => {
  it('STORY-067 a release build accepts only its https web origin', () => {
    expect(allowedInviteOrigins({ webOrigin: 'https://fhr.example.test/x' })).toEqual(['https://fhr.example.test']);
    expect(allowedInviteOrigins({ webOrigin: 'http://fhr.example.test' })).toEqual([]);
    expect(allowedInviteOrigins({ webOrigin: 'nonsense' })).toEqual([]);
    expect(allowedInviteOrigins({ webOrigin: 'https://fhr.example.test', e2e: '0' })).toEqual(['https://fhr.example.test']);
  });
  it('STORY-067 the E2E build also accepts http://10.0.2.2:4173, the origin the plugin registers', () => {
    expect(E2E_INVITE_ORIGIN).toBe('http://10.0.2.2:4173');
    expect(allowedInviteOrigins({ e2e: '1' })).toEqual([E2E_INVITE_ORIGIN]);
  });
});

describe('STORY-085 release APK cleartext check', () => {
  const tree = (extra: string) => `N: android=http://schemas.android.com/apk/res/android\n  E: manifest\n    E: application\n${extra}`;
  it('STORY-085 passes a manifest with no cleartext allowance', () => {
    expect(checkNoCleartext(tree('      A: http://schemas.android.com/apk/res/android:allowBackup(0x01010280)=false'))).toEqual({ ok: true, errors: [] });
    expect(checkNoCleartext(tree('      A: http://schemas.android.com/apk/res/android:usesCleartextTraffic(0x010104ec)=false')).ok).toBe(true);
  });
  it('STORY-085 fails usesCleartextTraffic=true in both aapt2 spellings', () => {
    expect(checkNoCleartext(tree('      A: http://schemas.android.com/apk/res/android:usesCleartextTraffic(0x010104ec)=true')).ok).toBe(false);
    expect(checkNoCleartext(tree('      A: http://schemas.android.com/apk/res/android:usesCleartextTraffic(0x010104ec)=(type 0x12)0xffffffff')).ok).toBe(false);
  });
  it('STORY-085 fails any networkSecurityConfig', () => {
    expect(checkNoCleartext(tree('      A: http://schemas.android.com/apk/res/android:networkSecurityConfig(0x01010527)=@0x7f150001')).ok).toBe(false);
  });
});

describe('STORY-085 --e2e-network-config (the test build only)', () => {
  const nsc = (o: { domains?: string[]; sub?: string; base?: boolean; clear?: string } = {}) => [
    'N: android=http://schemas.android.com/apk/res/android',
    '  E: network-security-config (line=2)',
    ...(o.base ? ['    E: base-config (line=3)'] : []),
    '    E: domain-config (line=4)',
    `      A: cleartextTrafficPermitted=${o.clear ?? 'true'} (Raw: "true")`,
    ...(o.domains ?? ['10.0.2.2']).flatMap((d) => [
      '      E: domain (line=5)',
      `        A: includeSubdomains=${o.sub ?? 'false'} (Raw: "false")`,
      `        T: '${d}'`,
    ]),
  ].join('\n');
  it('STORY-085 accepts the exact test config', () => {
    expect(checkE2eNetworkConfig(nsc())).toEqual({ ok: true, errors: [] });
    expect(checkE2eNetworkConfig(nsc({ clear: '(type 0x12)0xffffffff', sub: '(type 0x12)0x0' })).ok).toBe(true);
  });
  it('STORY-085 rejects an extra domain, another domain, includeSubdomains=true, a base-config, cleartext off and a missing file', () => {
    expect(checkE2eNetworkConfig(nsc({ domains: ['10.0.2.2', 'example.test'] })).ok).toBe(false);
    expect(checkE2eNetworkConfig(nsc({ domains: ['example.test'] })).ok).toBe(false);
    expect(checkE2eNetworkConfig(nsc({ sub: 'true' })).ok).toBe(false);
    expect(checkE2eNetworkConfig(nsc({ base: true })).ok).toBe(false);
    expect(checkE2eNetworkConfig(nsc({ clear: 'false' })).ok).toBe(false);
    expect(checkE2eNetworkConfig(null).ok).toBe(false);
  });
  const ref = '      A: http://schemas.android.com/apk/res/android:networkSecurityConfig(0x01010527)=@0x7f150001';
  const mtree = (extra: string) => `N: android=http://schemas.android.com/apk/res/android\n  E: manifest\n    E: application\n${extra}`;
  it('STORY-085 the manifest may reference one config with the flag, none without it, and never usesCleartextTraffic=true', () => {
    expect(checkNoCleartext(mtree(ref), { allowE2eConfig: true }).ok).toBe(true);
    expect(checkNoCleartext(mtree(ref)).ok).toBe(false);
    expect(checkNoCleartext(mtree(''), { allowE2eConfig: true }).ok).toBe(false);
    expect(checkNoCleartext(mtree(`${ref}\n      A: http://schemas.android.com/apk/res/android:usesCleartextTraffic(0x010104ec)=true`), { allowE2eConfig: true }).ok).toBe(false);
  });
});
