import { StyleSheet, View } from 'react-native';
import { Text } from '../text.tsx';
import { radius, space, typeCalm } from '@fhr/ui';
import { useColors, useScale } from '../kit.tsx';
import { asText, useRegular } from '../regular-sizes.tsx';

/** A chip with an icon and words (never colour only). The icon is hidden from TalkBack; the words carry the meaning and the test id. */
export function Pill({ icon, children, testID }: { icon: string; children: string; testID?: string }) {
  const c = useColors();
  const calm = useScale().calm;
  const caption = useRegular().type.caption;
  // Calm: the words of a status are Calm body size (22) in a chip at least 48 dp tall; Standard keeps the small chip.
  const text = calm ? { fontSize: typeCalm.body.size, lineHeight: typeCalm.body.lineHeight } : asText(caption);
  return (
    <View style={[styles.pill, calm ? styles.calmPill : null, { backgroundColor: c.surfaceContainer }]}>
      <Text importantForAccessibility="no" accessibilityElementsHidden style={[text, { color: c.onSurface }]}>{icon}</Text>
      <Text testID={testID} style={[text, { color: c.onSurface, flexShrink: 1 }]}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { flexDirection: 'row', alignSelf: 'flex-start', gap: space[1], marginTop: space[1], marginRight: space[2], paddingHorizontal: space[3], borderRadius: radius.full },
  calmPill: { minHeight: 48, alignItems: 'center' },
});
