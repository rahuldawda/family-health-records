// Android config plugin for the test build only (app.config.ts adds it with the E2E flag; the release build never has it): the intent filter of the db-selfcheck debug link (its scheme is the E2E link scheme, written only in app.config.ts), with which the app checks its own
// offline database against the stored key and a random key (STORY-051 R1.3). Its own small plugin, so the expected hosts of the STORY-085 test stay as they are. The artefact guard fails a release build that holds the host.
import { AndroidConfig, withAndroidManifest, type ConfigPlugin } from 'expo/config-plugins';

export const DB_SELFCHECK_HOST = 'db-selfcheck';

export const withE2eDbSelfcheck: ConfigPlugin = (config) => withAndroidManifest(config, (c) => {
  const activity = AndroidConfig.Manifest.getMainActivityOrThrow(c.modResults);
  activity['intent-filter'] = [...(activity['intent-filter'] ?? []), {
    action: [{ $: { 'android:name': 'android.intent.action.VIEW' } }],
    category: [{ $: { 'android:name': 'android.intent.category.DEFAULT' } }, { $: { 'android:name': 'android.intent.category.BROWSABLE' } }],
    data: [{ $: { 'android:scheme': 'fhr-e2e', 'android:host': DB_SELFCHECK_HOST } }],
  }] as typeof activity['intent-filter'];
  return c;
});
export default withE2eDbSelfcheck;
