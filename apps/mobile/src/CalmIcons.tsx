import type { ReactNode } from 'react';
import { View } from 'react-native';
import { useColors } from './kit.tsx';

export type CalmIconName = 'home' | 'reports' | 'trends' | 'settings' | 'look' | 'tick' | 'cloud_off' | 'more';

/** The drawing box of each icon in dp at size 1: the four tab icons are 32, the look and tick icons 24 (docs/design/mobile/calm-mode.md, "Icons"). */
const BASE: Record<CalmIconName, number> = { home: 32, reports: 32, trends: 32, settings: 32, look: 24, tick: 24, cloud_off: 24, more: 32 };

/**
 * Calm Mode icons drawn from plain Views: no library, no font glyph, no text. One colour (the colour of the word beside them), hidden from TalkBack;
 * the word is the label. `size` scales every number; it does not follow the font scale.
 */
export function CalmIcon({ name, color, size }: { name: CalmIconName; color?: string; size?: number }) {
  const c = useColors();
  const col = color ?? c.primary;
  const box = size ?? BASE[name];
  const k = box / BASE[name];
  const n = (v: number) => v * k;
  const abs = (left: number, top: number, w: number, h: number, extra: object = {}) => ({ position: 'absolute' as const, left: n(left), top: n(top), width: n(w), height: n(h), ...extra });
  const bw = n(3);
  let parts: ReactNode;
  if (name === 'home') {
    parts = (
      <>
        <View style={abs(8, 5, 16, 16, { borderTopWidth: bw, borderLeftWidth: bw, borderColor: col, transform: [{ rotate: '45deg' }] })} />
        <View style={abs(5, 15, 22, 14, { borderLeftWidth: bw, borderRightWidth: bw, borderBottomWidth: bw, borderColor: col, borderBottomLeftRadius: n(4), borderBottomRightRadius: n(4) })} />
        <View style={abs(13, 20, 6, 9, { backgroundColor: col })} />
      </>
    );
  } else if (name === 'reports') {
    parts = (
      <>
        <View style={abs(5, 2, 22, 28, { borderWidth: bw, borderColor: col, borderRadius: n(4) })} />
        <View style={abs(10, 9, 12, 3, { backgroundColor: col, borderRadius: n(1.5) })} />
        <View style={abs(10, 15, 12, 3, { backgroundColor: col, borderRadius: n(1.5) })} />
        <View style={abs(10, 21, 7, 3, { backgroundColor: col, borderRadius: n(1.5) })} />
      </>
    );
  } else if (name === 'trends') {
    parts = (
      <>
        <View style={abs(2, 2, 28, 26, { borderLeftWidth: bw, borderBottomWidth: bw, borderColor: col })} />
        {[[9, 9], [16, 15], [23, 21]].map(([left, h]) => <View key={left} style={abs(left!, 24 - h!, 5, h!, { backgroundColor: col, borderRadius: n(1) })} />)}
      </>
    );
  } else if (name === 'settings') {
    parts = (
      <>
        <View style={abs(7, 7, 18, 18, { borderWidth: n(4), borderColor: col, borderRadius: n(9) })} />
        {[0, 45, 90, 135].map((deg) => (
          <View key={deg} style={abs(0, 0, 32, 32, { transform: [{ rotate: `${deg}deg` }] })}>
            <View style={abs(13.5, 0, 5, 7, { backgroundColor: col, borderRadius: n(1) })} />
            <View style={abs(13.5, 25, 5, 7, { backgroundColor: col, borderRadius: n(1) })} />
          </View>
        ))}
      </>
    );
  } else if (name === 'more') {
    parts = <>{[3, 13, 23].map((left) => <View key={left} style={abs(left, 13, 6, 6, { backgroundColor: col, borderRadius: n(3) })} />)}</>;
  } else if (name === 'look') {
    parts = (
      <View style={abs(0, 0, 24, 24, { borderWidth: bw, borderColor: col, borderRadius: n(12), overflow: 'hidden' })}>
        <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: n(9), backgroundColor: col }} />
      </View>
    );
  } else if (name === 'cloud_off') {
    // A cloud outline (a low rounded body and one bump) with a slash across it.
    parts = (
      <>
        <View style={abs(2, 11, 20, 9, { borderWidth: bw, borderColor: col, borderRadius: n(4.5) })} />
        <View style={abs(6, 4, 12, 12, { borderWidth: bw, borderColor: col, borderRadius: n(6) })} />
        <View style={abs(10.5, -1, 3, 26, { backgroundColor: col, borderRadius: n(1), transform: [{ rotate: '-45deg' }] })} />
      </>
    );
  } else {
    parts = <View style={abs(7, 1, 10, 18, { borderRightWidth: bw, borderBottomWidth: bw, borderColor: col, transform: [{ rotate: '45deg' }] })} />;
  }
  return <View testID={`calm-icon-${name}`} importantForAccessibility="no" accessibilityElementsHidden style={{ width: box, height: box }}>{parts}</View>;
}
