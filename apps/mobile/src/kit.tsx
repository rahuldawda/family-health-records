// Small building blocks shared by the slice 2 screens: the screen frame, text styles and the three button kinds (tokens.md sections 2, 5, 6).
// Standard scale (18 sp text, 56 dp main buttons) until a person has chosen a look (owner decision 20 Dec 2026, option B). The Calm scale applies only after Calm is chosen at setup (CM-1).
import { Children, createContext, Fragment, useContext, useEffect, useRef, useState, type ComponentRef, type ReactNode, type Ref } from 'react';
import { CalmIcon, type CalmIconName } from './CalmIcons.tsx';
import { AccessibilityInfo, findNodeHandle, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, TouchableWithoutFeedback, View, type ScrollViewInstance, type TextProps, type TextStyle } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { radius, size, space, type, typeCalm } from '@fhr/ui';
import { useColors } from './appearance.tsx';
import { KeyboardSafe } from './keyboard-safe.tsx';
import { focusNode } from './upload/focus.ts';
import { useFocusKey } from './missing.ts';
import { useLargeText } from './large-text.ts';
import { useWordsRoom } from './text-scale.tsx';
import { disabledBox } from './disabled-look.ts';
import { useTitleCap } from './title-cap.ts';
import { stillPress } from './still-press.ts';
import { ScrollOverField } from './scroll-over-field.ts';

/** The colours in effect: the saved palette and mode (STORY-102). */
export { useColors };

// tokens.md section 6: main buttons and input fields are 56 dp tall in Standard mode (size.targetMain; size.target is the 48 dp minimum).
const MAIN_BUTTON_MIN_HEIGHT = size.targetMain;
/** The Standard scale (OD-023): every slice 3 screen uses it until a person has chosen a look. */
export const STANDARD_SCALE = { bodySize: type.body.size, mainButtonMinHeight: size.targetMain, fieldMinHeight: size.targetMain } as const;

/** Which text scale the screens below use. Standard until a person has chosen Calm; CM-1 itself always stays Standard (OD-023). */
export type Scale = 'standard' | 'calm';
const ScaleContext = createContext<Scale>('standard');
export function ScaleProvider({ scale, children }: { scale: Scale; children: ReactNode }) {
  return <ScaleContext.Provider value={scale}>{children}</ScaleContext.Provider>;
}
/** Text styles and the main button height for the current scale (Calm: type.calm, 64 dp buttons). */
export function useScale() {
  const calm = useContext(ScaleContext) === 'calm';
  const t = calm ? typeCalm : type;
  return {
    calm,
    title: { fontSize: t.headline.size, lineHeight: t.headline.lineHeight },
    heading: { fontSize: t.title.size, lineHeight: t.title.lineHeight },
    body: { fontSize: t.body.size, lineHeight: t.body.lineHeight },
    label: { fontSize: t.label.size, lineHeight: t.label.lineHeight },
    buttonMin: calm ? size.targetCalm : size.targetMain,
    small: { fontSize: t.bodySmall.size, lineHeight: t.bodySmall.lineHeight },
    rowMin: calm ? size.rowCalm : 72,
  } as const;
}

const weight = (w: number) => String(w) as TextStyle['fontWeight'];

/**
 * The screen frame. The text scrolls; the action buttons (`footer`) stay fixed under it, so the main action is always on screen, even on a small
 * phone or at 200% text. `header` is the same for Back: fixed above the text, so Back never scrolls away and sits in the same place on every screen. The footer keeps the bottom safe-area inset and scrolls on its own only if it ever outgrows 45% of the screen.
 */
