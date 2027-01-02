import { useRef, type ComponentRef } from 'react';
import { Pressable, type StyleProp, type TextStyle, type View, type ViewStyle } from 'react-native';
import { size } from '@fhr/ui';
import { useColors } from './kit.tsx';
import { Text } from './text.tsx';

/** From a value to the page of its report, with its row framed (clinical decision of 2 January 2027): the date, or words, which look like a link and are one. Plain text where there is no way, as when the report was deleted.
 * `spoken` is what TalkBack says: "See on report: <test>, <date>". */
export function SeeLink({ children, spoken, onPress, testID, style, box }: { children: string; spoken: string; /** `node` takes the TalkBack focus back. */ onPress: ((node: unknown) => void) | undefined; testID: string; style: StyleProp<TextStyle>; box?: ViewStyle }) {
  const c = useColors();
  const node = useRef<ComponentRef<typeof View>>(null);
  if (!onPress) return <Text testID={testID} style={[style, box?.marginLeft === undefined ? null : { marginLeft: box.marginLeft }]}>{children}</Text>;
  return (
    <Pressable ref={node} testID={testID} accessibilityRole="link" accessibilityLabel={spoken} onPress={() => onPress(node.current)} style={{ minHeight: size.target, minWidth: size.target, justifyContent: 'center', ...box }}>
      <Text style={[style, { color: c.ink2, textDecorationLine: 'underline' }]}>{children}</Text>
    </Pressable>
  );
}
