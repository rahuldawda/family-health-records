// What screen tests get for `react-native-svg` when they do not mock it themselves (vitest.config.ts): the real package cannot be loaded under Node.
// Each shape is the plain element of its name. The native-only accessibility props are dropped, as the react-native double drops them, so React does not warn about them.
import { createElement, type ReactNode } from 'react';

const el = (tag: string) => function Shape({ testID, importantForAccessibility: _i, accessibilityElementsHidden: _h, children, ...rest }: Record<string, unknown> & { children?: ReactNode }) {
  return createElement(tag, testID ? { ...rest, 'data-testid': testID } : rest, children);
};
export const Svg = el('svg');
export const Path = el('path');
export const Rect = el('rect');
export const G = el('g');
export const Text = el('text');
export const Circle = el('circle');
// The emergency card's engraving (STORY-132).
export const Defs = el('defs');
export const LinearGradient = el('linearGradient');
export const Stop = el('stop');
export default Svg;