// keyboardShouldPersistTaps: with the keyboard open, the first press on a button does what it says instead of only closing the keyboard.
export function Screen({ children, footer, header, toEnd, showY, scrollRef, keepBarRoom }: { children: ReactNode; footer?: ReactNode; /** When the footer goes, its height stays as room at the end of the scroll, so nothing moves (design section 154). */ keepBarRoom?: boolean; header?: ReactNode; /** Open at the end: the row that gets the focus is the last thing. Read once, as the screen appears. */ toEnd?: boolean; /** Scroll the body to this height, once it is known (a name that gets the focus). */ showY?: number | null; /** For a screen that scrolls its own content to a place (the report page's framed row); not with `toEnd` or `showY`. */ scrollRef?: Ref<ScrollViewInstance> }) {
  const c = useColors();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const end = useRef(toEnd === true);
  const [barHeight, setBarHeight] = useState(0);
  useEffect(() => { if (showY !== null && showY !== undefined) scroll.current?.scrollTo({ y: showY, animated: false }); }, [showY]);
  // targetSdk 36 draws edge to edge: keep content clear of the status and navigation bars.
  const insets = useSafeAreaInsets();
  const side = { paddingLeft: insets.left + space[4], paddingRight: insets.right + space[4] };
  return (
    <View style={{ flex: 1, backgroundColor: c.surface }}>
      {header ? <View style={{ paddingTop: insets.top + space[2], ...side }}>{header}</View> : null}
      <ScrollView
        ref={scrollRef ?? scroll}
        onContentSizeChange={() => { if (!end.current) return; end.current = false; scroll.current?.scrollToEnd({ animated: false }); }}
        keyboardShouldPersistTaps="handled"
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingTop: header ? space[2] : insets.top + space[6], paddingBottom: footer ? space[3] : keepBarRoom && barHeight > 0 ? space[3] + barHeight : insets.bottom + space[4], ...side }}
      >
        {children}
      </ScrollView>
      {footer ? (
        <ScrollView
          onLayout={keepBarRoom ? (e) => setBarHeight(e.nativeEvent.layout.height) : undefined}
          keyboardShouldPersistTaps="handled"
          style={{ flexGrow: 0, maxHeight: '45%', backgroundColor: c.surface, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.outlineVariant }}
          contentContainerStyle={{ paddingTop: space[1], paddingBottom: insets.bottom + space[3], ...side }}
        >
          {footer}
        </ScrollView>
      ) : null}
    </View>
  );
}

export function Title({ children, testID, error, focus, focusKey, tight, onTextLayout }: { children: ReactNode; testID?: string; error?: boolean; /** The phone cut a word of the title: draw it at the body size, medium. */ tight?: boolean; onTextLayout?: TextProps['onTextLayout']; /** Put TalkBack focus on this title when it appears (each new step of a flow). */ focus?: boolean; /** Each new number above 0 puts TalkBack focus on it again. */ focusKey?: number }) {
  const c = useColors();
  const sc = useScale();
  const ref = useRef<ComponentRef<typeof Text>>(null);
  const look = tight ? sc.body : sc.title;
  const cap = useTitleCap(look.fontSize, look.lineHeight);
  useEffect(() => { if (focus || focusKey) focusNode({ handleOf: (n) => findNodeHandle(n as never) ?? null, setFocus: (h) => AccessibilityInfo.setAccessibilityFocus(h) }, ref.current); }, [focus, focusKey]);
  return (
    <View style={styles.titleRow}>
      {error ? <ErrorIcon /> : null}
      <Text ref={ref} accessibilityRole="header" testID={testID} maxFontSizeMultiplier={cap.maxFontSizeMultiplier} onTextLayout={onTextLayout} style={[styles.title, styles.flex, cap.style, tight ? { fontWeight: '500' } : null, { color: error ? c.error : c.onSurface }]}>{children}</Text>
    </View>
  );
}

export function Body({ children, testID, muted, live, spoken, tight }: { children: ReactNode; testID?: string; muted?: boolean; live?: boolean; /** No margin of its own: the parent sets the gap. */ tight?: boolean; /** What TalkBack reads instead of the text. */ spoken?: string }) {
  const c = useColors();
  const sc = useScale();
  return <Text testID={testID} accessibilityLabel={spoken} accessibilityLiveRegion={live ? 'polite' : undefined} style={[styles.body, sc.body, { color: muted ? c.onSurfaceVariant : c.onSurface }, tight ? { marginBottom: 0 } : null]}>{children}</Text>;
}

