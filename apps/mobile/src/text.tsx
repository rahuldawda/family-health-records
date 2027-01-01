// STORY-132: the app's Text and TextInput. In Standard they use the two fonts of the look (docs/design/look/components.md section 7); a person in Calm keeps the phone's own font. Everything else is React Native's.
// A screen gives a size and a weight as before. From 24 up it is the display font, below it the text font; a style with `phoneNumber` from `textFamily` keeps the text font at any size.
import { createContext, useContext, type ComponentRef, type Ref } from 'react';
import { Text as PlainText, TextInput as PlainTextInput, type TextInputProps, type TextProps, type TextStyle } from 'react-native';
import { fontFamily, typeLook } from '@fhr/ui';
import { useInCalm } from './regular-sizes.tsx';

const F = fontFamily.android;
/** For a number to dial, which is large and never in the display font. */
export const textFamily = { fontFamily: F.text } as const;

type Loose = TextStyle | false | null | undefined | readonly Loose[];
const flat = (s: unknown): TextStyle => (Array.isArray(s) ? Object.assign({}, ...s.map(flat)) : s && typeof s === 'object' ? (s as TextStyle) : {});

/** The font file for a style. The fonts have no bold: 500 is the strongest, and a bold made up by the phone is smudged, so the file carries the weight and the style says 400. */
export function fontFor(style: Loose, inherits: boolean): TextStyle | null {
  const s = flat(style);
  if (s.fontFamily !== undefined && s.fontFamily !== F.text) return null;
  const strong = Number(s.fontWeight === 'bold' ? 700 : s.fontWeight ?? 400) >= 500;
  const size = s.fontSize;
  // a word inside a sentence: the font of the sentence, unless it says something about itself
  if (inherits && size === undefined && !strong) return null;
  if (s.fontFamily === undefined && size !== undefined && size >= typeLook.title.size) return { fontFamily: F.display, fontWeight: '400' };
  return { fontFamily: strong ? F.textMedium : F.text, fontWeight: '400' };
}

/** An array stays an array and an object an object, so that what a screen gave can still be read from it. */
const withFont = <S,>(style: S, font: TextStyle | null): S => (!font ? style : Array.isArray(style) ? [...(style as unknown[]), font] : { ...flat(style), ...font }) as S;

const InsideText = createContext(false);
/** Screen tests call components as plain functions; then there is no context. */
const useCalmOrNone = (): boolean => { try { return useInCalm(); } catch { return false; } };
const useInside = (): boolean => { try { return useContext(InsideText) === true; } catch { return false; } };
function useFont(style: unknown): TextStyle | null {
  const inCalm = useCalmOrNone();
  const inside = useInside();
  return inCalm ? null : fontFor(style as Loose, inside);
}

export function Text({ ref, ...p }: TextProps & { ref?: Ref<ComponentRef<typeof PlainText>> }) {
  const font = useFont(p.style);
  return <InsideText.Provider value><PlainText ref={ref} {...p} style={withFont(p.style, font)} /></InsideText.Provider>;
}

export function TextInput({ ref, ...p }: TextInputProps & { ref?: Ref<ComponentRef<typeof PlainTextInput>> }) {
  const font = useFont(p.style);
  return <PlainTextInput ref={ref} {...p} style={withFont(p.style, font)} />;
}
