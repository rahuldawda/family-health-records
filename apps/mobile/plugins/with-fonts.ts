// STORY-132 AC9: the app's own fonts go into the APK as assets/fonts/<family>.ttf, where React Native looks for a family by its file name (ReactFontManager, React Native 0.88). No package and no network needed.
import { copyFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { withDangerousMod, type ConfigPlugin } from 'expo/config-plugins';
import { fontFamily } from '@fhr/ui';

export const FONT_FILES = Object.values(fontFamily.android).map((f) => `${f}.ttf`);

const withFonts: ConfigPlugin = (config) => withDangerousMod(config, ['android', (c) => {
  const to = join(c.modRequest.platformProjectRoot, 'app/src/main/assets/fonts');
  mkdirSync(to, { recursive: true });
  for (const f of FONT_FILES) copyFileSync(join(c.modRequest.projectRoot, 'assets/fonts', f), join(to, f));
  return c;
}]);
export default withFonts;
