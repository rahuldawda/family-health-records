// STORY-090 AC1, AC3, AC5 (web, S5-B1): the disclaimer footer. Wording: read from packages/i18n/locales/en/disclaimer.json, never repeated here. Placement rule: docs/design/NAVIGATION.md 11.3 (the last element of the
// scrolling content, no pinned bar, wraps, never cut, left aligned, not a heading). The footer is shared; its rules are in packages/ui (pure spec) and drawn by each app.
// Code under test:
//   packages/ui/src/disclaimer.ts exported from @fhr/ui:  disclaimerFooterSpec(mode: 'standard' | 'calm' | 'doctor'), DISCLAIMER_KEY = 'disclaimer.footer'
//   apps/web/src/DisclaimerFooter.tsx:  DisclaimerFooter({ mode? }) -> <p class="disclaimer-footer [disclaimer-footer--calm | disclaimer-footer--doctor]" data-testid="disclaimer-footer">, no other props, no data
//   apps/web/src/styles.css: the rules of those classes, from the design tokens.   (Each value screen adds itself to the AC3 list in its own PR.) Contract: docs/testing/s5/S5-B1.md
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { DISCLAIMER_KEY, disclaimerFooterSpec, space, type, typeCalm, typeDoctor } from '@fhr/ui';
import { DisclaimerFooter } from '../src/DisclaimerFooter.tsx';

