import { View } from 'react-native';
import { Path, Svg } from 'react-native-svg';
import { icon, space, stroke } from '@fhr/ui';
import { useColors } from './kit.tsx';
import { useTextScale } from './text-scale.tsx';
import { LUCIDE, type IconName } from './lucide.ts';

export type { IconName };
/** The arrow at the end of a row (or of a line that opens something). The drawing has air at its right; the arrow is moved by it, so its point stands on the page's edge. */
export function EndArrow({ color, testID, gap = space[3] }: { color?: string; testID?: string; gap?: number }) {
  const c = useColors();
  const air = 5 * Math.min(Math.max(useTextScale(), 1), 1.6);
  return <View testID={testID} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ marginLeft: gap, marginRight: -air }}><Icon name="next" small color={color ?? c.ink3} /></View>;
}
/** An icon of the look (STORY-132): 20 with a line of 1.5, `small` 16 with 1.875. A drawing beside words, so TalkBack skips it. */
export function Icon({ name, color, small, testID }: { name: IconName; color?: string; small?: boolean; testID?: string }) {
  const c = useColors();
  // it grows with the words beside it
  const box = (small ? icon.small : icon.normal) * Math.min(Math.max(useTextScale(), 1), 1.6);
  return (
    <Svg testID={testID} width={box} height={box} viewBox="0 0 24 24" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Path d={LUCIDE[name]} fill="none" stroke={color ?? c.ink} strokeWidth={small ? stroke.iconSmall : stroke.icon} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
