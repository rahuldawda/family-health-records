// STORY-103 AC8: two font files of our own (STORY-132), the font of the device in Calm, three weights, tabular figures on lab values. That no font file is requested is proved in e2e/web/STORY-103-palettes.spec.ts.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { appRules, declsOf } from './helpers/css-rules.ts';

const STACK = 'system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif';
const tidy = (v: string) => v.replace(/'/g, '"').replace(/\s*,\s*/g, ',');

describe('STORY-103 AC8 the font', () => {
  it('STORY-103 AC8 html uses our text font, with the font of the device after it and alone in Calm', () => {
    expect(tidy(declsOf('html')['font-family'] ?? '')).toBe('var(--font-text,var(--font-device))');
    const device = [...appRules().filter((r) => r.decls['--font-device']).map((r) => tidy(r.decls['--font-device']!))];
    expect(device).toEqual([STACK]);
    expect(appRules().filter((r) => r.decls['--font-text'] === 'var(--font-device) !important').flatMap((r) => r.selectors)).toEqual(["html[data-ui-mode='calm']"]);
  });
  it('STORY-132 AC4 the font files come from our own origin: every face names a file beside the stylesheet', () => {
    const css = readFileSync(join(import.meta.dirname, '../src/styles.css'), 'utf8');
    const from = [...css.matchAll(/@font-face \{[^}]*url\('([^']+)'\)/g)].map((m) => m[1]!);
    expect(from).toHaveLength(2);
    for (const f of from) expect(f).toMatch(/^\.\/fonts\/[\w-]+\.woff2$/);
  });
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
