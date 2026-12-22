#!/usr/bin/env node
// Amendment to three PROTECTED S5-B6 tests, qa-lead, 21 Dec 2026, for the team lead to apply (fast path). Team lead decisions and review findings; the qa-lead's writing it is the qa-lead's approval.
//  1. packages/core/test/STORY-027.multi-series.test.ts AC-5: design's High finding makes point shapes status-only, so a series differs from every other by LINE PATTERN as well as colour (STORY-027 AC-5 as
//     written: "line pattern or point shape as well as colour"). The shape check is dropped. It stays strong: the patterns of the series up to the limit are pairwise different, the colours are pairwise
//     different, and the limit can never exceed the number of distinct patterns (four: solid, dashed, dotted, dash-dot), so the limit and the patterns cannot drift apart.
//  2. packages/core/test/STORY-026.range-status.test.ts: clinical's Low. A flag the app does not know no longer forces "no range": it falls back to the printed range when one is printed, otherwise "no range";
//     the unknown flag is still reported once as a registered code that holds neither the flag nor the value. HH and LL are high and low, N lets the range decide (new cases).
//  3. packages/ui/test/STORY-074.range-status.test.ts AC4 (design's L3): more contrast pairs: icon and word on surfaceContainer too, and the chips' onContainer on container at least 8.5:1, in light and dark.
//
//   node docs/testing/s5-protected-amendments/amend-b6-series-style-and-unknown-flag.mjs --check
//   node docs/testing/s5-protected-amendments/amend-b6-series-style-and-unknown-flag.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');

const S27 = 'packages/core/test/STORY-027.multi-series.test.ts';
const S26 = 'packages/core/test/STORY-026.range-status.test.ts';
const S74 = 'packages/ui/test/STORY-074.range-status.test.ts';

