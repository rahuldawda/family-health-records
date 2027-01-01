// STORY-001: the phone's text size changes while the app is open. Android must not make the screen anew (an upload in progress and typed words would be lost), and JavaScript must hear of the new size
// (STORY-073 AC3 and the other large-text rules read it). What happens on a phone is checked by the STORY-001-text-size flows; here: the manifest entry, the module, and what both rely on in the installed Expo and React Native.
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { XML } from 'expo/config-plugins';
import { describe, expect, it } from 'vitest';
import config from '../app.config.ts';
import withFontScale, { addFontScale } from '../plugins/with-font-scale.ts';

const root = join(import.meta.dirname, '..');
const require = createRequire(import.meta.url);
const inPackage = (name: string, path: string) => join(dirname(require.resolve(`${name}/package.json`)), path);
const reactNative = (path: string) => readFileSync(inPackage('react-native', `ReactAndroid/src/main/java/com/facebook/react/${path}`), 'utf8');

type Parsed = Parameters<typeof addFontScale>[0];
const template = async () => (await XML.parseXMLAsync(execFileSync('tar', ['-xzOf', inPackage('expo', 'template.tgz'), 'package/android/app/src/main/AndroidManifest.xml'], { encoding: 'utf8' }))) as unknown as Parsed;
const changesOf = (m: Parsed) => m.manifest.application![0]!.activity!.find((a) => a.$['android:name'] === '.MainActivity')!.$['android:configChanges']!.split('|');