export function Heading({ children, testID, focus }: { children: ReactNode; testID?: string; /** Put TalkBack focus on this heading when it appears. */ focus?: boolean }) {
  const c = useColors();
  const sc = useScale();
  const ref = useRef<ComponentRef<typeof Text>>(null);
  useEffect(() => { if (focus) focusNode({ handleOf: (n) => findNodeHandle(n as never) ?? null, setFocus: (h) => AccessibilityInfo.setAccessibilityFocus(h) }, ref.current); }, [focus]);
  return <Text ref={ref} accessibilityRole="header" testID={testID} style={[styles.heading, sc.heading, { color: c.onSurface }]}>{children}</Text>;
}

export function Banner({ children, testID, error, icon, title, quiet, spoken, tight }: { /** No margin of its own: the parent sets the gap. */ tight?: boolean; /** What TalkBack reads instead of the text. */ spoken?: string; children: ReactNode; testID?: string; error?: boolean; icon?: ReactNode; /** TalkBack is moved to it instead: a live region as well would say it twice. */ quiet?: boolean; /** A first line in the title size; the whole notice is still one text, so it is spoken as one. */ title?: string }) {
  const c = useColors();
  const sc = useScale();
  // The test id and the alert role are on the Text that holds the words (a UI test reads the text of the node with the id); the mark sits beside it.
  return (
    <View style={[styles.banner, styles.titleRow, { backgroundColor: error ? c.errorContainer : c.primaryContainer }, tight ? { marginBottom: 0 } : null]}>
      {error ? <ErrorIcon /> : icon ?? null}
      <Text testID={testID} accessibilityLabel={spoken} accessibilityRole={error && !quiet ? 'alert' : undefined} accessibilityLiveRegion={quiet ? 'none' : 'polite'} style={[styles.body, sc.body, styles.flex, { color: error ? c.onErrorContainer : c.onPrimaryContainer, marginBottom: 0 }]}>{title ? <Text style={[styles.heading, sc.heading, { marginTop: 0, marginBottom: 0 }]}>{`${title}\n`}</Text> : null}{children}</Text>
    </View>
  );
}

/** A decorative mark next to error words; the words carry the meaning, so TalkBack skips it. */
function ErrorIcon() {
  const { t } = useTranslation();
  const c = useColors();
  const cap = useTitleCap(type.headline.size, type.headline.lineHeight);
  // A separate element beside the words (never nested in them), hidden from TalkBack: the words say it is an error.
  return <Text importantForAccessibility="no" accessibilityElementsHidden maxFontSizeMultiplier={cap.maxFontSizeMultiplier} style={[styles.icon, cap.style, { color: c.error }]}>{t('common.iconError')}</Text>;
}

/** Labelled Back: arrow icon plus the word, 56 dp (design-manager B3). */
export function BackButton({ onPress, testID, disabled }: { onPress: () => void; testID?: string; disabled?: boolean }) {
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t('common.back')} accessibilityState={{ disabled: !!disabled }} testID={testID} onPress={() => { if (!disabled) onPress(); }} style={[styles.button, { minHeight: sc.buttonMin, borderColor: 'transparent', flexDirection: 'row', alignSelf: 'flex-start', opacity: disabled ? 0.5 : 1 }]}>
      <Text importantForAccessibility="no" accessibilityElementsHidden style={[styles.buttonText, sc.label, { color: c.primary, marginRight: space[2] }]}>{t('common.iconBack')}</Text>
      <Text style={[styles.buttonText, sc.label, { color: c.primary }]}>{t('common.back')}</Text>
    </Pressable>
  );
}

/** Rows below a Group are drawn flat inside its block. Compared with `true`: a test may stand in for useContext with another value. */
const GroupContext = createContext(false);
const useInGroup = () => useContext(GroupContext) === true;

