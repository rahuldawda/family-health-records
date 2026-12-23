// STORY-103 AC11 and the large title (design ruling, design-manager 23 Dec 2026 section 11), web stylesheet. The computed styles were also checked in Chromium; this pins the rules.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selectors: m[1]!.split(',').map((s) => s.trim()), body: m[2]! }));
/** The declarations for exactly this selector, later rules winning. */
const decls = (selector: string): Record<string, string> => Object.assign({}, ...rules.filter((r) => r.selectors.includes(selector)).map((r) => Object.fromEntries(r.body.split(';').map((d) => d.split(/:(.*)/s).map((x) => x.trim())).filter((d) => d[0]))));

describe('STORY-103 AC11 disabled buttons (web)', () => {
  it('STORY-103 AC11 every disabled button: the pale label colour and opacity 1', () => {
    expect(decls(".btn[aria-disabled='true']")).toMatchObject({ color: 'var(--color-on-surface-variant)', opacity: '1' });
  });
  it('STORY-103 AC11 filled: the grey fill and the pale 1.5px border; outlined: the border only; text: neither', () => {
    expect(decls(".btn-primary[aria-disabled='true']")).toMatchObject({ background: 'var(--color-surface-container-high)', 'border-color': 'var(--color-outline-variant)', 'border-width': '1.5px' });
    expect(decls(".btn-outlined[aria-disabled='true']")).toMatchObject({ background: 'transparent', 'border-color': 'var(--color-outline-variant)', 'border-width': '1.5px' });
    expect(decls(".btn-text[aria-disabled='true']")).toMatchObject({ background: 'transparent', 'border-color': 'transparent' });
  });
  it('STORY-103 AC11 no rule fades a button or mixes a disabled colour any more, and the disabled rules come after the red ones', () => {
    expect(css).not.toMatch(/aria-disabled[^{]*\{[^}]*(opacity:\s*0\.|color-mix)/);
    expect(css.indexOf(".btn-primary[aria-disabled='true']")).toBeGreaterThan(css.indexOf('.btn-primary.btn-danger'));
  });
});

describe('STORY-103 the large title is at most 16% of the window width (web)', () => {
  it('STORY-103 Standard: the smaller of the headline and 16vw, on a line of 1.25 when capped', () => {
    for (const s of ['.page-title', '.home-title']) expect(decls(s)).toMatchObject({ 'font-size': 'min(var(--type-headline-size), 16vw)', 'line-height': 'min(var(--type-headline-line), 20vw)' });
  });
  it('STORY-103 Calm: the same cap on the Calm headline', () => {
    for (const s of ["html[data-ui-mode='calm'] .page-title", "html[data-ui-mode='calm'] .home-title"]) expect(decls(s)).toMatchObject({ 'font-size': 'min(var(--type-calm-headline-size), 16vw)', 'line-height': 'min(var(--type-calm-headline-line), 20vw)' });
  });
});
