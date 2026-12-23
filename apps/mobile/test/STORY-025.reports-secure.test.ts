// STORY-025 / STORY-057 / STORY-071 (S5-B9, Android privacy): the Reports tab and the report screen draw behind FLAG_SECURE, nothing in apps/mobile/src/reports/** can hand a file to another app (Android shows no
// "Open file" until S5-B10), and the source holds no storage, console or health text in a URL. Plan: docs/testing/s5/S5-B9.md (RC-13, RC-19). A source scan: no device.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SECURE_SCREENS } from '../src/secure-screens.ts';

const DIR = join(import.meta.dirname, '../src/reports');
const files = (d: string): string[] => (existsSync(d) ? readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? files(join(d, f)) : /\.(ts|tsx)$/.test(f) ? [join(d, f)] : [])) : []);
const src = () => files(DIR).map((f) => ({ f, s: readFileSync(f, 'utf8') }));
const code = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

describe('STORY-078 AC5 the Reports screens are secure (S5-B9)', () => {
  it('STORY-025 AC-4 "reports", "report" and Activity are secure screens', () => {
    for (const n of ['reports', 'report', 'activity'] as const) expect(SECURE_SCREENS.has(n), n).toBe(true);
  });
  it('STORY-025 AC-4 the app root shows the secure screen name for the list and for a report, so FLAG_SECURE is on for both', () => {
    const root = code(readFileSync(join(import.meta.dirname, '../src/AppRoot.tsx'), 'utf8'));
    expect(root).toMatch(/screen === 'reports'/);
    expect(root).toMatch(/screen === 'report'/);
    expect(root).toMatch(/security\.show\(effective\)/);
  });
});

describe('STORY-057 AC-6 Android hands no file to another app until S5-B10', () => {
  it('STORY-057 AC-6 apps/mobile/src/reports exists with the list and the report screen', () => {
    const names = files(DIR).map((f) => f.split('/').pop());
    expect(names).toEqual(expect.arrayContaining(['ReportsTab.tsx', 'ReportScreen.tsx']));
  });
  it('STORY-057 AC-6 no sign-download, Linking, Share, expo-sharing, expo-file-system, expo-intent-launcher or WebView in the reports source', () => {
    for (const { f, s } of src()) expect(code(s), f).not.toMatch(/sign-download|\bLinking\b|\bShare\b|expo-sharing|expo-file-system|expo-intent-launcher|react-native-webview|\bWebView\b|openURL/);
  });
  it('STORY-057 AC-6 the open-file ids are not in the reports source at all', () => {
    for (const { f, s } of src()) expect(code(s), f).not.toMatch(/report-open\b|report-open-|reportOpen/);
  });
});

describe('STORY-025 AC-4 nothing leaks from the Reports source', () => {
  it('STORY-025 AC-4 no storage, no console, no debugger', () => {
    for (const { f, s } of src()) expect(code(s), f).not.toMatch(/AsyncStorage|SecureStore|MMKV|localStorage|\bconsole\.|\bdebugger\b/);
  });
  it('STORY-025 AC-4 no health text in a read URL, no hash or object key read', () => {
    for (const { f, s } of src()) {
      expect(code(s), f).not.toMatch(/ilike|[?&](lab|doctor|lab_or_hospital)=/);
      expect(code(s), f).not.toMatch(/\b(sha256|source_sha256|object_key|raw_text|value_original)\b/);
    }
  });
});
