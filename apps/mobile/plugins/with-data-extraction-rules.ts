// S5-B3, security R3 (ADR-006 item 7, SR-12): the saved emergency cards must not leave the phone through backup or device transfer. `allowBackup: false` is not enough on Android 12 and later on some makers' devices
// (it does not stop device-to-device transfer), so the app points `android:dataExtractionRules` at its own file that EXCLUDES everything in all three sections: cloud backup, device transfer and cross-platform transfer.
// This is our own plugin on purpose: expo-secure-store's plugin writes rules that INCLUDE shared preferences. The database also lives in getNoBackupFilesDir() (always excluded), so the two together cover it.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { AndroidConfig, withAndroidManifest, withDangerousMod, type ConfigPlugin } from 'expo/config-plugins';

export const DATA_EXTRACTION_RULES_FILE = 'data_extraction_rules';

const DOMAINS = ['root', 'file', 'database', 'sharedpref', 'external', 'device_root', 'device_file', 'device_database', 'device_sharedpref'] as const;
const SECTIONS = ['cloud-backup', 'device-transfer', 'cross-platform-transfer'] as const;

export function dataExtractionRulesXml(): string {
  const exclusions = DOMAINS.map((d) => `    <exclude domain="${d}" path="." />`).join('\n');
  // <cross-platform-transfer> has one required attribute, `platform`, and its only documented value is "ios" (https://developer.android.com/identity/data/autobackup, section "Configure Cross-Platform Transfers", read 22 Dec 2026).
  // Android lint (FullBackupContent) fails the release build without it. The section only excludes, so it needs no <platform-specific-params> (those name an iOS app that we do not have).
  const sections = SECTIONS.map((s) => `  <${s}${s === 'cross-platform-transfer' ? ' platform="ios"' : ''}>\n${exclusions}\n  </${s}>`).join('\n');
  return `<?xml version="1.0" encoding="utf-8"?>\n<data-extraction-rules>\n${sections}\n</data-extraction-rules>\n`;
}

type Manifest = { manifest: { application?: { $: Record<string, string> }[] } };

/** A pure function over the parsed AndroidManifest: the application points at the rules file. Doing it twice changes nothing more. */
export function setDataExtractionRules<T extends Manifest>(m: T): T {
  const app = m.manifest.application?.[0];
  if (app) app.$['android:dataExtractionRules'] = `@xml/${DATA_EXTRACTION_RULES_FILE}`;
  return m;
}

const withDataExtractionRules: ConfigPlugin = (config) => {
  config = withDangerousMod(config, ['android', (c) => {
    const dir = join(c.modRequest.platformProjectRoot, 'app/src/main/res/xml');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, `${DATA_EXTRACTION_RULES_FILE}.xml`), dataExtractionRulesXml());
    return c;
  }]);
  return withAndroidManifest(config, (c) => {
    AndroidConfig.Manifest.getMainApplicationOrThrow(c.modResults);
    setDataExtractionRules(c.modResults as unknown as Manifest);
    return c;
  });
};
export default withDataExtractionRules;
