import type { ComponentProps } from 'react';
import { View } from 'react-native';
import { Text } from '../text.tsx';
import { space } from '@fhr/ui';

/** A decorative mark beside words. The mark is its own element, hidden from TalkBack; the words carry the meaning and the test id. */
export function IconLine({ icon, children, testID, style }: { icon: string; children: string; testID?: string; style: ComponentProps<typeof Text>['style'] }) {
  return (
    <View style={{ flexDirection: 'row', gap: space[2] }}>
      <Text importantForAccessibility="no" accessibilityElementsHidden style={style}>{icon}</Text>
      <Text testID={testID} style={[style, { flex: 1 }]}>{children}</Text>
    </View>
  );
}
