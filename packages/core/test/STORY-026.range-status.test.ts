// STORY-026 AC-2 and STORY-074 (S5-B6, core): the status of a value on a chart. Plan: docs/testing/s5/S5-B6.md ("The status rule"). O5 is decided B (security note S5-B6): the printed flag decides,
// else the range printed on the SAME report; never any other range (no dictionary range, no population range).
// Module under test (proposed by the qa-lead; tell the qa-lead before renaming): packages/core/src/insights/status.ts
//   export type Status = 'high' | 'low' | 'in_range' | 'no_range'
//   statusOf(input: { flag: string | null; value: number | null; refLow: number | null; refHigh: number | null }, onCode?: (code: string) => void): Status
//     `onCode` is called with ONE registered log code (an event in packages/core/src/log-codes.json: `chart_status_unknown`) when the flag is a word the app does not know; it is never given the flag or the value.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { statusOf } from '../src/insights/status.ts';
import { dict } from './helpers/dictionary.ts';

const FIXTURES = join(import.meta.dirname, '../../../fixtures/reports');
interface V { marker_code: string; value: number | null; flag: 'H' | 'L' | null; ref_low: number | null; ref_high: number | null }
const fixtureValues = (): Array<V & { fx: string }> =>
  readdirSync(FIXTURES).filter((d) => d.startsWith('fx')).flatMap((d) => (JSON.parse(readFileSync(join(FIXTURES, d, 'expected.json'), 'utf8')).values as V[]).map((v) => ({ ...v, fx: d })));
const s = (flag: string | null, value: number | null, refLow: number | null, refHigh: number | null) => statusOf({ flag, value, refLow, refHigh });

describe('STORY-026 the printed flag decides', () => {
  it('STORY-026 flag H gives high and flag L gives low on every fixture value that has one (all fixtures, no value typed in the test)', () => {
    const flagged = fixtureValues().filter((v) => v.flag === 'H' || v.flag === 'L');
    expect(flagged.length, 'the fixtures hold flagged values').toBeGreaterThanOrEqual(50);
    for (const v of flagged) expect(s(v.flag, v.value, v.ref_low, v.ref_high), `${v.fx} ${v.marker_code}`).toBe(v.flag === 'H' ? 'high' : 'low');
  });
  it('STORY-026 the printed flag wins over the range: a flagged value that sits inside its printed range stays flagged', () => {
    expect(s('H', 150, 100, 200)).toBe('high');
    expect(s('L', 150, 100, 200)).toBe('low');
  });
  it('STORY-026 the printed flag works with no range at all', () => {
    expect(s('H', 150, null, null)).toBe('high');
    expect(s('L', 150, null, null)).toBe('low');
  });
});

describe('STORY-026 no flag: the range printed on the same report (option B)', () => {
  it('STORY-026 below the printed low is low, above the printed high is high, between is in range', () => {
    expect(s(null, 12, 13, 17)).toBe('low');
    expect(s(null, 18, 13, 17)).toBe('high');
    expect(s(null, 15, 13, 17)).toBe('in_range');
  });
  it('STORY-026 a range with only an upper bound compares with the upper bound only, and one with only a lower bound with the lower bound only', () => {
    expect(s(null, 250, null, 200)).toBe('high');
    expect(s(null, 150, null, 200)).toBe('in_range');
    expect(s(null, 35, 40, null)).toBe('low');
    expect(s(null, 55, 40, null)).toBe('in_range');
  });
  it('STORY-026 a value equal to a bound of a two-sided range is in range (labs print inclusive ranges)', () => {
    expect(s(null, 13, 13, 17)).toBe('in_range');
    expect(s(null, 17, 13, 17)).toBe('in_range');
  });
});

describe('STORY-026 no flag and no range: "No range on report", never a guessed range', () => {
  it('STORY-026 no flag, no range: no_range, even for a value a dictionary or a population range would call high', () => {
    expect(s(null, 9999, null, null)).toBe('no_range');
    expect(s(null, 0, null, null)).toBe('no_range');
  });
  it('STORY-026 every fixture value with no flag and no printed range is no_range', () => {
    const bare = fixtureValues().filter((v) => v.flag === null && v.ref_low === null && v.ref_high === null && v.value !== null);
    for (const v of bare) expect(s(null, v.value, null, null), `${v.fx} ${v.marker_code}`).toBe('no_range');
  });
  it('STORY-026 no value at all (an ordinal result like Trace) is no_range', () => {
    expect(s(null, null, 1, 5)).toBe('no_range');
    expect(s('H', null, null, null)).toBe('high');
  });
  it('STORY-026 an empty flag text is the same as no flag', () => {
    expect(s('', 15, 13, 17)).toBe('in_range');
    expect(s('', 15, null, null)).toBe('no_range');
  });
});

describe('STORY-074 an unknown status is "No range on report" and logs a registered code, never the value', () => {
  it('STORY-074 a flag the app does not know reports exactly one registered code that holds neither the flag nor the value, and the printed range decides (no range when none is printed)', () => {
    const codes: string[] = [];
    const out = statusOf({ flag: 'CANARY-FLAG', value: 4242.5, refLow: 1, refHigh: 2 }, (c) => codes.push(c));
    expect(out).toBe('high');
    expect(statusOf({ flag: 'CANARY-FLAG', value: 1.5, refLow: 1, refHigh: 2 })).toBe('in_range');
    expect(statusOf({ flag: 'CANARY-FLAG', value: 0.5, refLow: 1, refHigh: 2 })).toBe('low');
    expect(statusOf({ flag: 'CANARY-FLAG', value: 4242.5, refLow: null, refHigh: null })).toBe('no_range');
    expect(codes).toHaveLength(1);
    expect((JSON.parse(readFileSync(join(import.meta.dirname, '../src/log-codes.json'), 'utf8')) as { events: string[] }).events).toContain(codes[0]);
    expect(codes[0]).not.toMatch(/CANARY|4242/);
  });
  it('STORY-074 a known flag and a missing flag report nothing', () => {
    const codes: string[] = [];
    statusOf({ flag: 'H', value: 1, refLow: null, refHigh: null }, (c) => codes.push(c));
    statusOf({ flag: null, value: 1, refLow: 0, refHigh: 2 }, (c) => codes.push(c));
    expect(codes).toEqual([]);
  });
  it('STORY-074 the function does not throw on odd input (NaN, Infinity)', () => {
    expect(() => s(null, Number.NaN, 1, 2)).not.toThrow();
    expect(s(null, Number.NaN, 1, 2)).toBe('no_range');
    expect(() => s(null, Number.POSITIVE_INFINITY, 1, 2)).not.toThrow();
  });
});

describe('STORY-026 the double flags and N', () => {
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

describe('STORY-026 no population range is ever consulted', () => {
  it('STORY-026 the status module imports no dictionary, range table or marker module, and reads no ref range from anywhere but its input', () => {
    const src = readFileSync(join(import.meta.dirname, '../src/insights/status.ts'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
    expect(src).not.toMatch(/from\s+['"][^'"]*(markers|dictionary|units|ranges?)[^'"]*['"]/i);
    expect(src).not.toMatch(/dictionary-v0|referenceRange|population/i);
  });
  it('STORY-026 a dictionary-known marker with no flag and no printed range is no_range whatever the value', () => {
    expect(dict.entries.length).toBeGreaterThan(40);
    expect(s(null, 500, null, null)).toBe('no_range');
  });
});
