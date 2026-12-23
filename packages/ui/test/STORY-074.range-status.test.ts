// STORY-074 AC1 to AC5 (S5-B6, the shared spec in @fhr/ui; team lead decision: packages/ui has no React, so the shared part is a spec and each app draws it, as disclaimerFooterSpec does). Plan: docs/testing/s5/S5-B6.md.
// Module under test (proposed by the qa-lead; tell the qa-lead before renaming): packages/ui/src/range-status.ts, exported from packages/ui/src/index.ts
//   export type RangeState = 'high' | 'low' | 'in_range' | 'no_range' | 'unclear'      ('unclear' only for a signed result, SIGNED-VALUES.md)
//   export const RANGE_STATES: readonly RangeState[]                            in the order high, low, in_range, no_range, unclear
//   rangeStatusSpec(state: string): { state: RangeState; icon: string; colorRole: ColorRole; wordKey: string }     an unknown state gives the no_range spec
//   rangeStatusLabel(o: { marker: string; value: string; unit: string; word: string; low?: string | null; high?: string | null }): string
//     "<marker> <value> <unit>, <status word>, report range <low> to <high>"; with no range printed: "<marker> <value> <unit>, <status word>" and the word is "No range on report"
// The words are the catalogue's (en): wordKey resolves, through @fhr/i18n, to "High", "Low", "In range" and "No range on report". packages/ui needs a `test` script (vitest run) for this file to run: the developer adds it.
import { describe, expect, it } from 'vitest';
import { createI18n } from '../../i18n/src/index.ts';
import { color } from '../src/tokens.ts';
import { RANGE_STATES, STATUS_CHIPS, rangeStatusLabel, rangeStatusSpec } from '../src/range-status.ts';

const t = createI18n({ locale: 'en-IN' }).instance.t.bind(createI18n({ locale: 'en-IN' }).instance) as (k: string) => string;
const word = (s: string) => t(rangeStatusSpec(s).wordKey);
const WORDS = ['High', 'Low', 'In range', 'No range on report', "Can't tell if High or Low"];

const lum = (hex: string) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
};
const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x! + 0.05) / (y! + 0.05); };

describe('STORY-074 AC1 five states, each with an icon, a colour and a word', () => {
  it('STORY-074 AC1 the states are high, low, in range, no range and unclear, in that order', () => expect([...RANGE_STATES]).toEqual(['high', 'low', 'in_range', 'no_range', 'unclear']));
  it('STORY-074 AC1 each state has an icon name, a colour role from the tokens and a word key', () => {
    for (const s of RANGE_STATES) {
      const sp = rangeStatusSpec(s);
      expect(sp.state).toBe(s);
      expect(sp.icon, s).toBeTruthy();
      expect(Object.keys(color.light), `${s} colour role`).toContain(sp.colorRole);
      expect(Object.keys(color.dark), `${s} colour role in dark`).toContain(sp.colorRole);
      expect(sp.wordKey, s).toBeTruthy();
    }
  });
  it('STORY-074 AC1 the words are exactly High, Low, In range, No range on report and Can\'t tell if High or Low, from the string catalogue', () => {
    expect(RANGE_STATES.map((s) => word(s))).toEqual(WORDS);
  });
  it('STORY-074 AC1 the five icons are five different names and the five word keys are five different keys', () => {
    expect(new Set(RANGE_STATES.map((s) => rangeStatusSpec(s).icon)).size).toBe(5);
    expect(new Set(RANGE_STATES.map((s) => rangeStatusSpec(s).wordKey)).size).toBe(5);
  });
});

describe('STORY-074 AC2 without colour the five states are still told apart', () => {
  it('STORY-074 AC2 in a greyscale view (colour ignored) every pair of states differs by icon name and by word', () => {
    for (const a of RANGE_STATES) for (const b of RANGE_STATES) {
      if (a === b) continue;
      expect(rangeStatusSpec(a).icon, `${a} and ${b} share an icon`).not.toBe(rangeStatusSpec(b).icon);
      expect(word(a), `${a} and ${b} share a word`).not.toBe(word(b));
    }
  });
});

