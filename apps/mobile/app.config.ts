import type { ExpoConfig } from 'expo/config';
import withE2eNetwork from './plugins/with-e2e-network.ts';
import withE2eDbSelfcheck from './plugins/with-e2e-db-selfcheck.ts';
import withDataExtractionRules from './plugins/with-data-extraction-rules.ts';
import withDialQuery from './plugins/with-dial-query.ts';
import withFontScale from './plugins/with-font-scale.ts';
import withEnginesSelfTestLink from './plugins/with-engines-selftest-link.ts';
import withPdfiumPackaging from './plugins/with-pdfium-packaging.ts';
import withAppearance from './plugins/with-appearance.ts';
import withFonts from './plugins/with-fonts.ts';
import { palettes } from '@fhr/ui';

import withGradleDependencyPins from './plugins/with-gradle-dependency-pins.ts';
import { withAppLink } from './app-link.ts';
import { E2E_PACKAGE_ID, RELEASE_PACKAGE_ID } from './package-id.ts';

export { E2E_PACKAGE_ID };

// The release APK must request only the permissions on the allowlist (INTERNET and USE_BIOMETRIC; docs/compliance/DATA_INVENTORY.md,
// "Android permissions"). Everything the Expo template or libraries merge in is blocked here, and
// scripts/check-target-sdk.ts verifies the built APK. Add to this list when a library adds another.
const BLOCKED_PERMISSIONS = [
  // ACCESS_NETWORK_STATE is allowed for the offline banner (netinfo, STORY-073). ACCESS_WIFI_STATE, which netinfo also merges, stays out:
  // netinfo checks it at run time and skips the Wi-Fi details without it.
  'android.permission.ACCESS_WIFI_STATE',
  'android.permission.SYSTEM_ALERT_WINDOW',
  'android.permission.VIBRATE',
  'android.permission.READ_EXTERNAL_STORAGE',
  'android.permission.WRITE_EXTERNAL_STORAGE',
  'android.permission.READ_MEDIA_IMAGES',
  'android.permission.READ_MEDIA_VIDEO',
  'android.permission.READ_MEDIA_AUDIO',
  'android.permission.READ_MEDIA_VISUAL_USER_SELECTED',
  'android.permission.MANAGE_EXTERNAL_STORAGE',
  // the document picker needs no permission, and a photo's GPS position is not wanted (security S5-A7 R1.2)
  'android.permission.ACCESS_MEDIA_LOCATION',
  'android.permission.RECORD_AUDIO',
  'android.permission.CAMERA',
  'android.permission.USE_FINGERPRINT',
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.RECEIVE_BOOT_COMPLETED',
  'android.permission.WAKE_LOCK',
  'android.permission.FOREGROUND_SERVICE',
  // The app opens the dialler (a tel: link) and never places a call itself (S5-B3, security R7.3).
  'android.permission.CALL_PHONE',
];

// en-XA is the pseudo-locale for STORY-093; per-app locale selection needs it listed here.
// Hindi ('hi') is added with its catalogue in v1.1 (REQ-102); listing it now would offer an untranslated choice.
const SUPPORTED_LOCALES = ['en-US', 'en-IN', 'en-XA'];

const config: ExpoConfig = {
  name: 'Family Health Records',
  slug: 'family-health-records',
  version: '0.1.0',
  scheme: 'fhr',
  orientation: 'portrait',
  userInterfaceStyle: 'automatic',
  icon: './assets/icon/icon.png',
  android: {
    package: RELEASE_PACKAGE_ID, // OD-043; the test build overrides it below
    allowBackup: false,
    // STORY-132: the woven ring of the card (docs/design/look/components.md section 10); always green, whatever colour a person chooses. Android 13 and later can tint the monochrome one.
    adaptiveIcon: { foregroundImage: './assets/icon/icon-foreground.png', monochromeImage: './assets/icon/icon-monochrome.png', backgroundColor: palettes.green.light.card },
    // INTERNET, USE_BIOMETRIC for the app lock, and ACCESS_NETWORK_STATE for the offline banner (docs/compliance/DATA_INVENTORY.md,
    // "Android permissions"; USE_FINGERPRINT stays blocked).
    permissions: ['android.permission.INTERNET', 'android.permission.USE_BIOMETRIC', 'android.permission.ACCESS_NETWORK_STATE'],
    blockedPermissions: BLOCKED_PERMISSIONS,
  },
  ios: {
    bundleIdentifier: RELEASE_PACKAGE_ID,
  },
  plugins: [
    'expo-router',
    // No `exp+family-health-records` link in the app that ships (security DC1). The package applies its plugin by itself, so it is listed here with the option, not left out. A development build is opened with `fhr`.
    ['expo-dev-client', { addGeneratedScheme: false }],
    // The pinned PDFium library, not the binding's own, ships (ADR-010 D3.1; proved on the APK by scripts/ci/check-apk-pdfium.mjs). A function entry, so no `mods` appear on the exported config.
    withPdfiumPackaging as unknown as string, // Expo accepts a plugin function here; the cast is only for the narrow type of ExpoConfig.plugins

    // Fixed versions of Gradle dependencies the audit flags in the shipped classpath (docs/CI.md). A function entry, so no `mods` appear on the exported config (STORY-085).
    withGradleDependencyPins as unknown as string,
    // Nothing saved on the phone leaves through backup or device transfer (S5-B3, security R3).
    withDataExtractionRules as unknown as string,
    // "Can the phone dial?" (tel: query, no permission) so the card can print the number when it cannot.
    withDialQuery as unknown as string,
    // A new text size does not close the screen, so an upload or typed words are kept (STORY-001).
    withFontScale as unknown as string,
    // The saved colours and mode on everything drawn before JavaScript runs (STORY-102).
    withAppearance as unknown as string,
    // The two fonts of the look (STORY-132).
    withFonts as unknown as string,
    [
      'expo-build-properties',
      {
        android: {
          // Expo SDK 58 libraries require compileSdk 37 (Gradle checkReleaseAarMetadata, CI run
          // 50489937774); the store and runtime target stays API 36 (STORY-095, ADR-002 item 4).
          compileSdkVersion: 37,
          targetSdkVersion: 36,
          enableMinifyInReleaseBuilds: true,
          enableShrinkResourcesInReleaseBuilds: true,
        },
      },
    ],
    ['expo-localization', { supportsRTL: true, supportedLocales: SUPPORTED_LOCALES }],
    // The offline emergency card (S5-B3) is kept in an encrypted database: SQLCipher is compiled in place of plain SQLite (docs/security/S5-B3-plan.md R1). Without it `PRAGMA key` does nothing and the file stays plain.
    ['expo-sqlite', { useSQLCipher: true }],
  ],
};

// The E2E build is a TEST APK with its own launcher name and package id (package-id.ts). release.yml refuses to sign it.
const testBuild: ExpoConfig = { ...config, name: 'FHR TEST BUILD', android: { ...config.android, package: E2E_PACKAGE_ID } };

// Test build only: cleartext to 10.0.2.2 and the test intent filters. The release APK check fails any cleartext allowance.
// The E2E-only links: the engine self-test (S5-A5) and the database self-check (S5-B3); the pinned PDFium packaging is in `plugins` above and ships in every build.
export default process.env.EXPO_PUBLIC_E2E_STANDIN === '1' ? withEnginesSelfTestLink(withE2eDbSelfcheck(withE2eNetwork(testBuild))) : withAppLink(config, process.env); // the verified invite App Link: off until the release settings are there (app-link.ts)
