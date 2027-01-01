// STORY-001: a change of the phone's text size while the app is open must not close and re-open the screen: that drops an upload in progress and the words typed in a form. `fontScale` in the
// activity's configChanges makes Android call onConfigurationChanged instead; React Native 0.88 then lays its surfaces out again (ReactHostImpl.onConfigurationChanged), and modules/fhr-font-scale tells JavaScript.
// `density` (display size) is left out on purpose: React Native turns dp into pixels when a style is set (border widths, for example) and does not do it again for a new density, so there the screen is still made anew.
import { withAndroidManifest, type ConfigPlugin } from 'expo/config-plugins';

type Activity = { $: Record<string, string> };
type Manifest = { manifest: { application?: { activity?: Activity[] }[] } };
const KEY = 'android:configChanges';

/** Pure over the parsed AndroidManifest; doing it twice adds nothing more. An unknown template stops the build: without the entry an upload would be lost again, and nobody would be told. */
export function addFontScale<T extends Manifest>(m: T): T {
  const main = m.manifest.application?.flatMap((a) => a.activity ?? []).find((a) => a.$['android:name'] === '.MainActivity');
  if (!main?.$[KEY]) throw new Error('with-font-scale: .MainActivity with configChanges is not in the manifest; check the Expo template');
  const changes = main.$[KEY].split('|');
  if (!changes.includes('fontScale')) main.$[KEY] = [...changes, 'fontScale'].join('|');
  return m;
}

const withFontScale: ConfigPlugin = (config) => withAndroidManifest(config, (c) => { addFontScale(c.modResults as unknown as Manifest); return c; });
export default withFontScale;
