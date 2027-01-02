// STORY-090 AC1, AC3, AC5 (mobile, S5-B1): the disclaimer footer on Android. Wording from packages/i18n/locales/en/disclaimer.json, never repeated here. Rules: docs/design/NAVIGATION.md 11.3 and the shared spec
// disclaimerFooterSpec of @fhr/ui. AC5: at 200% font scale it wraps and stays readable: the text takes the system font scale (allowFontScaling is not turned off, no cap on the multiplier), has no line limit,
// no ellipsis, no shrink-to-fit and no fixed height. Code under test: apps/mobile/src/DisclaimerFooter.tsx, DisclaimerFooter({ mode? }) -> one <Text testID="disclaimer-footer">, no other props, no data.
// The Text is a recording double here, so the props the screen gets are what is asserted. Each value screen adds itself to the AC3 list in its own PR. Contract: docs/testing/s5/S5-B1.md
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createElement, type ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { color, disclaimerFooterSpec, space, type, typeCalm, typeDoctor } from '@fhr/ui';

vi.mock('react-native', () => {
  const flatten = (s: unknown): Record<string, unknown> => (Array.isArray(s) ? Object.assign({}, ...s.map(flatten)) : s && typeof s === 'object' ? { ...(s as object) } : {});
  const rec = (tag: string) => (props: Record<string, unknown> & { children?: ReactNode }) => {
    const { children, testID, ...others } = props;
    return createElement(tag, { 'data-testid': testID as string | undefined, 'data-props': JSON.stringify({ ...others, style: flatten(others.style) }) }, children);
  };
  return { Text: rec('p'), View: rec('div'), Pressable: rec('a'), ScrollView: rec('div'), StyleSheet: { create: <T,>(s: T) => s, flatten }, Platform: { OS: 'android', select: (o: Record<string, unknown>) => o.android ?? o.default }, useColorScheme: () => 'light', useWindowDimensions: () => ({ width: 360, height: 800, scale: 1, fontScale: 2 }), PixelRatio: { getFontScale: () => 2 } };
});
vi.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
const { DisclaimerFooter } = await import('../src/DisclaimerFooter.tsx');

const wording = (JSON.parse(readFileSync(resolve(import.meta.dirname, '../../../packages/i18n/locales/en/disclaimer.json'), 'utf8')) as { disclaimer: { footer: string } }).disclaimer.footer;
const look = (JSON.parse(readFileSync(resolve(import.meta.dirname, '../../../packages/i18n/locales/en/look.json'), 'utf8')) as { look: { disclaimer: string; readMore: string } }).look;
/** Standard and Calm: the short words of compliance (1 January 2027), and "Read more". Doctor Mode: all of it. */
const short = [look.disclaimer, look.readMore].join(' ');
const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>);
const decode = (s: string) => s.replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, '&');
function footer(html: string): { props: Record<string, unknown> & { style: Record<string, unknown> }; text: string } {
  const m = /<p data-testid="disclaimer-footer" data-props="([^"]*)">([\s\S]*?)<\/p>/.exec(html);
  if (!m) throw new Error('no footer in ' + html.slice(0, 200));
  return { props: JSON.parse(decode(m[1]!)), text: decode(m[2]!.replace(/<[^>]+>/g, '')) };
}

