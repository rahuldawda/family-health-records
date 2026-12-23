// STORY-026 / S5-B7 ADR-011 (dependency pin, node test): the chart arrives with exactly one new dependency, react-native-svg at the exact version Expo 58 bundles, in the Android app only.
// Plan: docs/testing/s5/S5-B7.md (TC-12). Reads package.json and pnpm-lock.yaml; no network. `chore/s5-deps-chart` adds the pin (PR #99 or its successor); this PR must not add anything else for the chart:
// no Skia, Reanimated, gesture-handler, victory, d3, chart.js or similar, in any app or package.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const read = (rel: string) => readFileSync(fileURLToPath(new URL(`../../../${rel}`, import.meta.url)), 'utf8');
const pkg = (rel: string) => JSON.parse(read(rel)) as { dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
const FORBIDDEN = /skia|reanimated|gesture-handler|victory|chart-kit|chart\.js|^d3($|-)|recharts|echarts|plotly|highcharts|nivo|visx|apexcharts|uplot|gifted-charts|lottie/;
const PACKAGES = ['apps/mobile', 'apps/web', 'packages/core', 'packages/ui', 'packages/i18n'];

describe('STORY-026 ADR-011 the chart dependency', () => {
  it('STORY-026 react-native-svg is in apps/mobile at exactly 15.16.0 (no caret, no tilde, no range)', () => {
    expect(pkg('apps/mobile/package.json').dependencies?.['react-native-svg']).toBe('15.16.0');
  });
  it('STORY-026 the lockfile resolves react-native-svg to 15.16.0 and no other version', () => {
    const lock = read('pnpm-lock.yaml');
    const versions = [...new Set([...lock.matchAll(/react-native-svg@(\d+\.\d+\.\d+)/g)].map((m) => m[1]))];
    expect(versions).toEqual(['15.16.0']);
  });
  it('STORY-026 react-native-svg is not in the web app or in a shared package (the web draws plain DOM svg)', () => {
    for (const p of PACKAGES.filter((x) => x !== 'apps/mobile')) {
      const j = pkg(`${p}/package.json`);
      expect(Object.keys({ ...j.dependencies, ...j.devDependencies }), p).not.toContain('react-native-svg');
    }
  });
  it('STORY-026 no other chart, drawing, animation or gesture package is a dependency of any app or package', () => {
    for (const p of PACKAGES) {
      const j = pkg(`${p}/package.json`);
      const bad = Object.keys({ ...j.dependencies, ...j.devDependencies }).filter((n) => FORBIDDEN.test(n.replace(/^@[^/]+\//, '')) || FORBIDDEN.test(n));
      expect(bad, p).toEqual([]);
    }
  });
});
