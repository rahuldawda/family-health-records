// STORY-132 (web): the colours, themes and fonts as the stylesheets carry them, and what a person in Calm keeps.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PALETTE_CHOICES } from '@fhr/core';
import { focusInCalm, paletteNames, palettes, radiusInCalm, themeRoles, typeInCalm, typeLook, type ColorRole } from '@fhr/ui';
import { applyTokens } from '../src/tokens-css.ts';
import { appRules, declsOf, parseCss } from './helpers/css-rules.ts';

const SRC = join(import.meta.dirname, '../src');
const styles = readFileSync(join(SRC, 'styles.css'), 'utf8');
const rules = parseCss(readFileSync(join(SRC, 'colours.css'), 'utf8'));
const kebab = (s: string) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
const DARK = '(prefers-color-scheme: dark)';
type Mode = 'light' | 'dark';
/** What <html> gets: later rules win, and so do rules with more attributes. */
function onPage(palette: string, mode: Mode | null, deviceDark: boolean): Record<string, string> {
  const hit = (s: string) => { const m = /^:root((?:\[data-(?:palette|mode)="\w+"\])*)$/.exec(s); return m ? [...m[1]!.matchAll(/data-(\w+)="(\w+)"/g)].every(([, k, v]) => (k === 'palette' ? palette : mode) === v) : false; };
  return Object.assign({}, ...rules.filter((r) => r.media === '' || (r.media === DARK && deviceDark)).flatMap((r, i) => r.selectors.filter(hit).map((s) => ({ w: s.split('[').length * 1000 + i, d: r.decls }))).sort((a, b) => a.w - b.w).map((x) => x.d));
}
const colours = (p: (typeof paletteNames)[number], m: Mode) => Object.fromEntries((Object.keys(palettes[p][m]) as ColorRole[]).map((r) => [`--color-${kebab(r)}`, palettes[p][m][r]]));
const props = () => { const out: Record<string, string> = {}; applyTokens({ style: { setProperty: (k: string, v: string) => { out[k] = v; } } } as unknown as HTMLElement); return out; };

describe('STORY-132 the stylesheet of colours', () => {
  it('STORY-132 AC4 the themes of the stored choice are the themes that have colours', () => expect([...PALETTE_CHOICES]).toEqual(paletteNames));
  it.each(paletteNames.flatMap((p) => ([['light', null, false], ['dark', null, true], ['light', 'light', true], ['dark', 'dark', false]] as const).map(([want, mode, device]) => [p, want, mode, device] as const)))(
    'STORY-132 AC1 AC4 %s is %s (chosen: %s, device dark: %s): every colour', (p, want, mode, device) => {
      expect(onPage(p, mode, device)).toEqual({ ...colours(p, want), 'color-scheme': want });
    });
  it('STORY-132 AC2 a theme that is not the default sets its own roles and nothing else', () => {
    for (const r of rules.filter((x) => x.selectors.some((s) => /data-palette="(wine|blue|graphite)"|data-preview/.test(s)))) expect(Object.keys(r.decls).filter((k) => k !== 'color-scheme').sort(), r.selectors.join()).toEqual(themeRoles.map((t) => `--color-${kebab(t)}`).sort());
  });
  it('STORY-132 AC2 outside the card only filled controls, ticks and dots take the theme', () => {
    const themed = /var\(--color-accent[\w-]*\)/;
    for (const r of appRules().filter((x) => Object.values(x.decls).some((v) => themed.test(v)))) for (const [k, v] of Object.entries(r.decls)) if (themed.test(v)) expect(['background', 'background-color', 'accent-color', 'border-color', 'fill'], `${r.selectors.join()} ${k}`).toContain(k);
    for (const s of ['.btn-primary', '.report-open']) expect(declsOf(s)['background']).toBe('var(--color-accent)');
    for (const s of ['.link', '.btn-text', '.row-link']) expect(declsOf(s)['color'], s).toBe('var(--color-primary)');
  });
});

describe('STORY-132 AC9 the fonts', () => {
  it('STORY-132 AC9 two families, each from a file of ours with its licence beside it, and nothing from another address', () => {
    const faces = [...styles.matchAll(/@font-face \{([^}]*)\}/g)].map((m) => m[1]!);
    expect(faces.map((f) => /font-family: '([^']+)'/.exec(f)?.[1])).toEqual(['Instrument Sans', 'FHR Display']);
    for (const f of faces) expect(existsSync(join(SRC, /url\('\.\/([^']+)'\)/.exec(f)![1]!))).toBe(true);
    for (const f of ['OFL-FHR-Display-from-Newsreader.txt', 'OFL-FHR-Text-from-Instrument-Sans.txt']) expect(readFileSync(join(SRC, 'fonts', f), 'utf8')).toContain('SIL OPEN FONT LICENSE');
    expect(styles).not.toMatch(/url\(['"]?(https?:)?\/\//);
  });
  it('STORY-132 AC3 every style of the look is published with its family', () => {
    const p = props();
    for (const [k, v] of Object.entries(typeLook)) expect([p[`--look-${kebab(k)}-size`], p[`--look-${kebab(k)}-line`], p[`--look-${kebab(k)}-family`]], k).toEqual([`${v.size / 16}rem`, `${v.lineHeight / 16}rem`, `var(--font-${v.family})`]);
  });
});

describe('STORY-132 AC8 a person in Calm', () => {
  it('STORY-132 AC8 keeps the font of the device, the weights, the corners and the focus mark', () => {
    const d = declsOf("html[data-ui-mode='calm']"); const p = props();
    const now = (name: string) => { const m = /^var\((--[\w-]+)\) !important$/.exec(d[name] ?? ''); return m ? p[m[1]!] : undefined; };
    expect([d['--font-text'], d['--font-display']]).toEqual(['var(--font-device) !important', 'var(--font-device) !important']);
    for (const [k, v] of Object.entries(typeInCalm)) expect(now(`--type-${kebab(k)}-weight`), k).toBe(String(v.weight));
    for (const k of Object.keys(radiusInCalm).filter((x) => x !== 'full') as (keyof typeof radiusInCalm)[]) expect(now(`--radius-${k}`), k).toBe(`${radiusInCalm[k]}px`);
    expect(now('--focus-width')).toBe(`${focusInCalm.width}px`);
  });
});
