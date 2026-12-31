// The app draws edge to edge (targetSdk 36), so a page's text scrolls up behind the phone's clock and battery. This strip in the page's own colour lies over that area, on every screen: the text goes out of sight there and the
// clock stays readable. Nothing to press and nothing for TalkBack. A sheet or a full window (`Modal`) is drawn above it.
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from './appearance.tsx';

export function StatusBarShade() {
  const c = useColors();
  const { top } = useSafeAreaInsets();
  if (top <= 0) return null;
  return <View pointerEvents="none" importantForAccessibility="no-hide-descendants" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: top, backgroundColor: c.surface }} />;
}
