import type { ComponentRef, ReactNode, RefObject } from 'react';
import { Pressable, View } from 'react-native';
import { Text, TextInput } from '../text.tsx';
import { space } from '@fhr/ui';
import { useRadius } from '../regular-sizes.tsx';
import { ChoiceMark, useColors, useScale } from '../kit.tsx';
import { fieldBox, fieldLabel, flatRow } from '../look-forms.ts';
import { FocusOnOpen } from '../focus-on-open.ts';
import { stillPress } from '../still-press.ts';
import { ScrollOverField } from '../scroll-over-field.ts';

/** A labelled number or text field. No autofill service is offered the numbers; a numeric keyboard for values. */
export function ReviewField({ inputRef, ...p }: { label: string; value: string; onChangeText: (v: string) => void; testID: string; /** The most letters it takes. */ max?: number; numeric?: boolean; invalid?: boolean; hint?: string; hintTestID?: string; /** The keyboard opens by itself when the field appears. */ focusOnOpen?: boolean; error?: ReactNode; inputRef?: RefObject<ComponentRef<typeof TextInput> | null> }) {
  const radius = useRadius();
  const c = useColors();
  const sc = useScale();
  const input = (
    <TextInput
      ref={inputRef} testID={p.testID} accessibilityLabel={p.label} value={p.value} onChangeText={p.onChangeText} maxLength={p.max} keyboardType={p.numeric ? 'decimal-pad' : 'default'} autoComplete="off" importantForAutofill="no" autoCapitalize="none" autoCorrect={false}
      style={{ minHeight: sc.buttonMin, fontSize: sc.body.fontSize, color: c.onSurface, borderRadius: radius.lg, borderWidth: 2, borderColor: p.invalid ? c.error : c.outline, paddingHorizontal: space[3], ...(sc.look ? fieldBox(c, p.invalid) : null) }}
    />
  );
  return (
    <View>
      <Text style={[sc.body, { color: c.onSurface, marginTop: space[3], marginBottom: space[1], fontWeight: '700' }, sc.look ? { ...fieldLabel(c), fontWeight: '400' } : null]}>{p.label}</Text>
      <ScrollOverField>{p.focusOnOpen ? <FocusOnOpen open>{input}</FocusOnOpen> : input}</ScrollOverField>
      {p.hint ? <Text testID={p.hintTestID} style={[sc.body, { color: c.onSurfaceVariant, marginTop: space[1] }]}>{p.hint}</Text> : null}
      {p.error}
    </View>
  );
}

/** One choice of a list (the units), the main height (Calm 64), with its tick as a word-less mark and the state for TalkBack. */
export function ChoiceRow({ label, selected, onPress, testID, spoken }: { label: string; selected: boolean; onPress: () => void; testID: string; /** What TalkBack reads instead of the label. */ spoken?: string }) {
  const radius = useRadius();
  const c = useColors();
  const sc = useScale();
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ selected }} accessibilityLabel={spoken ?? label} testID={testID} {...stillPress(onPress)}
      style={{ minHeight: sc.buttonMin, justifyContent: 'center', paddingHorizontal: space[3], marginTop: space[1], borderWidth: 2, borderRadius: radius.md, borderColor: selected ? c.primary : c.outlineVariant, backgroundColor: selected ? c.primaryContainer : 'transparent', ...(sc.look ? { ...flatRow, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', marginTop: 0 } : null) }}>
      {sc.look ? <ChoiceMark on={selected} round /> : null}
      <Text style={[sc.body, { color: c.onSurface }, sc.look ? { flexShrink: 1 } : null]}>{label}</Text>
    </Pressable>
  );
}

export function ErrorLine({ children, testID, quiet }: { children: ReactNode; testID: string; /** TalkBack is moved to it instead. */ quiet?: boolean }) {
  const c = useColors();
  const sc = useScale();
  return <Text testID={testID} accessibilityRole={quiet ? undefined : 'alert'} accessibilityLiveRegion={quiet ? 'none' : 'polite'} style={[sc.body, { color: c.error, marginTop: space[1] }]}>{children}</Text>;
}
