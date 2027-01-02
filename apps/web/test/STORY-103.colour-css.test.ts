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

// [block of appearance.md section 9, media, selectors, palette, mode]
const BLOCKS: [number, string, string[], string, string][] = [
  [1, '', [':root', '[data-preview="cool"]'], 'cool', 'light'],
  [2, DARK, [':root', '[data-preview="cool"]'], 'cool', 'dark'],
  [3, '', [':root[data-palette="warm"]', '[data-preview="warm"]'], 'warm', 'light'],
  [4, DARK, [':root[data-palette="warm"]', '[data-preview="warm"]'], 'warm', 'dark'],
  [5, '', [':root[data-mode="light"]', ':root[data-mode="light"] [data-preview="cool"]'], 'cool', 'light'],
  [6, '', [':root[data-mode="dark"]', ':root[data-mode="dark"] [data-preview="cool"]'], 'cool', 'dark'],
  [7, '', [':root[data-palette="warm"][data-mode="light"]', ':root[data-mode="light"] [data-preview="warm"]'], 'warm', 'light'],
  [8, '', [':root[data-palette="warm"][data-mode="dark"]', ':root[data-mode="dark"] [data-preview="warm"]'], 'warm', 'dark'],
];
const norm = (s: string) => s.replace(/'/g, '"');
const find = (all: Rule[], media: string, selectors: string[]) => all.findIndex((r) => r.media.replace(/\s*:\s*/, ': ') === media && selectors.every((s) => r.selectors.map(norm).includes(s)));

describe('STORY-103 AC5 the static colour stylesheet', () => {
  it.each(BLOCKS)('STORY-103 AC5 block %i sets every colour of its set and the color-scheme', (_n, media, selectors, p, m) => {
    const all = rules();
    const rule = all[find(all, media, selectors)];
    expect(rule, `${media} ${selectors.join(', ')}`).toBeDefined();
    const got = Object.fromEntries(Object.entries(rule!.decls).filter(([k]) => k.startsWith('--color-')).map(([k, v]) => [k, v.toUpperCase()]));
    const want = Object.fromEntries(Object.entries(palette(p, m)).filter(([k]) => k !== 'scrim').map(([k, v]) => [`--color-${kebab(k)}`, v.toUpperCase()]));
    delete got['--color-scrim'];
    expect(got).toEqual(want);
    expect(rule!.decls['color-scheme']).toBe(m);
  });
  it('STORY-103 AC5 the blocks are in the order that lets a chosen mode beat the device', () => {
    const all = rules();
    const at = BLOCKS.map(([, media, selectors]) => find(all, media, selectors));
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