/** A grouped list or a card (STORY-104, tokens.md 6.0): one rounded surfaceContainer block, a line between rows and none after the last, an optional heading above. */
export function Group({ heading, children, padded }: { heading?: string; children: ReactNode; /** A card: one block of words with room around them. */ padded?: boolean }) {
  const c = useColors();
  const sc = useScale();
  const rows = Children.toArray(children);
  if (rows.length === 0) return null;
  const small = sc.calm ? typeCalm.bodySmall : type.bodySmall;
  return (
    <View style={{ marginBottom: space[5] }}>
      {heading ? <Text accessibilityRole="header" style={{ color: c.onSurfaceVariant, fontSize: small.size, lineHeight: small.lineHeight, marginBottom: space[2] }}>{heading}</Text> : null}
      <View testID="group" style={{ backgroundColor: c.surfaceContainer, borderRadius: radius.md, overflow: 'hidden', ...(padded ? { paddingHorizontal: space[4], paddingTop: space[4] } : null) }}>
        <GroupContext.Provider value={!padded}>
          {rows.map((row, i) => (
            <Fragment key={i}>
              {i > 0 && !padded ? <View testID="row-separator" style={{ height: 1, marginHorizontal: space[4], backgroundColor: c.outlineVariant }} /> : null}
              {row}
            </Fragment>
          ))}
        </GroupContext.Provider>
      </View>
    </View>
  );
}

/** A labelled text field: the visible label above, the same words for the screen reader, 56 dp tall. */
export function Field(p: {
  label: string; value: string; onChangeText: (v: string) => void; testID?: string; invalid?: boolean;
  keyboardType?: 'default' | 'numeric' | 'email-address'; autoComplete?: 'name' | 'off'; maxLength?: number; onBlur?: () => void;
  /** Each new number above 0 puts the focus in the field. */ focusKey?: number;
}) {
  const c = useColors();
  const [focused, setFocused] = useState(false);
  const sc = useScale();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const { focusKey } = p;
  useEffect(() => { if (focusKey) input.current?.focus(); }, [focusKey]);
  return (
    <View>
      <Text style={[styles.body, sc.body, { color: c.onSurface, marginBottom: space[1], marginTop: space[3], fontWeight: weight(type.label.weight) }]}>{p.label}</Text>
      <ScrollOverField>
        <TextInput
          ref={input} testID={p.testID} accessibilityLabel={p.label} value={p.value} onChangeText={p.onChangeText} keyboardType={p.keyboardType} autoComplete={p.autoComplete} maxLength={p.maxLength} onFocus={() => setFocused(true)} onBlur={() => { setFocused(false); p.onBlur?.(); }} autoCapitalize="none" autoCorrect={false}
          style={{
            minHeight: sc.calm ? size.targetCalm : STANDARD_SCALE.fieldMinHeight, fontSize: sc.body.fontSize, color: c.onSurface, backgroundColor: c.surfaceContainer, borderRadius: radius.lg, borderWidth: focused || p.invalid ? 2 : 1,
            borderColor: p.invalid ? c.error : focused ? c.primary : c.outline, paddingHorizontal: space[3],
          }}
        />
      </ScrollOverField>
    </View>
  );
}

/** One row of a radio list: bold title, optional one-line meaning, 72 dp tall. A press target that is not a button, so a screen reader reads it as a radio. */
export function RadioRow({ title, meaning, checked, onPress, testID, focusKey }: { /** Each new number above 0 puts TalkBack focus on it. */ focusKey?: number; title: string; meaning?: string; checked: boolean; onPress: () => void; testID?: string }) {
  const c = useColors();
  const flat = useInGroup();
  const sc = useScale();
  const node = useRef<ComponentRef<typeof View>>(null);
  useFocusKey(node, focusKey);
  return (
    <TouchableWithoutFeedback accessibilityRole="radio" accessibilityLabel={meaning ? [title, meaning].join('. ') : title} accessibilityState={{ checked }} testID={testID} {...stillPress(onPress)}>
      <View ref={node} style={[styles.rowBox, sc.calm && styles.rowCalm, { borderColor: checked ? c.primary : c.outlineVariant, backgroundColor: checked ? c.primaryContainer : 'transparent' }, flat && styles.flatRow]}>
        <View importantForAccessibility="no" style={[styles.mark, sc.calm && styles.markCalm, { borderRadius: sc.calm ? 14 : 12, borderColor: c.primary, backgroundColor: checked ? c.primary : 'transparent' }]} />
        <View style={styles.flex}>
          <Text style={[styles.body, sc.body, { color: c.onSurface, fontWeight: weight(type.label.weight), marginBottom: 0 }]}>{title}</Text>
          {meaning ? <Text style={[styles.body, sc.body, { color: c.onSurfaceVariant, marginBottom: 0 }]}>{meaning}</Text> : null}
        </View>
      </View>
    </TouchableWithoutFeedback>
  );
}

