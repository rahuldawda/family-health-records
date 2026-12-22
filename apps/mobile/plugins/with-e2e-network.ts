// Android config plugin for the test build only (app.config.ts adds it when the E2E flag is set; the release build never has it).
// The emulator reaches the host machine at 10.0.2.2 over plain HTTP (local Supabase, the test OIDC provider, the web preview that serves
// invite links). Since targetSdk 28 cleartext is off by default, so this allows it for 10.0.2.2 ONLY, through a network security config
// domain entry, never usesCleartextTraffic (which would allow every host). It also registers the intent filters Maestro's openLink needs.
// UNVERIFIED: that a bare IP address is accepted as a <domain> entry (widely used for 10.0.2.2; not read on developer.android.com this session).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { AndroidConfig, withAndroidManifest, withDangerousMod, type ConfigPlugin } from 'expo/config-plugins';

export const E2E_HOST = '10.0.2.2';
export const E2E_INVITE_ORIGIN = `http://${E2E_HOST}:4173`;
export const NSC_NAME = 'fhr_e2e_network_security_config';

/** The test storage server's address (the local Supabase network's gateway, set by CI as E2E_STORAGE_HOST): the signed upload URL points at it, so the test build may use plain HTTP to it too. Only a dotted IPv4 address counts. */
export const storageHostFrom = (raw: string | undefined): string | null => (typeof raw === 'string' && /^(?:\d{1,3}\.){3}\d{1,3}$/.test(raw) ? raw : null);

export function networkSecurityConfigXml(storageHost: string | null = storageHostFrom(process.env.E2E_STORAGE_HOST)): string {
  return `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <domain-config cleartextTrafficPermitted="true">
    <domain includeSubdomains="false">${E2E_HOST}</domain>${storageHost ? `\n    <domain includeSubdomains="false">${storageHost}</domain>` : ''}
  </domain-config>
</network-security-config>
`;
}

type IntentFilter = { action: { $: { 'android:name': string } }[]; category: { $: { 'android:name': string } }[]; data: { $: Record<string, string> }[] };

export function e2eIntentFilters(): IntentFilter[] {
  const base = {
    action: [{ $: { 'android:name': 'android.intent.action.VIEW' } }],
    category: [{ $: { 'android:name': 'android.intent.category.DEFAULT' } }, { $: { 'android:name': 'android.intent.category.BROWSABLE' } }],
  };
  return [
    // invite links opened by Maestro: http://10.0.2.2:4173/join#t=<token>
    { ...base, data: [{ $: { 'android:scheme': 'http', 'android:host': E2E_HOST, 'android:port': '4173', 'android:pathPrefix': '/join' } }] },
    // the debug link that tells the test OIDC provider who signs in next
    { ...base, data: [{ $: { 'android:scheme': 'fhr-e2e', 'android:host': 'identity' } }] },
    // the debug link that makes the app throw once, for the error boundary proof (STORY-096 AC4)
    { ...base, data: [{ $: { 'android:scheme': 'fhr-e2e', 'android:host': 'crash' } }] },
  ];
}

export const withE2eNetwork: ConfigPlugin = (config) => {
  config = withDangerousMod(config, ['android', (c) => {
    const dir = join(c.modRequest.platformProjectRoot, 'app/src/main/res/xml');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, `${NSC_NAME}.xml`), networkSecurityConfigXml());
    return c;
  }]);
  return withAndroidManifest(config, (c) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(c.modResults);
    app.$['android:networkSecurityConfig'] = `@xml/${NSC_NAME}`;
    const activity = AndroidConfig.Manifest.getMainActivityOrThrow(c.modResults);
    activity['intent-filter'] = [...(activity['intent-filter'] ?? []), ...e2eIntentFilters()] as typeof activity['intent-filter'];
    return c;
  });
};
export default withE2eNetwork;
