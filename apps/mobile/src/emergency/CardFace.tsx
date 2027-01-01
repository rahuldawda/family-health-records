import { useMemo, type ReactNode } from 'react';
import { View, type ViewStyle } from 'react-native';
import { Defs, LinearGradient, Path, Stop, Svg } from 'react-native-svg';
import { cardSize, type Palette } from '@fhr/ui';
import { useThemeColors } from '../appearance.tsx';
import { rosettePath } from './rosette.ts';

/**
 * The card's surface (docs/design/look/components.md section 6): one flat colour, a light line along its top, a darker side below it, and the rosette, drawn in the dark a little lower right and then in the light. All drawing, so TalkBack skips it.
 * `small` is for the corner card, the colour choice and the blank card: fewer curves, no dark copy.
 */
export function CardFace({ width, drawn, at, radius, small, style, theme, children, testID }: {
  width: number; /** The engraving of a small card: how far down it reaches, and the rosette's centre and radius. The large card draws its own (EmergencyCard.tsx). */ drawn?: number; at?: readonly [x: number, y: number, r: number]; radius: number; small?: boolean; style?: ViewStyle;
  /** The colour choice shows every theme; otherwise the one in effect. */ theme?: Palette; children?: ReactNode; testID?: string;
}) {
  const c = useThemeColors(theme);
  const [x, y, r] = at ?? [0, 0, 0];
  const d = useMemo(() => (r > 0 ? rosettePath(x, y, r, !small) : ''), [x, y, r, small]);
  const id = `lit-${theme ?? 'own'}-${small ? 's' : 'l'}`;
  const line = small ? 0.5 : 0.7;
  return (
    // the darker side is the edge of a plate one step below the card
    <View testID={testID} style={{ width, borderRadius: radius, backgroundColor: c.cardSide, paddingBottom: small ? cardSize.sideCorner : cardSize.side, ...style }}>
      <View style={{ flexGrow: 1, borderRadius: radius, backgroundColor: c.card, borderTopWidth: 1, borderTopColor: c.cardEdge, overflow: 'hidden' }}>
        {d === '' || drawn === undefined ? null : (
        <View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ position: 'absolute', left: 0, top: 0 }}>
          <Svg width={width} height={drawn} viewBox={`0 0 ${width} ${drawn}`}>
            <Defs>
              <LinearGradient id={id} gradientUnits="userSpaceOnUse" x1={x - r * 0.7} y1={y - r * 0.7} x2={x + r * 0.3} y2={y + r * 0.3}>
                <Stop offset="0" stopColor={c.cardLit} /><Stop offset="1" stopColor={c.cardPrint} />
              </LinearGradient>
            </Defs>
            {small ? null : <Path d={d} transform="translate(0.8 0.8)" fill="none" stroke={c.cardDark} strokeWidth={line} />}
            <Path d={d} fill="none" stroke={`url(#${id})`} strokeWidth={line} />
          </Svg>
        </View>
        )}
        {children}
      </View>
    </View>
  );
}
