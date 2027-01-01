// The phone's text size for everything inside the app's window (app/index.tsx). A new text size no longer makes the screen anew (plugins/with-font-scale.ts), so what was decided from a drawn line has to follow it.
// A context, so that a screen can be drawn without it in tests: then it is 1 (normal).
import { createContext, useContext, useState, type ReactNode } from 'react';
import { useWindowDimensions, type TextLayoutEvent, type TextProps } from 'react-native';
import { Text } from './text.tsx';
import { wordSplit } from './review/word-split.ts';

const TextScale = createContext(1);
export function TextScaleProvider({ children }: { children: ReactNode }) {
  return <TextScale.Provider value={useWindowDimensions().fontScale}>{children}</TextScale.Provider>;
}

/**
 * True once the phone had to cut a word of `text` at this text size: it is then drawn smaller (design, sections 146 to 153). Back at a smaller text size it is drawn large and looked at again. The new size and the lines drawn
 * with it can arrive in either order, so a cut also counts for every larger size: a name may stay small for once, but it is never left cut.
 */
export function useWordCut(text: string) {
  const scale = useContext(TextScale);
  const [cut, setCut] = useState<{ text: string; scale: number } | null>(null);
  const mine = cut?.text === text ? cut : null;
  if (mine && scale > mine.scale) setCut({ text, scale });
  return { cut: !!mine && scale >= mine.scale, onTextLayout: (e: TextLayoutEvent) => { if (wordSplit(e.nativeEvent.lines)) setCut({ text, scale }); } };
}

/**
 * For words with a button or a picture beside them in a row that wraps: they take at least `points` of text width, so at large text what stands beside them goes under them and the words are not squeezed until one is cut in two.
 * A width and neither `flexBasis` nor `flexShrink`: React Native's layout ignores the basis of the only child that grows and shrinks, and keeps an old one when the text size changes (see the tab bar in kit.tsx).
 */
export function useWordsRoom(points: number) {
  return { flexGrow: 1, width: points * useContext(TextScale), maxWidth: '100%' } as const;
}

/** The phone's text size against the normal one, for a drawing that has to leave room for words. */
export const useTextScale = (): number => useContext(TextScale);

/** A Text with that room, for a screen that cannot ask for it itself. */
export function RoomyText({ points, style, ...rest }: TextProps & { points: number }) {
  return <Text {...rest} style={[style, useWordsRoom(points)]} />;
}