describe('STORY-090 AC1 and AC3 the footer says the catalogue string and nothing else', () => {
  it('STORY-090 AC1 one Text with test id disclaimer-footer, whose content is the short text of look.json with "Read more"; it still says what it is not, and to ask a doctor', () => {
    const html = render(<DisclaimerFooter />);
    expect(html.split('data-testid="disclaimer-footer"').length - 1).toBe(1);
    expect(footer(html).text).toBe(short);
    for (const re of [/not a medical device/i, /consult a doctor/i]) expect(short).toMatch(re);
  });
  it('STORY-090 AC3 it needs no data and no props: it draws on a screen with no values yet, offline', () => {
    expect(() => render(<DisclaimerFooter />)).not.toThrow();
  });
  it('STORY-090 AC3 its words are plain text; they lie in one link, whose name is the words and where "Read more" leads', () => {
    const { props } = footer(render(<DisclaimerFooter />));
    expect(String(props.accessibilityRole ?? 'text')).not.toMatch(/header|button|link|alert/);
    for (const k of ['accessibilityLabel', 'accessibilityLiveRegion', 'importantForAccessibility', 'accessible', 'onPress', 'selectable']) expect(props[k], k).toBeUndefined();
    expect(props.accessibilityElementsHidden).not.toBe(true);
    const link = JSON.parse(decode(/<a data-testid="disclaimer-more" data-props="([^"]*)">/.exec(render(<DisclaimerFooter />))![1]!)) as Record<string, unknown>;
    expect([link['accessibilityRole'], link['accessibilityLabel']]).toEqual(['link', `${look.disclaimer} Read more about this app`]);
  });
  it('STORY-090 AC3 Calm Mode draws the same words, and Doctor Mode the whole text, with no link', () => {
    expect(footer(render(<DisclaimerFooter mode="calm" />)).text).toBe(short);
    expect(footer(render(<DisclaimerFooter mode="doctor" />)).text).toBe(wording);
    expect(render(<DisclaimerFooter mode="doctor" />)).not.toContain('disclaimer-more');
  });
});

describe('STORY-090 AC5 at 200% font scale it wraps and stays readable', () => {
  it('STORY-090 AC5 the text scales with the system font: allowFontScaling is not off, there is no maxFontSizeMultiplier', () => {
    const { props } = footer(render(<DisclaimerFooter />));
    expect(props.allowFontScaling).not.toBe(false);
    expect(props.maxFontSizeMultiplier).toBeUndefined();
  });
  it('STORY-090 AC5 it is never cut: no line limit, no ellipsis, no shrink-to-fit, no minimum scale, no fixed height or width', () => {
    for (const mode of ['standard', 'calm', 'doctor'] as const) {
      const { props } = footer(render(<DisclaimerFooter mode={mode} />));
      for (const k of ['numberOfLines', 'ellipsizeMode', 'adjustsFontSizeToFit', 'minimumFontScale', 'textBreakStrategy']) expect(props[k], `${mode} ${k}`).toBeUndefined();
      for (const k of ['height', 'maxHeight', 'width', 'maxWidth', 'overflow', 'position', 'flexShrink']) expect(props.style[k], `${mode} style.${k}`).toBeUndefined();
    }
  });
  it('STORY-090 AC5 it is full width and left aligned (a plain block in the scrolling content)', () => {
    const { props } = footer(render(<DisclaimerFooter />));
    expect(props.style.textAlign === undefined || props.style.textAlign === 'left').toBe(true);
    expect(props.style.alignSelf === undefined || props.style.alignSelf === 'stretch').toBe(true);
  });
});

describe('STORY-090 NAVIGATION 11.3 the style comes from the tokens', () => {
  it.each([['standard', type.bodySmall], ['calm', typeCalm.bodySmall], ['doctor', typeDoctor.label]] as const)('STORY-090 11.3 %s: font size, line height and weight of its token, colour onSurfaceVariant, space.5 above and space.7 below', (mode, t) => {
    const { props } = footer(render(<DisclaimerFooter mode={mode} />));
    expect(props.style).toMatchObject({ fontSize: t.size, lineHeight: t.lineHeight, color: color.light.onSurfaceVariant });
    // the heavier weight is a font file of its own (STORY-132 AC9)
    expect(props.style.fontFamily === 'FHRText-Medium' ? '500' : String(props.style.fontWeight)).toBe(String(t.weight));
    const above = props.style.paddingTop ?? props.style.marginTop; const below = props.style.paddingBottom ?? props.style.marginBottom;
    expect(above).toBe(space[5]); expect(below).toBe(space[7]);
    expect(disclaimerFooterSpec(mode).textStyle).toEqual(t);
  });
  it('STORY-090 11.3 the footer is not a pinned element: the spec says so', () => {
    expect(disclaimerFooterSpec('standard').pinned).toBe(false);
  });
});