/** A tick row (checkbox or switch): the words beside a mark, 56 dp tall. */
export function CheckRow({ label, checked, onPress, testID, kind = 'checkbox' }: { label: string; checked: boolean; onPress: () => void; testID?: string; kind?: 'checkbox' | 'switch' }) {
  const c = useColors();
  const flat = useInGroup();
  const sc = useScale();
  return (
    <TouchableWithoutFeedback accessibilityRole={kind} accessibilityLabel={label} accessibilityState={{ checked }} testID={testID} {...stillPress(onPress)}>
      <View style={[styles.rowBox, { minHeight: sc.calm ? size.rowCalm : STANDARD_SCALE.fieldMinHeight, borderColor: c.outlineVariant, backgroundColor: c.surfaceContainer }, flat && styles.flatRow]}>
        <View importantForAccessibility="no" style={[styles.mark, sc.calm && styles.markCalm, { borderRadius: radius.xs, borderColor: c.primary, backgroundColor: checked ? c.primary : 'transparent' }]} />
        <Text style={[styles.body, sc.body, styles.flex, { color: c.onSurface, marginBottom: 0 }]}>{label}</Text>
      </View>
    </TouchableWithoutFeedback>
  );
}

/** A small label in a pill (a chip). */
export function Chip({ children, testID }: { children: ReactNode; testID?: string }) {
  const c = useColors();
  const sc = useScale();
  return <Text testID={testID} style={[styles.chip, sc.small, { backgroundColor: c.surfaceContainer, color: c.onSurface }]}>{children}</Text>;
}

