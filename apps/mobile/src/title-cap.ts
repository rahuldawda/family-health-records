import { useWindowDimensions } from 'react-native';

/**
 * The large title of a screen (STORY-103, design ruling 23 Dec 2026): it follows the person's text scale, but is never more than 16% of the window width, so a word such as "Emergency" is not split.
 * React Native scales `fontSize` and `lineHeight` by the text scale up to `maxFontSizeMultiplier`; where that limit bites, the line is 1.25 times the size. At normal text nothing changes.
 */
export function titleCap(size: number, lineHeight: number, width: number, fontScale: number) {
  const most = Math.max(1, (0.16 * width) / size);
  return { maxFontSizeMultiplier: most, style: { fontSize: size, lineHeight: fontScale > most ? size * 1.25 : lineHeight } };
}
export function useTitleCap(size: number, lineHeight: number) {
  const { width, fontScale } = useWindowDimensions();
  return titleCap(size, lineHeight, width, fontScale);
}
