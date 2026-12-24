import { useWindowDimensions } from 'react-native';

/**
 * The large title of a screen (STORY-103, design ruling 23 Dec 2026): it follows the person's text scale, but is never more than 16% of the window width, so a word such as "Emergency" is not split.
 * React Native scales `fontSize` and `lineHeight` by the text scale up to `maxFontSizeMultiplier`; where that limit bites, the line is 1.25 times the size. At normal text nothing changes.
 */
export function titleCap(size: number, lineHeight: number, width: number, fontScale: number) {
  const most = Math.max(1, (0.16 * width) / size);
  return { maxFontSizeMultiplier: most, style: { fontSize: size, lineHeight: fontScale > most ? size * 1.25 : lineHeight } };
}
/** The title of a trend whose name the phone cut inside a word (design, sections 146 and 148): medium, 12% of the window width, never under the body text nor over the other titles. */
export function markerTitleCap(size: number, lineHeight: number, body: number, width: number, fontScale: number) {
  const other = titleCap(size, lineHeight, width, fontScale);
  const most = Math.min(other.maxFontSizeMultiplier, Math.max(1, (body * fontScale) / size, (0.12 * width) / size));
  return { maxFontSizeMultiplier: most, style: { fontSize: size, lineHeight: fontScale > most ? size * 1.25 : lineHeight, fontWeight: '500' as const } };
}
export function useTitleCap(size: number, lineHeight: number) {
  const { width, fontScale } = useWindowDimensions();
  return titleCap(size, lineHeight, width, fontScale);
}
