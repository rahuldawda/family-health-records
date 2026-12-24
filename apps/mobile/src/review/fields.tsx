import { useRef, type ComponentRef, type ReactNode, type RefObject } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { radius, size, space } from '@fhr/ui';
import { useColors, useScale } from '../kit.tsx';
import { useFocusOnOpen } from '../focus-on-open.ts';
import { stillPress } from '../still-press.ts';

/** A labelled number or text field. No autofill service is offered the numbers; a numeric keyboard for values. */
export function ReviewField({ inputRef, ...p }: { label: string; value: string; onChangeText: (v: string) => void; testID: string; numeric?: boolean; invalid?: boolean; hint?: string; hintTestID?: string; /** The keyboard opens by itself when the field appears. */ focusOnOpen?: boolean; /** In a sheet: not before the sheet's window has the focus (`useSheetHasFocus`). */ sheetHasFocus?: boolean; error?: ReactNode; inputRef?: RefObject<ComponentRef<typeof TextInput> | null> }) {
  const c = useColors();
  const sc = useScale();
  const own = useRef<ComponentRef<typeof TextInput>>(null);
  const field = inputRef ?? own;
  const onLayout = useFocusOnOpen(field, !!p.focusOnOpen, p.sheetHasFocus ?? true);
  return (
    <View>
      <Text style={[sc.body, { color: c.onSurface, marginTop: space[3], marginBottom: space[1], fontWeight: '700' }]}>{p.label}</Text>
      <TextInput
        ref={field} onLayout={onLayout} testID={p.testID} accessibilityLabel={p.label} value={p.value} onChangeText={p.onChangeText} keyboardType={p.numeric ? 'decimal-pad' : 'default'} autoComplete="off" importantForAutofill="no" autoCapitalize="none" autoCorrect={false}
        style={{ minHeight: sc.calm ? size.targetCalm : size.targetMain, fontSize: sc.body.fontSize, color: c.onSurface, borderRadius: radius.lg, borderWidth: 2, borderColor: p.invalid ? c.error : c.outline, paddingHorizontal: space[3] }}
      />
      {p.hint ? <Text testID={p.hintTestID} style={[sc.body, { color: c.onSurfaceVariant, marginTop: space[1] }]}>{p.hint}</Text> : null}
      {p.error}
    </View>
  );
}

/** One choice of a list (the units), 56 dp (Calm 64), with its tick as a word-less mark and the state for TalkBack. */
export function ChoiceRow({ label, selected, onPress, testID, spoken }: { label: string; selected: boolean; onPress: () => void; testID: string; /** What TalkBack reads instead of the label. */ spoken?: string }) {
  const c = useColors();
  const sc = useScale();
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ selected }} accessibilityLabel={spoken ?? label} testID={testID} {...stillPress(onPress)}
      style={{ minHeight: sc.calm ? size.targetCalm : size.targetMain, justifyContent: 'center', paddingHorizontal: space[3], marginTop: space[1], borderWidth: 2, borderRadius: radius.md, borderColor: selected ? c.primary : c.outlineVariant, backgroundColor: selected ? c.primaryContainer : 'transparent' }}>
      <Text style={[sc.body, { color: c.onSurface }]}>{label}</Text>
    </Pressable>
  );
}

export function ErrorLine({ children, testID, quiet }: { children: ReactNode; testID: string; /** TalkBack is moved to it instead. */ quiet?: boolean }) {
  const c = useColors();
  const sc = useScale();
  return <Text testID={testID} accessibilityRole={quiet ? undefined : 'alert'} accessibilityLiveRegion={quiet ? 'none' : 'polite'} style={[sc.body, { color: c.error, marginTop: space[1] }]}>{children}</Text>;
}
