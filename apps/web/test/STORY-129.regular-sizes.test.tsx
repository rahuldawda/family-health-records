// STORY-129 (web): the Standard sizes come from the tokens, a person in Calm keeps what they had, a field never makes an iPhone zoom, and the Calm card shows Calm's real text. Computed styles need a browser.
import { describe, expect, it } from 'vitest';
import { gap, gapInCalm, size, sizeInCalm, type, typeInCalm } from '@fhr/ui';
import { LookChoiceScreen } from '../src/LookChoiceScreen.tsx';
import { applyTokens } from '../src/tokens-css.ts';
import { appRules, declsOf } from './helpers/css-rules.ts';
import { render } from './helpers/render.tsx';

const kebab = (s: string) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
const props = (): Record<string, string> => {
  const out: Record<string, string> = {};
  applyTokens({ style: { setProperty: (k: string, v: string) => { out[k] = v; } } } as unknown as HTMLElement);
  return out;
};
const rem = (n: number) => `${n / 16}rem`;
const CALM = "html[data-ui-mode='calm']";

describe('STORY-129 the sizes on the web', () => {
  it('STORY-129 AC1 the Standard sizes are the tokens, in rem so that they follow the browser', () => {
    const p = props();
    for (const [k, v] of Object.entries(type)) expect([p[`--type-${kebab(k)}-size`], p[`--type-${kebab(k)}-line`]], k).toEqual([rem(v.size), rem(v.lineHeight)]);
    expect([p['--size-target-main'], p['--size-row'], p['--size-tab'], p['--gap-top'], p['--gap-section']]).toEqual([`${size.targetMain}px`, `${size.row}px`, `${size.tab}px`, `${gap.top}px`, `${gap.section}px`]);
  });
  it('STORY-129 AC3 in Calm every Standard size, height and gap is replaced by the one it had', () => {
    const p = props();
    const d = declsOf(CALM);
    const now = (name: string): string | undefined => { const m = /^var\((--[\w-]+)\) !important$/.exec(d[name] ?? ''); return m ? p[m[1]!] : undefined; };
    for (const [k, v] of Object.entries(typeInCalm)) expect([now(`--type-${kebab(k)}-size`), now(`--type-${kebab(k)}-line`)], k).toEqual([rem(v.size), rem(v.lineHeight)]);
    expect([now('--size-target-main'), now('--size-row'), now('--gap-top'), now('--gap-section')]).toEqual([`${sizeInCalm.targetMain}px`, `${sizeInCalm.row}px`, `${gapInCalm.top}px`, `${gapInCalm.section}px`]);
    expect(Object.keys(type).sort()).toEqual(Object.keys(typeInCalm).sort());
  });
  it('STORY-129 AC4 a field is never under 16 px', () => {
    for (const s of ['.field', '.ec-input', '.ec-select', '.value-sheet .field']) expect(declsOf(s)['font-size'], s).toBe('max(1em, 16px)');
    // no later rule gives a field a smaller text
    const fields = appRules().filter((r) => r.selectors.some((s) => /(\.field|\.ec-input|\.ec-select|\.trends-search)(:[\w-]+)?$/.test(s)) && (r.decls['font-size'] ?? r.decls['font']));
    for (const r of fields) expect(r.decls['font-size'], r.selectors.join()).toMatch(/^(max\(1em, 16px\)|var\(--type-calm-body-size\))$/);
  });
  it('STORY-129 AC5 no text size and no main height is written as a number outside Calm', () => {
    const own = appRules().filter((r) => !r.selectors.every((s) => /calm|icon/.test(s)));
    expect(own.filter((r) => /^[\d.]+(px|rem)$/.test(r.decls['font-size'] ?? '')).map((r) => r.selectors.join())).toEqual([]);
    expect(own.filter((r) => /^(56|64|72)px$/.test(r.decls['min-height'] ?? '')).map((r) => r.selectors.join())).toEqual([]);
  });
  it('STORY-129 AC6 where the look is chosen, Calm stands first and its words have the Calm sizes', () => {
    const html = render(<LookChoiceScreen variant="setup" selected={null} onSelect={() => {}} onSubmit={() => {}} />);
    expect(html.indexOf('look-card-calm')).toBeGreaterThan(-1);
    expect(html.indexOf('look-card-calm')).toBeLessThan(html.indexOf('look-card-standard'));
    expect(declsOf('.look-card-calm .look-name')).toMatchObject({ 'font-size': 'var(--type-calm-title-size)', 'line-height': 'var(--type-calm-title-line)' });
    expect(declsOf('.look-card-calm .look-text')).toMatchObject({ 'font-size': 'var(--type-calm-body-size)', 'line-height': 'var(--type-calm-body-line)' });
    expect(declsOf('.look-name')['font-size']).toBe('var(--type-title-size)');
  });
});