const wording = (JSON.parse(readFileSync(resolve(import.meta.dirname, '../../../packages/i18n/locales/en/disclaimer.json'), 'utf8')) as { disclaimer: { footer: string } }).disclaimer.footer;
const css = readFileSync(resolve(import.meta.dirname, '../src/styles.css'), 'utf8');
const render = (el: React.ReactElement, locale = 'en-IN') => renderToString(<I18nextProvider i18n={createI18n({ locale }).instance}>{el}</I18nextProvider>);
const rule = (sel: string) => new RegExp(`(?:^|\\n)\\s*${sel.replace(/[.-]/g, '\\$&')}\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? '';
const decode = (s: string) => s.replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, '&').replace(/&quot;/g, '"');

describe('STORY-090 AC1 and AC3 the footer says the catalogue string and nothing else', () => {
  it('STORY-090 AC1 the key is disclaimer.footer, and the text drawn is the text of disclaimer.json', () => {
    expect(DISCLAIMER_KEY).toBe('disclaimer.footer');
    const html = render(<DisclaimerFooter />);
    expect(html).toMatch(/data-testid="disclaimer-footer"/);
    expect(decode(html.replace(/<[^>]+>/g, ''))).toBe(wording);
  });
  it('STORY-090 AC3 it needs no data: it draws on a screen with no values yet and without any props (empty state), and offline (bundled)', () => {
    expect(render(<DisclaimerFooter />)).toContain(wording.slice(0, 12).replace(/'/g, '&#x27;'));
    expect(() => render(<DisclaimerFooter />)).not.toThrow();
  });
  it('STORY-090 AC3 it is drawn once, as a plain text element: a paragraph, not a heading, not a button, not a link, no role or label that changes how it is read', () => {
    const html = render(<DisclaimerFooter />);
    expect(html.split('data-testid="disclaimer-footer"').length - 1).toBe(1);
    expect(html).toMatch(/^<p[ >]/);
    expect(html).not.toMatch(/<h[1-6]|role="(heading|button|link|alert|status)"|<a |<button|aria-label|aria-hidden|aria-live|tabindex/i);
  });
  it('STORY-090 AC3 no inline style and no attribute that could clip it: wrapping is the browser default, set by the stylesheet only', () => {
    const html = render(<DisclaimerFooter />);
    expect(html).not.toMatch(/style=|title=|hidden/i);
  });
  it('STORY-090 AC3 Doctor Mode draws the same words with its own class; Calm the short ones of the look, with the way to the whole text', () => {
    const calm = render(<DisclaimerFooter mode="calm" />); const doctor = render(<DisclaimerFooter mode="doctor" />);
    expect(calm).toContain('disclaimer-footer--calm'); expect(doctor).toContain('disclaimer-footer--doctor');
    expect(decode(calm.replace(/<[^>]+>/g, ''))).toBe('Not a medical device. Numbers can be wrong. Always consult a doctor. Read more'); expect(calm).toContain('href="/settings/about"'); expect(decode(doctor.replace(/<[^>]+>/g, ''))).toBe(wording);
    expect(render(<DisclaimerFooter />)).not.toMatch(/--calm|--doctor/);
  });
});

describe('STORY-090 AC5 and NAVIGATION 11.3 the rules of the footer (the shared spec)', () => {
  it.each([['standard', type.bodySmall], ['calm', typeCalm.bodySmall], ['doctor', typeDoctor.label]] as const)('STORY-090 11.3 %s uses its own text style from the tokens', (mode, style) => {
    expect(disclaimerFooterSpec(mode).textStyle).toEqual(style);
  });
  it('STORY-090 11.3 colour onSurfaceVariant, space.5 above and space.7 below, left aligned, full width, wraps with no line limit, not a heading, not pinned', () => {
    for (const mode of ['standard', 'calm', 'doctor'] as const) {
      expect(disclaimerFooterSpec(mode)).toMatchObject({ key: 'disclaimer.footer', colorRole: 'onSurfaceVariant', spaceAbove: space[5], spaceBelow: space[7], align: 'left', fullWidth: true, wraps: true, maxLines: null, headingLevel: null, pinned: false });
    }
  });
  it('STORY-090 AC5 the spec says the text scales with the system font size (no cap, no fixed height)', () => {
    for (const mode of ['standard', 'calm', 'doctor'] as const) expect(disclaimerFooterSpec(mode)).toMatchObject({ scalesWithFont: true, maxFontMultiplier: null, fixedHeight: false });
  });
});

describe('STORY-090 AC5 the stylesheet: it wraps at 200% and is never cut', () => {
  const FORBIDDEN = /white-space\s*:\s*(nowrap|pre)\b|text-overflow|line-clamp|max-height|(^|[;\s])height\s*:|overflow\s*:\s*(hidden|clip)|overflow-[xy]\s*:\s*(hidden|clip)|position\s*:\s*(fixed|sticky|absolute)|display\s*:\s*none|visibility\s*:\s*hidden|font-size\s*:\s*\d|clip-path|-webkit-box/;
  it.each([['.disclaimer-footer', 'body-small'], ['.disclaimer-footer--calm', 'calm-body-small']])('STORY-090 11.3 %s has a rule from the tokens: size and line height by variable, colour onSurfaceVariant, left aligned, spacing space.5 above and space.7 below', (sel, token) => {
    const r = sel === '.disclaimer-footer' ? rule(sel) : `${rule('.disclaimer-footer')}\n${rule(sel)}`;
    expect(r.length, `a rule for ${sel}`).toBeGreaterThan(0);
    expect(rule(sel)).not.toMatch(FORBIDDEN);
    expect(r).toMatch(new RegExp(`font-size\\s*:\\s*var\\(--type-${token}-size\\)`));
    expect(r).toMatch(new RegExp(`line-height\\s*:\\s*var\\(--type-${token}-line\\)`));
    expect(r).toMatch(/color\s*:\s*var\(--color-on-surface-variant\)/);
    expect(r).toMatch(/text-align\s*:\s*(left|start)/);
    expect(r).toMatch(/(padding-top|margin-top)\s*:\s*var\(--space-5\)|(padding|margin)\s*:\s*var\(--space-5\)\s+[^;]*var\(--space-7\)/);
    expect(r).toMatch(/(padding-bottom|margin-bottom)\s*:\s*var\(--space-7\)|(padding|margin)\s*:\s*var\(--space-5\)\s+[^;]*var\(--space-7\)/);
  });
  it('STORY-090 11.3 the Doctor Mode rule exists and has no clipping property either', () => {
    expect(rule('.disclaimer-footer--doctor').length).toBeGreaterThan(0);
    expect(rule('.disclaimer-footer--doctor')).not.toMatch(FORBIDDEN);
  });
  it('STORY-090 AC5 nothing in the stylesheet clips or hides the footer by another selector (a wrapper, a descendant rule, a media query)', () => {
    const lines = css.split('\n').filter((l) => /disclaimer-footer/.test(l) && !/^\s*\.disclaimer-footer(--calm|--doctor)?\s*\{/.test(l));
    expect(lines).toEqual([]);
  });
});
