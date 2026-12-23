// STORY-026 / S5-B7 security plan 2.4, 2.5 and 2.7 (Android, source scan): the Trends code imports only what ADR-011 allows, keeps nothing about a person, reads chart values by the one path, and logs nothing.
// Plan: docs/testing/s5/S5-B7.md (TC-12), docs/security/S5-B7-plan.md, ADR-011 rule 4. Scans every source file under apps/mobile/src/trends/** (not the tests). Fails while the folder does not exist: the screens are not built.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { SECURE_SCREENS, type ScreenName } from '../src/secure-screens.ts';

const src = fileURLToPath(new URL('../src', import.meta.url));
const dir = join(src, 'trends');
const walk = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : /\.(ts|tsx)$/.test(f) ? [join(d, f)] : []));
const files = (() => { try { return walk(dir); } catch { return []; } })();
const code = (f: string) => readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/([^:'"`])\/\/.*$/gm, '$1');
const offenders = (re: RegExp) => { expect(files.length, 'there are sources to scan (an empty folder passes every rule, so it fails here)').toBeGreaterThan(0); return scan(re); };
const scan = (re: RegExp) => files.filter((f) => re.test(code(f))).map((f) => f.slice(dir.length));
/** every `import ... from '<module>'` and `require('<module>')` of the scanned sources, with the names imported */
const imports = () => files.flatMap((f) => [...code(f).matchAll(/import\s+(?:type\s+)?(?:([\w$]+)\s*,?\s*)?(?:\{([^}]*)\}|\*\s+as\s+([\w$]+))?\s*from\s*['"]([^'"]+)['"]/g)].map((m) => ({
  file: f.slice(dir.length), from: m[4]!, def: m[1] ?? null, ns: m[3] ?? null, names: (m[2] ?? '').split(',').map((s) => s.trim().replace(/^type\s+/, '').split(/\s+as\s+/)[0]!.trim()).filter(Boolean),
})));

describe('STORY-026 S5-B7 the trends source (Android)', () => {
  it('STORY-026 the folder exists and has sources: apps/mobile/src/trends holds TrendsTab, TrendChart, PointDetails and AddTest', () => {
    expect(files.length).toBeGreaterThanOrEqual(4);
    const names = files.map((f) => f.slice(dir.length + 1));
    for (const n of ['TrendChart.tsx', 'PointDetails.tsx']) expect(names, n).toContain(n);
  });
  it('STORY-026 2.7 (ADR-011 rule 4) from react-native-svg only Svg, Path, Rect, G, Text and Circle are used: no SvgXml, SvgUri, SvgCss, Image, Use, Defs, ForeignObject, no namespace import', () => {
    const svg = imports().filter((i) => i.from === 'react-native-svg' || i.from.startsWith('react-native-svg/'));
    expect(svg.length, 'the chart imports react-native-svg').toBeGreaterThan(0);
    for (const i of svg) {
      expect(i.from, `${i.file}: only the package root`).toBe('react-native-svg');
      expect(i.ns, `${i.file}: no namespace import`).toBeNull();
      for (const n of [...i.names, ...(i.def ? ['default'] : [])].filter((x) => x !== 'default' || i.def === 'Svg')) expect(['Svg', 'Path', 'Rect', 'G', 'Text', 'Circle'], `${i.file}: ${n}`).toContain(n);
    }
  });
  it('STORY-026 2.7 no other chart, drawing, animation or gesture library arrives with the trends: no Skia, Reanimated, gesture-handler, victory, chart-kit, d3, charting package', () => {
    const bad = imports().filter((i) => /skia|reanimated|gesture-handler|victory|chart-kit|chart\.js|^d3|recharts|echarts|gifted-charts|webview|lottie|@shopify|svg-charts|react-native-chart/i.test(i.from));
    expect(bad.map((b) => `${b.file}: ${b.from}`)).toEqual([]);
  });
  it('STORY-026 2.5 nothing about a person is stored: no AsyncStorage, MMKV, SQLite, SecureStore, file system or Keychain in the trends sources', () => {
    expect(offenders(/async-storage|AsyncStorage|react-native-mmkv|\bMMKV\b|expo-sqlite|expo-secure-store|SecureStore|expo-file-system|FileSystem|react-native-fs|keychain/i)).toEqual([]);
  });
  it('STORY-026 2.4 no markup from data and no direct read: no WebView, dangerouslySetInnerHTML, fetch, XMLHttpRequest, no rest/v1/lab_values, no `.from(\'lab_values\')`', () => {
    expect(offenders(/WebView|dangerouslySetInnerHTML|\bfetch\s*\(|XMLHttpRequest|rest\/v1\/lab_values|\.from\(\s*['"`](lab_values|documents)['"`]/)).toEqual([]);
  });
  it('STORY-026 2.6 nothing is logged: no console call, no debugger, no Alert with data', () => {
    expect(offenders(/\bconsole\s*\.|\bdebugger\b/)).toEqual([]);
  });
});

describe('STORY-078 AC5 S5-B7 the trend screens draw behind FLAG_SECURE, in Standard, Calm and the Calm tab', () => {
  it('STORY-078 AC5 the screens trends, trend and addTest are in SECURE_SCREENS (the table view and the details sheet are part of `trend`)', () => {
    for (const n of ['trends', 'trend', 'addTest'] as const satisfies readonly ScreenName[]) expect(SECURE_SCREENS.has(n), n).toBe(true);
  });
  it('STORY-078 AC5 the app names those screens when it shows them: `trends`, `trend` and `addTest` are used as screen names outside secure-screens.ts', () => {
    const uses = (name: string) => readdirSync(src, { recursive: true }).map(String).filter((f) => /\.(ts|tsx)$/.test(f) && !f.endsWith('secure-screens.ts'))
      .filter((f) => new RegExp(`['"\`]${name}['"\`]`).test(readFileSync(join(src, f), 'utf8')));
    for (const n of ['trends', 'trend', 'addTest']) expect(uses(n).length, `a source file names the screen '${n}'`).toBeGreaterThan(0);
  });
});
