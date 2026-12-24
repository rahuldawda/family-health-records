// The verified App Link for invites (STORY-067 AC10, SR-31): https://<web origin>/join#t=... opens the app without a browser.
// It needs the final package id and the release certificate's fingerprint, which do not exist yet (OD-022), so it is OFF unless the build has all of:
//   EXPO_PUBLIC_WEB_ORIGIN         https origin of the web app, default port
//   ANDROID_APP_LINK_CERT_SHA256   SHA-256 of the release signing certificate, AA:BB:... (comma separated if more than one). Public, not a secret.
// and `android.package` in app.config.ts is no longer the placeholder. The same values write assetlinks.json (scripts/write-assetlinks.ts).
import type { ExpoConfig } from 'expo/config';

export const PLACEHOLDER_PACKAGE = 'dev.fhr.app';
const FINGERPRINT = /^[0-9A-F]{2}(:[0-9A-F]{2}){31}$/;

export interface AppLinkSettings { host: string; packageName: string; fingerprints: string[] }

export function appLinkSettings(env: Record<string, string | undefined>, packageName: string | undefined): AppLinkSettings | null {
  // the test APK keeps the placeholder id for good (app.config.ts), so it is always off there
  if (!packageName || packageName === PLACEHOLDER_PACKAGE) return null;
  let url: URL;
  try { url = new URL(env.EXPO_PUBLIC_WEB_ORIGIN ?? ''); } catch { return null; }
  // Android reads a "*" in the host as a wildcard; the link is for our one host.
  if (url.protocol !== 'https:' || url.port !== '' || url.hostname.includes('*')) return null;
  const fingerprints = [...new Set((env.ANDROID_APP_LINK_CERT_SHA256 ?? '').split(',').map((s) => s.trim().toUpperCase()).filter(Boolean))];
  if (fingerprints.length === 0 || !fingerprints.every((f) => FINGERPRINT.test(f))) return null;
  return { host: url.hostname, packageName, fingerprints };
}

export function withAppLink(config: ExpoConfig, env: Record<string, string | undefined>): ExpoConfig {
  const s = appLinkSettings(env, config.android?.package);
  if (!s) return config;
  return {
    ...config,
    android: {
      ...config.android,
      intentFilters: [
        ...(config.android?.intentFilters ?? []),
        { action: 'VIEW', autoVerify: true, data: [{ scheme: 'https', host: s.host, path: '/join' }], category: ['BROWSABLE', 'DEFAULT'] },
      ],
    },
  };
}

/** The file the web origin must serve at /.well-known/assetlinks.json. */
export const assetLinksJson = (s: AppLinkSettings): string => `${JSON.stringify(
  [{ relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: s.packageName, sha256_cert_fingerprints: s.fingerprints } }],
  null, 2,
)}\n`;
