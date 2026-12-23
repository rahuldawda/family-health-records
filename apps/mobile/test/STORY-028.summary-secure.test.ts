// STORY-028 / S5-B8 (mobile, source scan): Home is already a SECURE_SCREENS member and the summary adds no screen outside it; the summary folder keeps nothing, logs nothing and reads no table directly.
// Plan: docs/testing/s5/S5-B8.md (SC-18). Fails when apps/mobile/src/summary does not exist yet.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { SECURE_SCREENS } from '../src/secure-screens.ts';

const dir = fileURLToPath(new URL('../src/summary', import.meta.url));
const walk = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : /\.(ts|tsx)$/.test(f) ? [join(d, f)] : []));
const files = (() => { try { return walk(dir); } catch { return []; } })();
const code = (f: string) => readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/([^:'"`])\/\/.*$/gm, '$1');
const offenders = (re: RegExp) => { expect(files.length, 'there are sources to scan (an empty folder passes every rule, so it fails here)').toBeGreaterThan(0); return files.filter((f) => re.test(code(f))).map((f) => f.slice(dir.length)); };

describe('STORY-028 S5-B8 the summary on Android is secure and keeps nothing', () => {
  it('STORY-028 Home (where the summary is drawn) and the screens it opens (trends, trend) are SECURE_SCREENS members, so the summary is drawn behind FLAG_SECURE', () => {
    for (const n of ['home', 'trends', 'trend'] as const) expect(SECURE_SCREENS.has(n), n).toBe(true);
  });
  it('STORY-028 the summary adds no screen of its own: no ScreenName is declared or entered under apps/mobile/src/summary', () => {
    expect(offenders(/enterSecure|createScreenSecurity|FLAG_SECURE|setSecure\(/)).toEqual([]);
  });
  it('STORY-028 no storage of its own: no AsyncStorage, SecureStore, MMKV, SQLite, file system or cache (nothing of a person is kept by the summary)', () => {
    expect(offenders(/AsyncStorage|SecureStore|react-native-mmkv|expo-sqlite|expo-file-system|FileSystem\.|localStorage|sessionStorage|openDatabase/)).toEqual([]);
  });
  it('STORY-028 no network of its own and no direct table read: no fetch, no rest/v1/lab_values, no rest/v1/documents', () => {
    expect(offenders(/\bfetch\s*\(|XMLHttpRequest|WebSocket|rest\/v1\/(lab_values|documents)/)).toEqual([]);
  });
  it('STORY-028 nothing is logged and no analytics or crash library is imported', () => {
    expect(offenders(/\bconsole\s*\.|\bdebugger\b|from\s+['"](@sentry[^'"]*|posthog[^'"]*|mixpanel[^'"]*|amplitude[^'"]*|expo-firebase[^'"]*|@react-native-firebase[^'"]*)['"]/)).toEqual([]);
  });
  it('STORY-028 no hard-coded English of the contract in a screen (every sentence comes from the catalogue)', () => {
    expect(offenders(/['"`>](Out of range|Latest results|First result|None out of range|No High or Low in the latest results\.|Loading results\.\.\.|Needs a connection|No reports yet)['"`<]/)).toEqual([]);
  });
  it('STORY-028 HomeScreen.tsx draws the slot bare, once, and imports nothing from the summary folder', () => {
    const home = readFileSync(fileURLToPath(new URL('../src/HomeScreen.tsx', import.meta.url)), 'utf8');
    expect(home.match(/<SummarySlot\s*\/>/g)).toHaveLength(1);
    expect(home).not.toMatch(/from\s+['"]\.\/summary\//);
  });
});
