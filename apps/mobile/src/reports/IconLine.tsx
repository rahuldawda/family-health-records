import type { ComponentProps } from 'react';
import { View } from 'react-native';
import { Text } from '../text.tsx';
import { space } from '@fhr/ui';
import { Icon, type IconName } from '../Icon.tsx';
import { useLook } from '../look.ts';

/** A decorative mark beside words. The mark is its own element, hidden from TalkBack; the words carry the meaning and the test id. */
export function IconLine({ icon, name, children, testID, style }: { icon: string; /** The look: the icon in place of the typed sign. */ name?: IconName; children: string; testID?: string; style: ComponentProps<typeof Text>['style'] }) {
  const look = useLook();
  if (look && name) return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space[3] }}>
      <Icon name={name} />
      <Text testID={testID} style={[style, { flex: 1 }]}>{children}</Text>
    </View>
  );
  return (
    <View style={{ flexDirection: 'row', gap: space[2] }}>
      <Text importantForAccessibility="no" accessibilityElementsHidden style={style}>{icon}</Text>
      <Text testID={testID} style={[style, { flex: 1 }]}>{children}</Text>
    </View>
  );
}
