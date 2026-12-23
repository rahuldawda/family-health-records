import { useWindowDimensions } from 'react-native';
import { size, space } from '@fhr/ui';

/** STORY-120: on a phone a name may take two lines. The person button and its room are both two lines high, so what stands below does not move when the name arrives. */
export function usePersonButtonHeight(calm?: boolean): number {
  const { width, fontScale } = useWindowDimensions();
  // 26 and 30: the label's line height below; then its padding and border
  return width < 600 ? Math.max(size.targetMain, 2 * (calm ? 30 : 26) * fontScale + 2 * space[2] + 2) : size.targetMain;
}
