import { View } from 'react-native';

export type SummaryGlyphName = 'trending_up' | 'trending_down' | 'trending_flat' | 'cloud_off' | 'pending_actions' | 'info';

/** The summary's icons, drawn from plain Views (no font glyph, no text), as the status icons are. One colour; hidden from TalkBack: the words beside them carry the meaning. */
export function SummaryGlyph({ name, color, size, testID }: { name: SummaryGlyphName; color: string; size: number; testID: string }) {
  const k = size / 24;
  const n = (v: number) => v * k;
  const abs = (left: number, top: number, w: number, h: number, extra: object = {}) => ({ position: 'absolute' as const, left: n(left), top: n(top), width: n(w), height: n(h), ...extra });
  const bw = n(2.5);
  let parts;
  if (name === 'trending_flat') {
    parts = (<><View style={abs(2, 11, 17, 2.5, { backgroundColor: color })} /><View style={abs(13, 7, 9, 9, { borderTopWidth: bw, borderRightWidth: bw, borderColor: color, transform: [{ rotate: '45deg' }] })} /></>);
  } else if (name === 'trending_up') {
    parts = (<><View style={abs(2, 11, 17, 2.5, { backgroundColor: color, transform: [{ rotate: '-35deg' }] })} /><View style={abs(11, 4, 9, 9, { borderTopWidth: bw, borderRightWidth: bw, borderColor: color, transform: [{ rotate: '0deg' }] })} /></>);
  } else if (name === 'trending_down') {
    parts = (<><View style={abs(2, 11, 17, 2.5, { backgroundColor: color, transform: [{ rotate: '35deg' }] })} /><View style={abs(11, 11, 9, 9, { borderBottomWidth: bw, borderRightWidth: bw, borderColor: color })} /></>);
  } else if (name === 'cloud_off') {
    parts = (<><View style={abs(2, 8, 20, 11, { borderWidth: bw, borderColor: color, borderRadius: n(6) })} /><View style={abs(0, 11, 24, 2.5, { backgroundColor: color, transform: [{ rotate: '45deg' }] })} /></>);
  } else if (name === 'info') {
    parts = (<><View style={abs(2, 2, 20, 20, { borderWidth: bw, borderColor: color, borderRadius: n(10) })} /><View style={abs(11, 7, 2.5, 2.5, { backgroundColor: color })} /><View style={abs(11, 11, 2.5, 6, { backgroundColor: color })} /></>);
  } else {
    parts = (<><View style={abs(4, 3, 14, 18, { borderWidth: bw, borderColor: color, borderRadius: n(2) })} /><View style={abs(12, 12, 10, 10, { borderWidth: bw, borderColor: color, borderRadius: n(5) })} /></>);
  }
  return <View testID={testID} accessibilityElementsHidden importantForAccessibility="no" style={{ width: size, height: size }}>{parts}</View>;
}
