// STORY-102 AC15 (docs/design/appearance.md section 4, Android item 5): what the phone draws before JavaScript runs uses the saved colours.
//  - colour resources for every palette, light (values) and dark (values-night), and a fixed copy of each for a chosen Light or Dark;
//  - the start-up window of the manifest theme is the page colour, following the phone;
//  - MainActivity reads the stored choice and sets the window background to that palette's surface, in the chosen or the phone's mode;
//  - Android 12 and newer: it also names the splash theme for the next start (SplashScreen.setSplashScreenTheme, which the system keeps:
//    https://developer.android.com/reference/android/window/SplashScreen, read 23 Dec 2026), at start and again when the person leaves the app.
// UiModeManager.setApplicationNightMode is not used: no documented value of it hands a chosen mode back to the phone.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { withDangerousMod, withMainActivity, type ConfigPlugin } from 'expo/config-plugins';
import { defaultPalette, paletteNames, palettes } from '@fhr/ui';

const PALETTES = paletteNames;
const MODES = ['system', 'light', 'dark'] as const;
type Colours = Record<string, string>;

export function appearanceColorResources(): { values: Colours; valuesNight: Colours } {
  const of = (mode: 'light' | 'dark') => Object.fromEntries(PALETTES.map((p) => [`fhr_surface_${p}`, palettes[p][mode].surface]));
  return { values: of('light'), valuesNight: of('dark') };
}
/** A chosen Light or Dark must not follow the phone, so these have no night variant. */
const fixedColours = (): Colours => Object.fromEntries(PALETTES.flatMap((p) => (['light', 'dark'] as const).map((m) => [`fhr_fixed_${p}_${m}`, palettes[p][m].surface])));

const colourOf = (p: string, m: string) => (m === 'system' ? `fhr_surface_${p}` : `fhr_fixed_${p}_${m}`);
const xml = (body: string) => `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n${body}\n</resources>\n`;
const colourXml = (c: Colours) => xml(Object.entries(c).map(([name, value]) => `  <color name="${name}">${value}</color>`).join('\n'));
const styleXml = (splashAttribute: boolean) =>
  xml(PALETTES.flatMap((p) => MODES.map((m) => {
    const colour = `@color/${colourOf(p, m)}`;
    const extra = splashAttribute ? `\n    <item name="android:windowSplashScreenBackground">${colour}</item>` : '';
    return `  <style name="FhrSplash_${p}_${m}" parent="Theme.App.SplashScreen">\n    <item name="android:windowBackground">${colour}</item>${extra}\n  </style>`;
  })).join('\n'));

/** The resource files this plugin writes, by path under app/src/main/res. */
export function appearanceResourceFiles(): Record<string, string> {
  const { values, valuesNight } = appearanceColorResources();
  return {
    'values/fhr_appearance_colors.xml': colourXml({ ...values, ...fixedColours() }),
    'values-night/fhr_appearance_colors.xml': colourXml(valuesNight),
    'values/fhr_appearance_styles.xml': styleXml(false),
    'values-v31/fhr_appearance_styles.xml': styleXml(true),
  };
}

const each = (line: (p: string, m: string) => string) => PALETTES.flatMap((p) => MODES.map((m) => line(p, m))).join('\n');
const MARK = 'fhrApplyAppearance';
const METHODS = `  // STORY-102: the saved colours, before JavaScript runs (plugins/with-appearance.ts; file and key as in the fhr-appearance module).
  private fun ${MARK}() {
    val text = getSharedPreferences("fhr_appearance", MODE_PRIVATE).getString("value", null)
    val saved = try { org.json.JSONObject(text ?: "{}") } catch (e: org.json.JSONException) { org.json.JSONObject() }
    val stored = saved.optString("palette")
    val palette = if (stored in listOf(${PALETTES.map((p) => `"${p}"`).join(', ')})) stored else "${defaultPalette}"
    val mode = when (saved.optString("mode")) { "light" -> "light"; "dark" -> "dark"; else -> "system" }
    val choice = palette + "_" + mode
    val colour = when (choice) {
${each((p, m) => `      "${p}_${m}" -> R.color.${colourOf(p, m)}`)}
      else -> R.color.fhr_surface_${defaultPalette}
    }
    window.setBackgroundDrawable(android.graphics.drawable.ColorDrawable(resources.getColor(colour, theme)))
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      splashScreen.setSplashScreenTheme(when (choice) {
${each((p, m) => `        "${p}_${m}" -> R.style.FhrSplash_${p}_${m}`)}
        else -> R.style.FhrSplash_${defaultPalette}_system
      })
    }
  }

  override fun onStop() {
    ${MARK}()
    super.onStop()
  }

`;

/** Pure: the template's MainActivity with the start-up colours added. Running it twice adds nothing more; an unknown template stops the build. */
export function addAppearanceToMainActivity(source: string): string {
  if (source.includes(MARK)) return source;
  const create = /^([ \t]*)super\.onCreate\(null\)/m;
  const anchor = /^([ \t]*\/\*\*\s*\n[ \t]*\* Returns the name of the main component|[ \t]*override fun getMainComponentName)/m;
  if (!create.test(source) || !anchor.test(source)) throw new Error('with-appearance: MainActivity.kt is not as expected; check the Expo template');
  return source.replace(create, `$1${MARK}()\n$1super.onCreate(null)`).replace(anchor, (m) => `${METHODS}${m}`);
}

/** The manifest's start-up theme draws the page colour instead of the template's drawable. */
export function setStartWindow(stylesXml: string): string {
  const item = /(<style name="Theme\.App\.SplashScreen"[^>]*>[\s\S]*?<item name="android:windowBackground">)[^<]*(<\/item>)/;
  if (!item.test(stylesXml)) throw new Error('with-appearance: the splash screen theme is not as expected; check the Expo template');
  return stylesXml.replace(item, `$1@color/fhr_surface_${defaultPalette}$2`);
}

const withAppearance: ConfigPlugin = (config) => {
  config = withDangerousMod(config, ['android', (c) => {
    const res = join(c.modRequest.platformProjectRoot, 'app/src/main/res');
    for (const [file, content] of Object.entries(appearanceResourceFiles())) {
      mkdirSync(join(res, file, '..'), { recursive: true });
      writeFileSync(join(res, file), content);
    }
    const styles = join(res, 'values/styles.xml');
    writeFileSync(styles, setStartWindow(readFileSync(styles, 'utf8')));
    return c;
  }]);
  return withMainActivity(config, (c) => {
    c.modResults.contents = addAppearanceToMainActivity(c.modResults.contents);
    return c;
  });
};
export default withAppearance;
