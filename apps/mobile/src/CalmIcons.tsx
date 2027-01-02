import { View } from 'react-native';
import { Path, Svg } from 'react-native-svg';
import { stroke } from '@fhr/ui';
import { useColors } from './kit.tsx';
import { LUCIDE, type IconName } from './lucide.ts';

export type CalmIconName = 'home' | 'reports' | 'trends' | 'settings' | 'look' | 'tick' | 'cloud_off' | 'more';

/** The drawing box of each icon in dp at size 1: the four tab icons are 32, the look and tick icons 24 (docs/design/mobile/calm-mode.md, "Icons"). */
const BASE: Record<CalmIconName, number> = { home: 32, reports: 32, trends: 32, settings: 32, look: 24, tick: 24, cloud_off: 24, more: 32 };
const DRAWN: Record<CalmIconName, IconName> = { home: 'home', reports: 'reports', trends: 'chart', settings: 'settings', look: 'look', tick: 'check', cloud_off: 'offline', more: 'more' };

/** Calm Mode's icons: the drawings of the look (OD-068) in Calm's own sizes. One colour (that of the word beside them), hidden from TalkBack; the word is the label. They do not follow the font scale. */
export function CalmIcon({ name, color, size }: { name: CalmIconName; color?: string; size?: number }) {
  const c = useColors();
  const box = size ?? BASE[name];
  return (
    <View testID={`calm-icon-${name}`} importantForAccessibility="no" accessibilityElementsHidden style={{ width: box, height: box }}>
      <Svg width={box} height={box} viewBox="0 0 24 24"><Path d={LUCIDE[DRAWN[name]]} fill="none" stroke={color ?? c.primary} strokeWidth={stroke.icon} strokeLinecap="round" strokeLinejoin="round" /></Svg>
    </View>
  );
}
