// STORY-132: the rows that several pages share, drawn once in the look: a person (Family, the choice of a person, the list of emergency cards) and a field that is changed on a sheet of its own (docs/design/look/components.md).
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { space } from '@fhr/ui';
import { EndArrow, Icon } from './Icon.tsx';
import { Avatar, useColors, useScale } from './kit.tsx';
import { stillPress } from './still-press.ts';
import { Text } from './text.tsx';

/** One person: the initials, the name in 15, what belongs to it under it in 13, and something at the right. One stop for TalkBack, which reads `label`. */
export function PersonRow({ testID, name, you, mark, lines, right, label, off, selected, selectedTestID, onPress }: {
  testID: string; name: string; /** "(you)" */ you?: string; /** A sign in place of the initials. */ mark?: string;
  /** Under the name: the age, and what has to be said of this person. */ lines?: readonly { text: string; testID?: string }[];
  right?: string; label: string; /** Cannot be chosen now. */ off?: boolean; /** In a list where one is chosen: a tick at the right. */ selected?: boolean; selectedTestID?: string; onPress: () => void;
}) {
  const c = useColors();
  const sc = useScale();
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ ...(selected === undefined ? null : { selected }), disabled: off === true }} {...stillPress(onPress)} style={{ minHeight: 64, flexDirection: 'row', alignItems: 'center', paddingVertical: space[2] }}>
      <Avatar name={name} mark={mark} off={off} />
      <View style={{ flexGrow: 1, flexShrink: 1 }}>
        <Text style={{ ...sc.body, color: off ? c.ink3 : c.ink }}>{name}{you ? <Text style={{ color: c.ink3 }}>{` ${you}`}</Text> : null}</Text>
        {lines?.map((l, i) => <Text key={l.testID ?? i} testID={l.testID} style={{ ...sc.small, color: i === 0 ? c.ink3 : c.ink2 }}>{l.text}</Text>)}
      </View>
      {right ? <Text style={{ ...sc.small, color: c.ink2, marginLeft: space[2] }}>{right}</Text> : null}
      {selected ? <View testID={selectedTestID} style={{ marginLeft: space[2] }}><Icon name="check" /></View> : null}
    </Pressable>
  );
}

/** A field that is changed on a sheet: its name in 13 and its value in 15, a word and the arrow at the right. The whole row is the button; TalkBack hears the name, the value and then `hint`. */
export function ValueRow({ testID, valueTestID, label, value, right, rightTestID, hint, disabled, nodeRef, onPress }: {
  testID: string; valueTestID?: string; /** Left out where the value says it ("For Asha"). */ label?: string; value: string; right?: string; rightTestID?: string; /** What a press does. */ hint?: string; disabled?: boolean; nodeRef?: (node: unknown) => void; onPress: () => void;
}): ReactNode {
  const c = useColors();
  const sc = useScale();
  return (
    <Pressable ref={nodeRef} testID={testID} accessibilityRole="button" accessibilityLabel={[label, value, right].filter(Boolean).join(', ')} accessibilityHint={hint} accessibilityState={{ disabled: disabled === true }} {...stillPress(disabled ? undefined : onPress)}
      style={{ minHeight: 60, flexDirection: 'row', alignItems: 'center', paddingVertical: space[2], borderBottomWidth: 1, borderBottomColor: c.line }}>
      <View style={{ flexGrow: 1, flexShrink: 1 }}>
        {label ? <Text style={{ ...sc.small, color: c.ink2 }}>{label}</Text> : null}
        <Text testID={valueTestID} style={{ ...sc.body, color: disabled ? c.ink3 : c.ink }}>{value}</Text>
      </View>
      {right ? <Text testID={rightTestID} style={{ ...sc.small, color: c.ink2, marginLeft: space[3] }}>{right}</Text> : null}
      <EndArrow />
    </Pressable>
  );
}