const edits = [
  { file: S27, old: "//     seriesStyle(index: number): { pattern: string; shape: string; colorRole: string }   differs in pattern AND shape between any two indexes below chartConfig.maxSeries (not colour alone)",
    new: "//     seriesStyle(index: number): { pattern: string; colorRole: string }   differs in line pattern AND in colour between any two indexes below chartConfig.maxSeries (point shapes are status-only: design, 21 Dec 2026)" },
  { file: S27, old: `  it('STORY-027 AC-5 for every index below the maximum the style differs from every other in pattern and in shape', () => {
    const styles = Array.from({ length: chartConfig.maxSeries }, (_, i) => seriesStyle(i));
    for (let i = 0; i < styles.length; i++) for (let j = i + 1; j < styles.length; j++) {
      expect(styles[i]!.pattern, \`\${i} and \${j} share a pattern\`).not.toBe(styles[j]!.pattern);
      expect(styles[i]!.shape, \`\${i} and \${j} share a shape\`).not.toBe(styles[j]!.shape);
    }
  });
  it('STORY-027 AC-5 every series style also names a colour role (colour is added to the pattern and shape, not instead of them)', () => {`,
    new: `  it('STORY-027 AC-5 for every index below the maximum the style differs from every other in line pattern AND in colour', () => {
    const styles = Array.from({ length: chartConfig.maxSeries }, (_, i) => seriesStyle(i));
    for (let i = 0; i < styles.length; i++) for (let j = i + 1; j < styles.length; j++) {
      expect(styles[i]!.pattern, \`\${i} and \${j} share a pattern\`).not.toBe(styles[j]!.pattern);
      expect(styles[i]!.colorRole, \`\${i} and \${j} share a colour\`).not.toBe(styles[j]!.colorRole);
    }
  });
  it('STORY-027 AC-5 the series limit never exceeds the number of distinct line patterns, so no two series can share one', () => {
    const patterns = new Set(Array.from({ length: 16 }, (_, i) => seriesStyle(i).pattern));
    expect(chartConfig.maxSeries).toBeLessThanOrEqual(patterns.size);
    expect(new Set(Array.from({ length: chartConfig.maxSeries }, (_, i) => seriesStyle(i).pattern)).size).toBe(chartConfig.maxSeries);
  });
  it('STORY-027 AC-5 every series style also names a colour role (colour is added to the line pattern, not instead of it)', () => {` },

  { file: S26, old: "  it('STORY-074 a flag the app does not know gives no_range and reports exactly one registered code that holds neither the flag nor the value', () => {",
    new: "  it('STORY-074 a flag the app does not know reports exactly one registered code that holds neither the flag nor the value, and the printed range decides (no range when none is printed)', () => {" },
  { file: S26, old: `    const out = statusOf({ flag: 'CANARY-FLAG', value: 4242.5, refLow: 1, refHigh: 2 }, (c) => codes.push(c));
    expect(out).toBe('no_range');
    expect(codes).toHaveLength(1);`,
    new: `    const out = statusOf({ flag: 'CANARY-FLAG', value: 4242.5, refLow: 1, refHigh: 2 }, (c) => codes.push(c));
    expect(out).toBe('high');
    expect(statusOf({ flag: 'CANARY-FLAG', value: 1.5, refLow: 1, refHigh: 2 })).toBe('in_range');
    expect(statusOf({ flag: 'CANARY-FLAG', value: 0.5, refLow: 1, refHigh: 2 })).toBe('low');
    expect(statusOf({ flag: 'CANARY-FLAG', value: 4242.5, refLow: null, refHigh: null })).toBe('no_range');
    expect(codes).toHaveLength(1);` },
  { file: S26, old: "describe('STORY-026 no population range is ever consulted', () => {",
    new: `describe('STORY-026 the double flags and N', () => {
  it('STORY-026 HH is high and LL is low, whatever the range says; the case and the spaces of the printed flag do not matter', () => {
    expect(s('HH', 150, 100, 200)).toBe('high');
    expect(s('LL', 150, 100, 200)).toBe('low');
    expect(s(' h ', 150, 100, 200)).toBe('high');
    expect(s('ll', 150, 100, 200)).toBe('low');
  });
  it('STORY-026 N (normal) lets the printed range decide, and reports nothing', () => {
    const codes: string[] = [];
    expect(statusOf({ flag: 'N', value: 150, refLow: 100, refHigh: 200 }, (c) => codes.push(c))).toBe('in_range');
    expect(statusOf({ flag: 'N', value: 250, refLow: 100, refHigh: 200 }, (c) => codes.push(c))).toBe('high');
    expect(statusOf({ flag: 'N', value: 250, refLow: null, refHigh: null }, (c) => codes.push(c))).toBe('no_range');
    expect(codes).toEqual([]);
  });
});

describe('STORY-026 no population range is ever consulted', () => {` },

  { file: S74, old: "describe('STORY-074 AC5 no advice, no interpretation', () => {",
    new: `describe('STORY-074 AC4 more contrast pairs (design L3)', () => {
  const containerOf = (role: string) => \`\${role}Container\` as keyof typeof color.light;
  const onContainerOf = (role: string) => \`\${role}OnContainer\` as keyof typeof color.light;
  for (const scheme of ['light', 'dark'] as const) {
    it(\`STORY-074 AC4 \${scheme}: icon and word on the container surface have at least 3:1 and 4.5:1 for all four states\`, () => {
      for (const s of RANGE_STATES) {
        const fg = color[scheme][rangeStatusSpec(s).colorRole];
        const bg = color[scheme].surfaceContainer;
        expect(contrast(fg, bg), \`\${s} \${scheme} icon on surfaceContainer\`).toBeGreaterThanOrEqual(3);
        expect(contrast(fg, bg), \`\${s} \${scheme} word on surfaceContainer\`).toBeGreaterThanOrEqual(4.5);
      }
    });
    it(\`STORY-074 AC4 \${scheme}: the chip text (onContainer) on its container has at least 8.5:1 for the four states and for Unverified and Source deleted\`, () => {
      const roles = [...RANGE_STATES.map((s) => rangeStatusSpec(s).colorRole as string), STATUS_CHIPS.unverified.colorRole, STATUS_CHIPS.sourceDeleted.colorRole];
      expect(roles).toHaveLength(6);
      for (const r of roles) expect(contrast(color[scheme][onContainerOf(r)], color[scheme][containerOf(r)]), \`\${r} \${scheme} chip\`).toBeGreaterThanOrEqual(8.5);
    });
  }
});

describe('STORY-074 AC5 no advice, no interpretation', () => {` },
  { file: S74, old: "import { RANGE_STATES, rangeStatusLabel, rangeStatusSpec } from '../src/range-status.ts';",
    new: "import { RANGE_STATES, STATUS_CHIPS, rangeStatusLabel, rangeStatusSpec } from '../src/range-status.ts';" },
];

const texts = new Map([S27, S26, S74].map((f) => [f, readFileSync(resolve(root, f), 'utf8')]));
const bad = edits.filter((e) => texts.get(e.file).split(e.old).length - 1 !== 1);
if (bad.length) { for (const e of bad) process.stderr.write(`${e.file}: "${e.old.slice(0, 60).replace(/\n/g, ' ')}" is not found exactly once.\n`); process.stderr.write('Nothing was changed.\n'); process.exit(1); }
if (check) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
for (const e of edits) texts.set(e.file, texts.get(e.file).replace(e.old, () => e.new));
for (const [f, t] of texts) { writeFileSync(resolve(root, f), t); process.stdout.write(`amended ${f}\n`); }
