import { Pressable, StyleSheet, Text } from 'react-native';
import { radius, space } from '@fhr/ui';
import { useColors, useScale } from '../kit.tsx';

/** An outlined button 64 dp tall in both looks ("Show older reports", contract sections 1 and 5). */
export function BigButton({ label, onPress, testID }: { label: string; onPress: () => void; testID?: string }) {
  const c = useColors();
  const sc = useScale();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} testID={testID} onPress={onPress} style={[styles.button, { borderColor: c.primary }]}>
      <Text style={[sc.label, styles.text, { color: c.primary }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { minHeight: 64, justifyContent: 'center', alignItems: 'center', borderRadius: radius.full, borderWidth: 2, paddingHorizontal: space[5], marginTop: space[4] },
  text: { fontWeight: '500', textAlign: 'center' },
});