describe('STORY-001 the text size changes while the app is open', () => {
  it('STORY-001 the plugin adds fontScale to MainActivity of the real Expo template, keeps the rest, and adds it once', async () => {
    const m = await template();
    const before = changesOf(m);
    expect(before).not.toContain('fontScale'); // when Expo adds it, the plugin can go
    expect(changesOf(addFontScale(m))).toEqual([...before, 'fontScale']);
    expect(changesOf(addFontScale(m))).toEqual([...before, 'fontScale']);
  });

  it('STORY-001 display size (density) is not in the list: React Native does not redraw what it measured in pixels', async () => {
    expect(changesOf(addFontScale(await template()))).not.toContain('density');
  });

  it('STORY-001 a manifest without MainActivity or its configChanges stops the build, and another activity is left alone', () => {
    const activity = (name: string, changes?: string) => ({ $: { 'android:name': name, ...(changes ? { 'android:configChanges': changes } : {}) } });
    const other = activity('.Other', 'uiMode');
    expect(() => addFontScale({ manifest: { application: [{ activity: [other] }] } })).toThrow(/with-font-scale/);
    expect(() => addFontScale({ manifest: { application: [{ activity: [activity('.MainActivity')] }] } })).toThrow(/with-font-scale/);
    addFontScale({ manifest: { application: [{ activity: [other, activity('.MainActivity', 'uiMode')] }] } });
    expect(other.$['android:configChanges']).toBe('uiMode');
  });

  it('STORY-001 the app is built with the plugin', () => {
    expect(config.plugins as unknown[]).toContain(withFontScale);
  });

  it('STORY-001 STORY-073 AC3 the module asks only DeviceInfo to read again, for as long as the JavaScript of the app lives', () => {
    const kt = readFileSync(join(root, 'modules/fhr-font-scale/android/src/main/java/dev/fhr/fontscale/FhrFontScaleModule.kt'), 'utf8');
    expect(kt).toContain('(react?.getNativeModule("DeviceInfo") as? LifecycleEventListener)?.onHostResume()');
    expect(kt).toMatch(/OnCreate \{[^}]*registerComponentCallbacks\(callbacks\)/);
    expect(kt).toMatch(/OnDestroy \{[^}]*unregisterComponentCallbacks\(callbacks\)/);
    // never a resume of the whole app: the app lock listens to that
    expect(kt).not.toMatch(/reactHost|ReactInstanceManager|moveToOnHostResume/);
    expect(JSON.parse(readFileSync(join(root, 'modules/fhr-font-scale/expo-module.config.json'), 'utf8'))).toEqual({ platforms: ['android'], android: { modules: ['dev.fhr.fontscale.FhrFontScaleModule'] } });
  });

  // An update of React Native can change any of these without a word; the module would then do nothing.
  it('STORY-001 STORY-073 AC3 the installed React Native still works the way the module needs', () => {
    const info = reactNative('modules/deviceinfo/DeviceInfoModule.kt');
    expect(info).toMatch(/class DeviceInfoModule\([^)]*\) :\s*NativeDeviceInfoSpec\(reactContext\), LifecycleEventListener/);
    expect(info).toMatch(/override fun onHostResume\(\) \{[\s\S]*?newFontScale != fontScale\) \{\s*fontScale = newFontScale\s*emitUpdateDimensionsEvent\(\)/);
    const spec = readFileSync(inPackage('react-native', 'src/private/specs_DEPRECATED/modules/NativeDeviceInfo.js'), 'utf8');
    expect(spec).toContain("'DeviceInfo'");
    expect(reactNative('internal/featureflags/ReactNativeFeatureFlagsDefaults.kt')).toContain('enableFontScaleChangesUpdatingLayout(): Boolean = true');
    const host = /override fun onConfigurationChanged\(context: Context\) \{[\s\S]*?\n {2}\}/.exec(reactNative('runtime/ReactHostImpl.kt'))?.[0] ?? '';
    expect(host).toContain('surface.view?.requestLayout()');
  });

  it('STORY-001 the installed Expo still passes the change on to React Native', () => {
    const wrapper = readFileSync(inPackage('expo', 'android/src/main/java/expo/modules/ReactActivityDelegateWrapper.kt'), 'utf8');
    expect(wrapper).toMatch(/override fun onConfigurationChanged\(newConfig: Configuration\) \{[\s\S]*?delegate\.onConfigurationChanged\(newConfig\)/);
  });

  // React Native sets a changed style without clearing the size Yoga worked out from `flex` or `flexBasis` (computedFlexBasis), so that size stays until the element is drawn anew. `width` and `height` are read each time.
  // Seen on the emulator on 1 Jan 2027: back at the normal text size the four tabs kept half the screen each, so two of them stood off the screen.
  it('STORY-073 AC3 no flex or flexBasis depends on the text size in an element that stays', () => {
    const src = join(root, 'src');
    const files = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.tsx'));
    expect(files.length).toBeGreaterThan(50);
    // a flex or flexBasis chosen by a condition or worked out from the text size; `flex: 1` beside `display: 'none'` is another matter (nothing is measured while it is hidden)
    const chosen = /flexBasis: [^,}]*(\?|fontScale)|\? \{[^{}]*\bflex(Basis)?: [^{}]*\}|: \{ flex(Basis)?: [^{}]*\}[^,;]/;
    const found = files.flatMap((f) => readFileSync(join(src, f), 'utf8').split('\n').filter((l) => chosen.test(l) && !l.includes("display: 'none'")).map((l) => `${f}: ${l.trim()}`)).sort();
    expect(found).toHaveLength(3);
    expect(found[0]).toContain('AppearanceChoice.tsx: <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 120 * fontScale }}>'); // the one child of its row that grows and shrinks: Yoga starts it from 0 each time
    expect(found[1]).toContain('kit.tsx: <Text testID={testID} accessibilityLiveRegion="polite"'); // a note with or without Undo, whatever the text size
    expect(found[2]).toContain("kit.tsx: style={{ ...(twoRows ? { width: '50%' } : { flex: 1 })"); // the tab bar, which its key draws anew
    expect(readFileSync(join(src, 'kit.tsx'), 'utf8')).toContain("<View key={twoRows ? 'two-rows' : 'one-row'} accessibilityRole=\"tablist\"");
  });
});