/** A bottom sheet over the screen. Content stays in the same React tree, so the screen's state and test ids carry over. */
export function Sheet({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  const c = useColors();
  return (
    <Modal transparent animationType="slide" visible onRequestClose={onClose}>
      <KeyboardSafe style={{ backgroundColor: c.scrim }} contentStyle={{ justifyContent: 'flex-end' }}>
        <View style={{ backgroundColor: c.surfaceContainerHigh, padding: space[4], borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, maxHeight: '90%' }}><ScrollView style={{ flexGrow: 0 }} keyboardShouldPersistTaps="handled">{children}</ScrollView></View>
      </KeyboardSafe>
    </Modal>
  );
}

type Kind = 'primary' | 'outlined' | 'text';
export function Button({ kind, label, onPress, testID, disabled, icon, danger, hint, focusRef, pressWhenDisabled, strong, row, focus, flush, spoken, compact, tight }: { /** No margin of its own: the parent sets the gap. */ tight?: boolean; /** 48 high (Calm 64) where the other buttons are taller. */ compact?: boolean; /** What TalkBack reads instead of the label. */ spoken?: string; /** No side padding, so the words line up with the text above. */ flush?: boolean; /** A row of a list (at least 72, Calm 80). */ row?: boolean; /** Put TalkBack focus on this button when it appears. */ focus?: boolean; kind: Kind; /** An outlined button that weighs as much as the filled one beside it: a 2 dp primary border. */ strong?: boolean; /** Receives the node, so a screen can move TalkBack focus back to this button. */ focusRef?: (node: unknown) => void; /** The press handler still runs while the button is marked disabled (it shows why instead of doing nothing). */ pressWhenDisabled?: boolean; label: string; onPress: () => void; testID?: string; disabled?: boolean; icon?: string; danger?: boolean; /** Read after the label by TalkBack (who a button is about). */ hint?: string }) {
  const c = useColors();
  const sc = useScale();
  const accent = danger ? c.error : c.primary;
  const ref = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => { if (focus) focusNode({ handleOf: (n) => findNodeHandle(n as never) ?? null, setFocus: (h) => AccessibilityInfo.setAccessibilityFocus(h) }, ref.current); }, [focus]);
  const bg = kind === 'primary' ? accent : 'transparent';
  const fg = disabled ? c.onSurfaceVariant : kind === 'primary' ? (danger ? c.surface : c.onPrimary) : accent;
  // disabled: no primary or error colour; a text button has neither fill nor border
  const off = disabled && kind !== 'text' ? disabledBox(c, kind === 'primary') : null;
  return (
    <Pressable
      ref={(node) => { ref.current = node; focusRef?.(node); }} accessibilityRole="button" accessibilityLabel={spoken ?? label} accessibilityHint={hint} accessibilityState={{ disabled: disabled ?? false }} testID={testID}
      {...stillPress(disabled && !pressWhenDisabled ? undefined : onPress)}
      style={[styles.button, { minHeight: row ? sc.rowMin : compact && !sc.calm ? size.target : sc.buttonMin, flexDirection: 'row', backgroundColor: bg, borderColor: kind === 'text' ? 'transparent' : kind === 'outlined' && !danger ? c.outline : accent }, kind === 'outlined' ? { borderWidth: strong ? 2 : 1.5, ...(strong ? { borderColor: accent } : null) } : null, flush ? { paddingHorizontal: 0 } : null, tight ? { marginTop: 0 } : null, off]}
    >
      {icon ? <Text importantForAccessibility="no" accessibilityElementsHidden style={[styles.buttonText, sc.label, { color: fg, marginRight: space[2] }]}>{icon}</Text> : null}
      <Text style={[styles.buttonText, sc.label, { color: fg }]}>{label}</Text>
    </Pressable>
  );
}

/** STORY-122: what the eye needs no words for, kept for TalkBack: a line of one point that is announced when it changes. */
export function SpokenLine({ children, testID }: { children: ReactNode; testID: string }) {
  return <Text testID={testID} accessibilityLiveRegion="polite" style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden' }}>{children}</Text>;
}

/** A button whose sign is enough to see (plus, minus, an arrow); TalkBack reads its words. In Calm the words stay on the button. */
export function SignButton({ sign, name, ...b }: { sign: 'bigger' | 'smaller' | 'back' | 'on'; name: string; testID: string; disabled?: boolean; onPress: () => void }) {
  const calm = useScale().calm;
  return <Button kind="outlined" label={calm ? name : SIGN[sign]} spoken={name} {...b} />;
}
export const SIGN = { bigger: '+', smaller: '\u2212', back: '\u2190', on: '\u2192' } as const;

const styles = StyleSheet.create({
  titleRow: { flexDirection: 'row', alignItems: 'flex-start' },
  flex: { flex: 1 },
  icon: { fontSize: type.headline.size, lineHeight: type.headline.lineHeight, fontWeight: '700', marginRight: space[2] },
  title: { fontSize: type.headline.size, lineHeight: type.headline.lineHeight, fontWeight: weight(type.headline.weight), marginBottom: space[4] },
  heading: { fontSize: type.title.size, lineHeight: type.title.lineHeight, fontWeight: weight(type.title.weight), marginTop: space[5], marginBottom: space[2] },
  body: { fontSize: type.body.size, lineHeight: type.body.lineHeight, fontWeight: weight(type.body.weight), marginBottom: space[4] },
  banner: { padding: space[4], borderRadius: radius.md, marginBottom: space[4] },
  button: {
    minHeight: MAIN_BUTTON_MIN_HEIGHT, justifyContent: 'center', alignItems: 'center', borderRadius: radius.lg, borderWidth: 2,
    paddingHorizontal: space[5], marginTop: space[4],
  },
  rowBox: { flexDirection: 'row', alignItems: 'center', minHeight: 72, padding: space[3], marginBottom: space[2], borderWidth: 2, borderRadius: radius.md },
  flatRow: { marginBottom: 0, borderWidth: 0, borderRadius: 0, paddingHorizontal: space[4] },
  rowCalm: { minHeight: size.rowCalm },
  markCalm: { width: 28, height: 28 },
  mark: { width: 24, height: 24, borderWidth: 2, marginRight: space[3] },
  chip: { alignSelf: 'flex-start', marginTop: space[1], marginRight: space[2], paddingHorizontal: space[3], borderRadius: radius.full, fontSize: type.bodySmall.size, lineHeight: type.bodySmall.lineHeight },
  buttonText: { fontSize: type.label.size, lineHeight: type.label.lineHeight, fontWeight: weight(type.label.weight), textAlign: 'center' },
});

