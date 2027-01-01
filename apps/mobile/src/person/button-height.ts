import { useWindowDimensions } from 'react-native';
import { space, typeCalmClose } from '@fhr/ui';
import { regularSizes } from '../regular-sizes.tsx';

/** STORY-120: on a phone a name may take two lines. The person button and its room are both two lines high, so what stands below does not move when the name arrives. */
export function usePersonButtonHeight(calm?: boolean): number {
  const { width, fontScale } = useWindowDimensions();
  const reg = regularSizes(calm === true);
  const line = (calm ? typeCalmClose : reg.close).body.lineHeight;
  // two lines of the label, then its padding and border
  return width < 600 ? Math.max(reg.main, 2 * line * fontScale + 2 * space[2] + 2) : reg.main;
}
