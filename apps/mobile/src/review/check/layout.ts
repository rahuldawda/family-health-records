import { useWindowDimensions } from 'react-native';

/** From this text size on a group is as small as in Calm. */
const LARGE_TEXT = 1.5;
export interface CheckLayout {
  /** Rows one button ticks: 5, in Calm or with large text 3. */
  group: number;
  /** The letters of the paper: at least as large as text of this size, and no larger than the second. */
  least: number; most: number;
  calm: boolean;
}
export const layoutOf = (calm: boolean, fontScale: number): CheckLayout => ({ group: calm || fontScale >= LARGE_TEXT ? 3 : 5, least: (calm ? 18 : 12) * fontScale, most: (calm ? 20 : 15) * fontScale, calm });
export function useCheckLayout(calm: boolean): CheckLayout {
  const { fontScale } = useWindowDimensions();
  return layoutOf(calm, Math.max(fontScale || 1, 1));
}
