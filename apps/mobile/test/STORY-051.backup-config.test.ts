// STORY-051 and security R1.1, R3, R7.3 (S5-B3, Android): the build keeps the saved cards out of every backup and device transfer, uses SQLCipher, and cannot place a call itself. Config only, no device.
// Code under test: apps/mobile/app.config.ts, and apps/mobile/plugins/with-data-extraction-rules.ts exporting
//   DATA_EXTRACTION_RULES_FILE = 'data_extraction_rules'      dataExtractionRulesXml(): string       setDataExtractionRules(manifest): manifest   (a pure function over the parsed AndroidManifest; the default export is the config plugin that applies it and writes res/xml/<file>.xml)
// The XML excludes, in each of <cloud-backup>, <device-transfer> and <cross-platform-transfer>, every one of the domains root, file, database, sharedpref, external, device_root, device_file, device_database,
// device_sharedpref, with path ".", and includes nothing. expo-sqlite is added with { useSQLCipher: true } (its exact version is pinned by the chore PR that installs it; the lockfile and the PR text carry it).
// Contract: docs/testing/s5/S5-B3.md.
import { describe, expect, it } from 'vitest';
import config from '../app.config.ts';
import withDataExtractionRules, { DATA_EXTRACTION_RULES_FILE, dataExtractionRulesXml, setDataExtractionRules } from '../plugins/with-data-extraction-rules.ts';

const plugins = (config.plugins ?? []) as unknown[];
const DOMAINS = ['root', 'file', 'database', 'sharedpref', 'external', 'device_root', 'device_file', 'device_database', 'device_sharedpref'];

describe('STORY-051 R1.1 the build compiles SQLCipher', () => {
  it('STORY-051 R1.1 expo-sqlite is a plugin with useSQLCipher: true (plain SQLite would ignore PRAGMA key)', () => {
    const entry = plugins.find((p) => Array.isArray(p) && p[0] === 'expo-sqlite') as [string, Record<string, unknown>] | undefined;
    expect(entry, 'expo-sqlite in plugins').toBeDefined(); expect(entry![1]).toMatchObject({ useSQLCipher: true });
  });
});

describe('STORY-051 R3 nothing leaves through backup or device transfer', () => {
  it('STORY-051 R3.1 allowBackup stays false', () => { expect(config.android?.allowBackup).toBe(false); });
  it('STORY-051 R3.2 our own plugin is in the list (not the expo-secure-store plugin, whose rules include shared preferences)', () => {
    expect(plugins).toContain(withDataExtractionRules);
    expect(plugins.some((p) => p === 'expo-secure-store' || (Array.isArray(p) && p[0] === 'expo-secure-store' && p[1]?.configureAndroidBackup !== false))).toBe(false);
  });
  it('STORY-051 R3.2 the rules file excludes every domain, with path ".", in each of the three sections, and includes nothing', () => {
    const xml = dataExtractionRulesXml();
    expect(xml).not.toMatch(/<include\b/);
    for (const section of ['cloud-backup', 'device-transfer', 'cross-platform-transfer']) {
      const m = new RegExp(`<${section}\\b[^>]*>([\\s\\S]*?)</${section}>`).exec(xml); expect(m, section).not.toBeNull();
      const ex = [...m![1]!.matchAll(/<exclude\b([^>]*?)\/?>/g)].map((e) => ({ domain: /domain="([^"]+)"/.exec(e[1]!)?.[1], path: /path="([^"]*)"/.exec(e[1]!)?.[1] }));
      expect(ex.map((e) => e.domain).sort(), section).toEqual([...DOMAINS].sort()); for (const e of ex) expect(e.path, `${section} ${e.domain}`).toBe('.');
    }
    expect([...xml.matchAll(/<(cloud-backup|device-transfer|cross-platform-transfer)\b/g)]).toHaveLength(3);
    expect(xml).toMatch(/<data-extraction-rules\b/);
  });
  it('STORY-051 R3.2 the manifest points the application at the rules file and keeps allowBackup false', () => {
    const m = { manifest: { application: [{ $: { 'android:allowBackup': 'false', 'android:name': '.MainApplication' } }] } };
    const out = setDataExtractionRules(m as never) as unknown as typeof m; const a = out.manifest.application[0]!.$ as Record<string, string>;
    expect(a['android:dataExtractionRules']).toBe(`@xml/${DATA_EXTRACTION_RULES_FILE}`); expect(a['android:allowBackup']).toBe('false'); expect(a['android:name']).toBe('.MainApplication');
  });
  it('STORY-051 R3.2 doing it twice changes nothing more', () => {
    const m = { manifest: { application: [{ $: { 'android:allowBackup': 'false' } }] } }; const once = JSON.stringify(setDataExtractionRules(m as never));
    expect(JSON.stringify(setDataExtractionRules(JSON.parse(once)))).toBe(once);
  });
});

describe('STORY-051 R7.3 the app cannot place a call: it opens the dialler only', () => {
  it('STORY-051 R7.3 CALL_PHONE is not requested, and is blocked against a library that would merge it', () => {
    expect(config.android?.permissions ?? []).not.toContain('android.permission.CALL_PHONE'); expect(config.android?.blockedPermissions ?? []).toContain('android.permission.CALL_PHONE');
  });
});
