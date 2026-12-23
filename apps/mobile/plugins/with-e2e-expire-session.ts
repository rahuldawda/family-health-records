// Android config plugin for the test build only (app.config.ts adds it with the E2E flag; the release build never has it): the intent filter of the expire-session debug link, with which a flow marks the stored
// access token expired (STORY-051). Its own small plugin, so the expected hosts of the STORY-085 test stay as they are. The artefact guard fails a release build that holds the link scheme.
import { AndroidConfig, withAndroidManifest, type ConfigPlugin } from 'expo/config-plugins';

export const EXPIRE_SESSION_HOST = 'expire-session';

export const withE2eExpireSession: ConfigPlugin = (config) => withAndroidManifest(config, (c) => {
  const activity = AndroidConfig.Manifest.getMainActivityOrThrow(c.modResults);
  activity['intent-filter'] = [...(activity['intent-filter'] ?? []), {
    action: [{ $: { 'android:name': 'android.intent.action.VIEW' } }],
    category: [{ $: { 'android:name': 'android.intent.category.DEFAULT' } }, { $: { 'android:name': 'android.intent.category.BROWSABLE' } }],
    data: [{ $: { 'android:scheme': 'fhr-e2e', 'android:host': EXPIRE_SESSION_HOST } }],
  }] as typeof activity['intent-filter'];
  return c;
});
export default withE2eExpireSession;
