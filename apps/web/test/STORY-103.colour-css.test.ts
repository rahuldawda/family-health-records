// STORY-103 AC5, STORY-102 AC11/AC12: one static stylesheet holds every colour of the four sets (docs/design/web/appearance.md section 9), and the script no longer sets colours.
// Contract for the builder: the stylesheet is apps/web/src/colours.css (generated from @fhr/ui and committed).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as ui from '@fhr/ui';
import { applyTokens } from '../src/tokens-css.ts';
import { parseCss, type Rule } from './helpers/css-rules.ts';

const FILE = join(import.meta.dirname, '../src/colours.css');
const rules = (): Rule[] => {
  expect(existsSync(FILE), 'apps/web/src/colours.css').toBe(true);
  return parseCss(readFileSync(FILE, 'utf8'));
};
type Scheme = Record<string, string>;
const palette = (p: string, m: string) => (ui as unknown as { palettes: Record<string, Record<string, Scheme>> }).palettes[p]![m]!;
const kebab = (s: string) => s.replace(/[A-Z]|(?<=[a-z])\d/g, (c) => (/\d/.test(c) ? c : `-${c.toLowerCase()}`));
const DARK = '(prefers-color-scheme: dark)';

// The greys and the status colours are the same in every theme, so they stand once for a mode; a theme holds only the card and the filled button (STORY-132). [media, where the mode is chosen, mode]
const NAMES = ['green', 'wine', 'blue', 'graphite'];
const PLACES: [string, string, string][] = [['', '', 'light'], [DARK, '', 'dark'], ['', '[data-mode="light"]', 'light'], ['', '[data-mode="dark"]', 'dark']];
/** The rules that give one set its colours, the later one winning: the mode's own, then the theme's. Green is the one without a choice, so it is in the mode's own rule. */
const BLOCKS: [string, string, string, string, string[][]][] = PLACES.flatMap(([media, chosen, m]) => NAMES.map((p): [string, string, string, string, string[][]] => [
  `${media || 'any device'} ${chosen}`, media, p, m,
  [[`:root${chosen}`], ...(p === 'green' ? [] : [[`:root[data-palette="${p}"]${chosen}`, `${chosen ? `:root${chosen} ` : ''}[data-preview="${p}"]`]])],
]));
const norm = (s: string) => s.replace(/'/g, '"');
const find = (all: Rule[], media: string, selectors: string[]) => all.findIndex((r) => r.media.replace(/\s*:\s*/, ': ') === media && selectors.every((s) => r.selectors.map(norm).includes(s)));

describe('STORY-103 AC5 the static colour stylesheet', () => {
  it.each(BLOCKS)('STORY-103 AC5 %s: every colour of the set and the color-scheme', (_n, media, p, m, parts) => {
    const all = rules();
    const found = parts.map((selectors) => all[find(all, media, selectors)]);
    expect(found.every((r) => r !== undefined), `${media} ${JSON.stringify(parts)}`).toBe(true);
    const decls = Object.assign({}, ...found.map((r) => r!.decls)) as Record<string, string>;
    const got = Object.fromEntries(Object.entries(decls).filter(([k]) => k.startsWith('--color-')).map(([k, v]) => [k, v.toUpperCase()]));
    const want = Object.fromEntries(Object.entries(palette(p, m)).filter(([k]) => k !== 'scrim').map(([k, v]) => [`--color-${kebab(k)}`, v.toUpperCase()]));
    delete got['--color-scrim'];
    expect(got).toEqual(want);
    expect(decls['color-scheme']).toBe(m);
  });
  it.each(PLACES)('STORY-103 AC7 %s %s: the small card of each colour has its own colours in any theme', (media, chosen, m) => {
    const all = rules();
    for (const p of NAMES) {
      const rule = all.find((r) => r.media.replace(/\s*:\s*/, ': ') === media && r.selectors.map(norm).includes(`${chosen ? `:root${chosen} ` : ''}[data-preview="${p}"]`));
      expect(rule?.decls['--color-card'], p).toBe(palette(p, m)['card']);
    }
  });
  it('STORY-103 AC5 the blocks are in the order that lets a chosen mode beat the device', () => {
    const all = rules();
    const at = PLACES.map(([media, chosen]) => [[`:root${chosen}`], ...NAMES.slice(1).map((p) => [`:root[data-palette="${p}"]${chosen}`])].map((selectors) => find(all, media, selectors))).flat();
    expect(at.every((i) => i >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });
  it('STORY-103 AC10 print is black on white and beats a chosen palette and mode', () => {
    const rule = rules().find((r) => r.media === 'print' && r.selectors.includes(':root:root:root:root'));
    expect(rule).toBeDefined();
    expect(rule!.decls['--color-surface']).toMatch(/^#(fff|ffffff)$/i);
    expect(rule!.decls['--color-on-surface']).toMatch(/^#(000|000000)$/i);
  });
  it('STORY-103 AC5 no colour rule mentions Calm', () => {
    expect(rules().filter((r) => r.selectors.some((s) => s.includes('data-ui-mode') || s.includes('calm')))).toEqual([]);
  });
  it('STORY-103 AC5 applyTokens sets type and space, and no colour or color-scheme', () => {
    const set = new Map<string, string>();
    const style = { setProperty: (k: string, v: string) => set.set(k, v), colorScheme: '' };
    (applyTokens as (root: unknown, scheme?: 'light' | 'dark') => void)({ style }, 'dark');
    expect([...set.keys()].filter((k) => k.startsWith('--color-'))).toEqual([]);
    expect(style.colorScheme).toBe('');
    expect(set.get('--space-4')).toBe('16px');
    expect(set.get('--type-body-size')).toBe('0.9375rem');
  });
});