describe('STORY-074 AC3 the screen reader label', () => {
  it('STORY-074 AC3 "<marker> <value> <unit>, <status word>, report range <low> to <high>"', () => {
    expect(rangeStatusLabel({ marker: 'Triglycerides', value: '168', unit: 'mg/dL', word: 'High', low: '0', high: '150' })).toBe('Triglycerides 168 mg/dL, High, report range 0 to 150');
  });
  it('STORY-074 AC3 with no range printed the label has no range part and never a made-up one', () => {
    const l = rangeStatusLabel({ marker: 'Triglycerides', value: '168', unit: 'mg/dL', word: 'No range on report', low: null, high: null });
    expect(l).toBe('Triglycerides 168 mg/dL, No range on report');
    expect(l).not.toMatch(/report range/);
  });
  it('STORY-074 AC3 an upper-only range reads as the report printed it: no zero is invented for the missing bound', () => {
    const l = rangeStatusLabel({ marker: 'LDL cholesterol', value: '120', unit: 'mg/dL', word: 'High', low: null, high: '100' });
    expect(l).not.toMatch(/\b0\b/);
    expect(l).toContain('100');
  });
});

describe('STORY-074 AC4 contrast', () => {
  for (const scheme of ['light', 'dark'] as const) {
    it(`STORY-074 AC4 ${scheme}: the icon colour has at least 3:1 and the word colour at least 4.5:1 against the surface, for all five states`, () => {
      for (const s of RANGE_STATES) {
        const role = rangeStatusSpec(s).colorRole;
        const fg = color[scheme][role];
        const bg = color[scheme].surface;
        expect(contrast(fg, bg), `${s} ${scheme} icon`).toBeGreaterThanOrEqual(3);
        expect(contrast(fg, bg), `${s} ${scheme} word`).toBeGreaterThanOrEqual(4.5);
      }
    });
  }
  it('STORY-074 AC4 the contrast function itself is right: black on white is 21 and a mid grey on white is below 4.5', () => {
    expect(contrast('#000000', '#FFFFFF')).toBeCloseTo(21, 1);
    expect(contrast('#999999', '#FFFFFF')).toBeLessThan(4.5);
  });
});

describe('STORY-074 AC4 more contrast pairs (design L3)', () => {
  const containerOf = (role: string) => `${role}Container` as keyof typeof color.light;
  const onContainerOf = (role: string) => `${role}OnContainer` as keyof typeof color.light;
  for (const scheme of ['light', 'dark'] as const) {
    it(`STORY-074 AC4 ${scheme}: icon and word on the container surface have at least 3:1 and 4.5:1 for all five states`, () => {
      for (const s of RANGE_STATES) {
        const fg = color[scheme][rangeStatusSpec(s).colorRole];
        const bg = color[scheme].surfaceContainer;
        expect(contrast(fg, bg), `${s} ${scheme} icon on surfaceContainer`).toBeGreaterThanOrEqual(3);
        expect(contrast(fg, bg), `${s} ${scheme} word on surfaceContainer`).toBeGreaterThanOrEqual(4.5);
      }
    });
    it(`STORY-074 AC4 ${scheme}: the chip text (onContainer) on its container has at least 8.5:1 for the five states and for Unverified and Source deleted`, () => {
      const roles = [...RANGE_STATES.map((s) => rangeStatusSpec(s).colorRole as string), STATUS_CHIPS.unverified.colorRole, STATUS_CHIPS.sourceDeleted.colorRole];
      expect(roles).toHaveLength(7);
      for (const r of roles) expect(contrast(color[scheme][onContainerOf(r)], color[scheme][containerOf(r)]), `${r} ${scheme} chip`).toBeGreaterThanOrEqual(8.5);
    });
  }
});

describe('STORY-074 AC5 no advice, no interpretation', () => {
  it('STORY-074 AC5 the only words the status ever shows are the five catalogue strings, and none is advice', () => {
    for (const s of RANGE_STATES) expect(WORDS).toContain(word(s));
    expect(WORDS.join(' ')).not.toMatch(/danger|normal for|healthy|improv|worse|better|see a doctor|serious|risk/i);
  });
  it('STORY-074 AC5 an unknown state is "No range on report", never a guess', () => {
    expect(rangeStatusSpec('critical').state).toBe('no_range');
    expect(rangeStatusSpec('').state).toBe('no_range');
    expect(word('critical')).toBe('No range on report');
  });
});
