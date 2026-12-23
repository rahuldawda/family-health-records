import { useWindowDimensions } from 'react-native';

/**
 * Large text (STORY-073 AC3, NAVIGATION sections 4 and 5): at font scale 1.15 or more, or a window narrower than 20 text units (320 dp times the font
 * scale), a row of tabs could not hold the words without splitting them.
 */
export function largeTextFor(width: number, fontScale: number): boolean {
  return fontScale >= 1.15 || width < 320 * fontScale;
}
export function useLargeText(): boolean {
  const { width, fontScale } = useWindowDimensions();
  return largeTextFor(width, fontScale);
}
