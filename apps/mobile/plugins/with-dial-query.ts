// S5-B3, security R7.3: the emergency card opens the phone's dialler with a tel: link; it never asks for CALL_PHONE. From Android 11 an app can only ask "can something open tel:?" (Linking.canOpenURL) when the manifest
// lists that intent in <queries>. A <queries> entry is not a permission and shares nothing; without it the card could not tell a phone with no dialler from one that has it.
import { withAndroidManifest, type ConfigPlugin } from 'expo/config-plugins';

type Intent = { action?: { $: Record<string, string> }[]; data?: { $: Record<string, string> }[] };
type Manifest = { manifest: { queries?: { intent?: Intent[] }[] } };

/** Pure over the parsed AndroidManifest; doing it twice adds nothing more. */
export function addDialQuery<T extends Manifest>(m: T): T {
  const queries = (m.manifest.queries ??= [{}]);
  const q = queries[0]!;
  q.intent ??= [];
  const has = q.intent.some((i) => i.action?.some((a) => a.$['android:name'] === 'android.intent.action.DIAL') && i.data?.some((d) => d.$['android:scheme'] === 'tel'));
  if (!has) q.intent.push({ action: [{ $: { 'android:name': 'android.intent.action.DIAL' } }], data: [{ $: { 'android:scheme': 'tel' } }] });
  return m;
}

const withDialQuery: ConfigPlugin = (config) => withAndroidManifest(config, (c) => { addDialQuery(c.modResults as unknown as Manifest); return c; });
export default withDialQuery;
