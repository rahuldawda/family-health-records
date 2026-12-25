// The verified App Link for invites (STORY-067 AC10, SR-31): https://<web origin>/join#t=... opens the app without a browser.
// It needs the release certificate's fingerprint, which does not exist until the owner makes the release key, so it is OFF unless the build has all of:
//   EXPO_PUBLIC_WEB_ORIGIN         https origin of the web app, default port
//   ANDROID_APP_LINK_CERT_SHA256   SHA-256 of the release signing certificate, AA:BB:... (comma separated if more than one). Public, not a secret.
// and a package id that is not the test build's (package-id.ts). The same values write assetlinks.json (scripts/write-assetlinks.ts).
// A fingerprint that is not set leaves the link off; one that is set and unusable stops the build and the web deploy (appLinkProblem).
import type { ExpoConfig } from 'expo/config';
import { E2E_PACKAGE_ID } from './package-id.ts';

/** The development id the test build keeps: no App Link ever names it. */
export const PLACEHOLDER_PACKAGE = E2E_PACKAGE_ID;
const FINGERPRINT = /^[0-9A-F]{2}(:[0-9A-F]{2}){31}$/;
/** The certificate of the Expo template's debug.keystore: its private key is public, so anyone could sign an app that takes our links (ADR-013, AL1). */
const PUBLIC_TEST_KEY = 'FA:C6:17:45:DC:09:03:78:6F:B9:ED:E6:2A:96:2B:39:9F:73:48:F0:BB:6F:89:9B:83:32:66:75:91:03:3B:9C';

export interface AppLinkSettings { host: string; packageName: string; fingerprints: string[] }

const listed = (value: string | undefined): string[] => [...new Set((value ?? '').split(',').map((s) => s.trim().toUpperCase()).filter(Boolean))];

/** The host the link is for, or null. Android reads a "*" in the host as a wildcard; the link is for our one host. */
function linkHost(origin: string | undefined): string | null {
  let url: URL;
  try { url = new URL(origin ?? ''); } catch { return null; }
  return url.protocol !== 'https:' || url.port !== '' || url.hostname.includes('*') ? null : url.hostname;
}

/** Why settings that were given cannot be used, or null. It never repeats a value. */
export function appLinkProblem(env: Record<string, string | undefined>, packageName: string | undefined): string | null {
  if (!(env.ANDROID_APP_LINK_CERT_SHA256 ?? '').trim()) return null;
  const fingerprints = listed(env.ANDROID_APP_LINK_CERT_SHA256);
  if (fingerprints.length === 0 || !fingerprints.every((f) => FINGERPRINT.test(f))) {
    return 'ANDROID_APP_LINK_CERT_SHA256 is not a SHA-256 certificate fingerprint as keytool prints it (32 pairs, AA:BB:...; comma between two)';
  }
  if (fingerprints.includes(PUBLIC_TEST_KEY)) return 'ANDROID_APP_LINK_CERT_SHA256 holds the public test key; use the release certificate';
  if (packageName && packageName !== PLACEHOLDER_PACKAGE && linkHost(env.EXPO_PUBLIC_WEB_ORIGIN) === null) {
    return 'ANDROID_APP_LINK_CERT_SHA256 is set but the web origin (WEB_ORIGIN) is not an https address without a port';
  }
  return null;
}

export function appLinkSettings(env: Record<string, string | undefined>, packageName: string | undefined): AppLinkSettings | null {
  // the test APK keeps the development id for good (package-id.ts), so it is always off there
  if (!packageName || packageName === PLACEHOLDER_PACKAGE) return null;
  const host = linkHost(env.EXPO_PUBLIC_WEB_ORIGIN);
  const fingerprints = listed(env.ANDROID_APP_LINK_CERT_SHA256);
  if (host === null || fingerprints.length === 0 || !fingerprints.every((f) => FINGERPRINT.test(f))) return null;
  return { host, packageName, fingerprints };
}

export function withAppLink(config: ExpoConfig, env: Record<string, string | undefined>): ExpoConfig {
  const problem = appLinkProblem(env, config.android?.package);
  if (problem) throw new Error(problem);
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
