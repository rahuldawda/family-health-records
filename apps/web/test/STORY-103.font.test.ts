// STORY-103 AC8: the system font, three weights, tabular figures on lab values. That no font file is requested is proved in e2e/web/STORY-103-palettes.spec.ts.
import { describe, expect, it } from 'vitest';
import { appRules, declsOf } from './helpers/css-rules.ts';

const STACK = 'system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif';
const tidy = (v: string) => v.replace(/'/g, '"').replace(/\s*,\s*/g, ',');

describe('STORY-103 AC8 the font', () => {
  it('STORY-103 AC8 html uses the system stack', () => expect(tidy(declsOf('html')['font-family'] ?? '')).toBe(STACK));
  it('STORY-103 AC8 no stylesheet names Noto Sans, and none declares a font face', () => {
    const all = appRules();
    expect(all.filter((r) => Object.values(r.decls).some((v) => /noto/i.test(v)))).toEqual([]);
    expect(all.filter((r) => r.selectors.includes('@font-face'))).toEqual([]);
  });
  it('STORY-103 AC8 only the weights 400, 500 and 700', () => {
    const weights = appRules().flatMap((r) => (r.decls['font-weight'] ? [r.decls['font-weight']!] : [])).filter((w) => !w.startsWith('var(') && !/^(inherit|normal|bold)$/.test(w));
    expect(weights.length).toBeGreaterThan(0);
    expect(weights.filter((w) => !['400', '500', '700'].includes(w))).toEqual([]);
  });
  it.each(['.review-read-value', '.summary-value', '.trends-row-latest'])('STORY-103 AC8 lab values use tabular figures: %s', (selector) => {
    expect(declsOf(selector)['font-variant-numeric']).toBe('tabular-nums');
  });
});
