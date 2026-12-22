// STORY-074 AC3 and AC4 (S5-B6 developer tests, design review): the label sentences come from the catalogue, and the eight series colours reach 3:1 on the surface.
import { describe, expect, it } from 'vitest';
import { createI18n } from '../../i18n/src/index.ts';
import { color } from '../src/tokens.ts';
import { LABEL_TEMPLATES, rangeStatusLabel } from '../src/range-status.ts';

const i18n = createI18n({ locale: 'en-IN' }).instance;
const lum = (hex: string) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
};
const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x! + 0.05) / (y! + 0.05); };

describe('STORY-074 AC3 the label sentences are the catalogue sentences', () => {
  it('STORY-074 AC3 the built-in English sentences equal the catalogue strings', () => {
    for (const [key, text] of Object.entries(LABEL_TEMPLATES)) expect(i18n.t(key, { head: '{{head}}', low: '{{low}}', high: '{{high}}', interpolation: { skipOnVariables: false } })).toBe(text);
  });
  it('STORY-074 AC3 a caller-supplied translation is used (words can be reordered)', () => {
    const t = (key: string, v: Record<string, string>) => `${key}|${v.head}|${v.low ?? ''}|${v.high ?? ''}`;
    expect(rangeStatusLabel({ marker: 'TG', value: '1', unit: 'u', word: 'High', low: '0', high: '9' }, t)).toBe('status.label.range|TG 1 u, High|0|9');
    expect(rangeStatusLabel({ marker: 'TG', value: '1', unit: 'u', word: 'High', low: null, high: '9' }, t)).toContain('status.label.under');
  });
});

describe('STORY-027 AC-5 the eight series colours', () => {
  for (const scheme of ['light', 'dark'] as const) {
    it(`STORY-027 AC-5 ${scheme}: every chartSeries colour is at least 3:1 on the surface`, () => {
      for (let n = 1; n <= 8; n++) expect(contrast(color[scheme][`chartSeries${n}` as 'chartSeries1'], color[scheme].surface), `series ${n}`).toBeGreaterThanOrEqual(3);
    });
  }
});