/** A snackbar with Undo: 8 seconds, then it goes. Sits above the bottom bar. */
/** How long a note stays: 8 seconds, 15 with TalkBack on (NAVIGATION). */
export function useSnackbarMs(): number {
  const [reader, setReader] = useState(false);
  useEffect(() => { let live = true; void AccessibilityInfo.isScreenReaderEnabled().then((on) => { if (live) setReader(on); }).catch(() => undefined); return () => { live = false; }; }, []);
  return reader ? 15000 : 8000;
}
export function Snackbar({ message, undoLabel, onUndo, onDismiss, testID, undoTestID, durationMs = 8000, inline, lift = 0 }: { message: string; undoLabel?: string; onUndo?: () => void; onDismiss: () => void; testID?: string; undoTestID?: string; durationMs?: number; /** Extra distance from the bottom edge, to clear a bar and a button. */ lift?: number; /** Drawn in the flow of its parent (above a pinned button) instead of floating over the screen. */ inline?: boolean }) {
  const c = useColors();
  const done = useRef(onDismiss);
  useEffect(() => { done.current = onDismiss; });
  useEffect(() => {
    const id = setTimeout(() => done.current(), durationMs);
    return () => clearTimeout(id);
  }, [message, durationMs]);
  // With Undo, at large text the words take the full width and Undo goes under them (design section 151).
  const wraps = !!(onUndo && undoLabel);
  const room = useWordsRoom(type.body.size * 10);
  return (
    <View style={{ ...(inline ? { marginTop: space[2] } : { position: 'absolute', left: space[4], right: space[4], bottom: space[4] + lift }), flexDirection: 'row', flexWrap: wraps ? 'wrap' : 'nowrap', justifyContent: 'flex-end', alignItems: 'center', padding: space[3], borderRadius: radius.md, backgroundColor: c.surfaceContainerHigh }}>
      <Text testID={testID} accessibilityLiveRegion="polite" style={[styles.body, wraps ? room : { flexGrow: 1, width: 0 }, { color: c.onSurface, marginBottom: 0 }]}>{message}</Text>
      {onUndo && undoLabel ? (
        <Pressable accessibilityRole="button" accessibilityLabel={undoLabel} testID={undoTestID ?? (testID ? `${testID}-undo` : undefined)} {...stillPress(onUndo)} style={{ minHeight: size.target, justifyContent: 'center', paddingHorizontal: space[3] }}>
          <Text style={[styles.buttonText, { color: c.primary }]}>{undoLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** A tab's icon and word. The selected tab differs by the pill behind its icon and the word's weight, not by colour alone (STORY-106 AC8). */
function TabFace({ icon, label, on, android_hyphenationFrequency }: { icon: CalmIconName; label: string; on: boolean; /** Passed to the word: a tab word is never hyphenated (STORY-073). */ android_hyphenationFrequency: 'none' }) {
  const c = useColors();
  return (
    <>
      <View testID={on ? 'tab-pill' : undefined} style={{ paddingHorizontal: space[4], paddingVertical: space[1], borderRadius: radius.full, backgroundColor: on ? c.primaryContainer : 'transparent' }}>
        <CalmIcon name={icon} size={24} color={on ? c.onPrimaryContainer : c.onSurfaceVariant} />
      </View>
      <Text android_hyphenationFrequency={android_hyphenationFrequency} style={[styles.buttonText, { color: on ? c.primary : c.onSurfaceVariant, fontWeight: on ? '700' : '400' }]}>{label}</Text>
    </>
  );
}

/** The bottom navigation bar of Standard mode (NAVIGATION section 4): labelled tabs, 56 dp. Only the destinations that exist in this build are passed in. */
export function TabBar({ tabs, current }: { tabs: { id: string; label: string; onPress: () => void; testID: string }[]; current: string }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  // large text: two rows of two, so that no word is split (NAVIGATION section 4); the order does not change
  const twoRows = useLargeText();
  // The key draws the bar anew when the rows change: after `width` gives way to `flex`, React Native's layout keeps the old width, and half the tabs stood off the screen (STORY-001.STORY-073.text-size-change).
  return (
    <View key={twoRows ? 'two-rows' : 'one-row'} accessibilityRole="tablist" style={{ flexDirection: 'row', flexWrap: twoRows ? 'wrap' : 'nowrap', backgroundColor: c.surfaceContainer, paddingBottom: insets.bottom, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.outlineVariant }}>
      {tabs.map((x) => {
        const on = x.id === current;
        return (
          <Pressable
            key={x.id} accessibilityRole="tab" accessibilityLabel={x.label} accessibilityState={{ selected: on }} testID={x.testID} onPress={x.onPress}
            style={{ ...(twoRows ? { width: '50%' } : { flex: 1 }), minHeight: STANDARD_SCALE.mainButtonMinHeight, paddingHorizontal: 0, paddingVertical: space[1], alignItems: 'center', justifyContent: 'center' }}
          >
            <TabFace icon={x.id as CalmIconName} label={x.label} on={on} android_hyphenationFrequency="none" />
          </Pressable>
        );
      })}
    </View>
  );
}

/** A labelled row that opens something (56 dp, Calm 72): the words, then a chevron that TalkBack skips. */
export function NavRow({ label, onPress, testID, icon, children, disabled, accessibilityLabel, focusRef }: { /** Receives the node, as `Button`'s does. */ focusRef?: (node: unknown) => void; /** The row's words. A row with more than one line passes them as children instead. */ label?: string; onPress: () => void; testID?: string; icon?: ReactNode; children?: ReactNode; disabled?: boolean; accessibilityLabel?: string }) {
  const c = useColors();
  const sc = useScale();
  const fg = disabled ? c.onSurfaceVariant : c.onSurface;
  return (
    <Pressable ref={focusRef} accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label} accessibilityState={{ disabled: disabled ?? false }} testID={testID} {...stillPress(disabled ? undefined : onPress)} style={{ minHeight: sc.calm ? sc.rowMin : STANDARD_SCALE.mainButtonMinHeight, flexDirection: 'row', alignItems: 'center', paddingVertical: space[3], paddingHorizontal: space[4] }}>
      {icon ? <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ marginRight: space[3] }}>{typeof icon === 'string' ? <Text style={[sc.body, { color: fg }]}>{icon}</Text> : icon}</View> : null}
      <View style={styles.flex}>{label ? <Text style={[styles.body, sc.body, { color: fg, marginBottom: 0 }]}>{label}</Text> : null}{children}</View>
      <View testID="row-chevron" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ width: 10, height: 10, marginLeft: space[3], borderTopWidth: 2, borderRightWidth: 2, borderColor: c.onSurfaceVariant, transform: [{ rotate: '45deg' }] }} />
    </Pressable>
  );
}

/** A settings sub-screen waiting for its data, with a labelled Back. */
export function SettingsLoading(p: { onBack: () => void; failed: boolean; onRetry: () => void; title: string; retry: string; loading: string; children?: ReactNode }) {
  return (
    <Screen header={<BackButton testID="settings-back" onPress={p.onBack} />}>
      <Title>{p.title}</Title>
      {p.failed ? <Button kind="primary" onPress={p.onRetry} label={p.retry} /> : <Body>{p.loading}</Body>}
      {p.children}
    </Screen>
  );
}
