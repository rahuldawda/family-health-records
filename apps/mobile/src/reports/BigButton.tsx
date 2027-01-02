import { Pressable, StyleSheet } from 'react-native';
import { Text } from '../text.tsx';
import { space } from '@fhr/ui';
import { useRadius } from '../regular-sizes.tsx';
import { Button, useColors, useScale } from '../kit.tsx';

/** An outlined button as high as a main button ("Show older reports", contract sections 1 and 5). */
export function BigButton({ label, onPress, testID }: { label: string; onPress: () => void; testID?: string }) {
  const radius = useRadius();
  const c = useColors();
  const sc = useScale();
  if (sc.look) return <Button kind="outlined" testID={testID} label={label} onPress={onPress} />;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} testID={testID} onPress={onPress} style={[styles.button, { borderRadius: radius.lg }, { minHeight: sc.buttonMin, borderColor: c.primary }]}>
      <Text style={[sc.label, styles.text, { color: c.primary }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { justifyContent: 'center', alignItems: 'center', borderWidth: 2, paddingHorizontal: space[5], marginTop: space[4] },
  text: { fontWeight: '500', textAlign: 'center' },
});
