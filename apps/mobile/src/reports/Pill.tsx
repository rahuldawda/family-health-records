import { StyleSheet, Text, View } from 'react-native';
import { radius, space, type } from '@fhr/ui';
import { useColors } from '../kit.tsx';

/** A chip with an icon and words (never colour only). The icon is hidden from TalkBack; the words carry the meaning and the test id. */
export function Pill({ icon, children, testID }: { icon: string; children: string; testID?: string }) {
  const c = useColors();
  return (
    <View style={[styles.pill, { backgroundColor: c.surfaceContainer }]}>
      <Text importantForAccessibility="no" accessibilityElementsHidden style={[styles.text, { color: c.onSurface }]}>{icon}</Text>
      <Text testID={testID} style={[styles.text, { color: c.onSurface }]}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { flexDirection: 'row', alignSelf: 'flex-start', gap: space[1], marginTop: space[1], marginRight: space[2], paddingHorizontal: space[3], borderRadius: radius.full },
  text: { fontSize: type.bodySmall.size, lineHeight: type.bodySmall.lineHeight },
});
