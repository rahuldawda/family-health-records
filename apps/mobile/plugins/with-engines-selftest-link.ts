// Android config plugin for the E2E build only (app.config.ts adds it with the flag): lets Maestro open the CI-only link of the engine self-test. Kept apart from with-e2e-network.ts, whose intent
// filters are pinned by STORY-085 (the invite origin and the identity link only).
import { AndroidConfig, withAndroidManifest, type ConfigPlugin } from 'expo/config-plugins';

export const SELFTEST_HOST = 'engines-selftest';
/** Read by the native module: its measurement and report functions work only in a build whose manifest carries this (the E2E build). */
export const SELFTEST_META = 'dev.fhr.pdf.selftest';
export function selfTestIntentFilter() {
  return {
    action: [{ $: { 'android:name': 'android.intent.action.VIEW' } }],
    category: [{ $: { 'android:name': 'android.intent.category.DEFAULT' } }, { $: { 'android:name': 'android.intent.category.BROWSABLE' } }],
    data: [{ $: { 'android:scheme': 'fhr-e2e', 'android:host': SELFTEST_HOST } }],
  };
}

export const withEnginesSelfTestLink: ConfigPlugin = (config) =>
  withAndroidManifest(config, (c) => {
    const activity = AndroidConfig.Manifest.getMainActivityOrThrow(c.modResults);
    activity['intent-filter'] = [...(activity['intent-filter'] ?? []), selfTestIntentFilter()] as typeof activity['intent-filter'];
    AndroidConfig.Manifest.addMetaDataItemToMainApplication(AndroidConfig.Manifest.getMainApplicationOrThrow(c.modResults), SELFTEST_META, 'true');
    return c;
  });
export default withEnginesSelfTestLink;
