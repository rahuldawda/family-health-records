// Small building blocks shared by the slice 2 screens: the screen frame, text styles and the three button kinds (tokens.md sections 2, 5, 6).
// Standard scale (the sizes of a regular app: STORY-129) until a person has chosen a look (owner decision 20 Dec 2026, option B). The Calm scale applies only after Calm is chosen at setup (CM-1).
import { Children, createContext, Fragment, useContext, useEffect, useRef, useState, type ComponentRef, type ReactNode, type Ref } from 'react';
import { AccessibilityInfo, findNodeHandle, Modal, Pressable, ScrollView, StyleSheet, TouchableWithoutFeedback, useWindowDimensions, View, type ScrollViewInstance, type TextProps, type TextStyle } from 'react-native';
import { Text, TextInput } from './text.tsx';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { control, googleButton, icon as iconSize, radius, size, space, type, typeCalm, typeLook } from '@fhr/ui';
import { useColors } from './appearance.tsx';
import { KeyboardSafe } from './keyboard-safe.tsx';
import { initialsOf } from './initials.ts';
import { focusNode } from './upload/focus.ts';
import { useFocusKey } from './missing.ts';
import { useWordsRoom } from './text-scale.tsx';
import { disabledBox, lineBox } from './disabled-look.ts';
import { useTitleCap } from './title-cap.ts';
import { useSide } from './look.ts';
import { asText, useInCalm, useRadius, useRegular } from './regular-sizes.tsx';
import { EndArrow, Icon, type IconName } from './Icon.tsx';
import { stillPress } from './still-press.ts';
import { ScrollOverField } from './scroll-over-field.ts';

/** The colours in effect: the saved palette and mode (STORY-102). */
export { useColors };

/** The Standard scale (OD-023): every slice 3 screen uses it until a person has chosen a look. */
export const STANDARD_SCALE = { bodySize: type.body.size, mainButtonMinHeight: size.targetMain, fieldMinHeight: size.targetMain } as const;

/** Which text scale the screens below use. Standard until a person has chosen Calm; CM-1 itself always stays Standard (OD-023). */
export type Scale = 'standard' | 'calm';
const ScaleContext = createContext<Scale>('standard');
export function ScaleProvider({ scale, children }: { scale: Scale; children: ReactNode }) {
  return <ScaleContext.Provider value={scale}>{children}</ScaleContext.Provider>;
}
/** Text styles and the main button height for the current scale (Calm: type.calm, 64 dp buttons). A Standard screen seen by a person in Calm keeps the sizes it had (regular-sizes.tsx). */
export function useScale() {
  const calm = useContext(ScaleContext) === 'calm';
  const reg = useRegular(calm);
  const t = calm ? typeCalm : reg.type;
  const inCalm = useInCalm();
  return {
    calm,
    /** Drawn in the new look's shapes (STORY-132): not in Calm, and not for a person in Calm, whose screens keep the shapes they had. */
    look: !calm && !inCalm,
    title: { fontSize: t.headline.size, lineHeight: t.headline.lineHeight },
    heading: { fontSize: t.title.size, lineHeight: t.title.lineHeight },
    body: { fontSize: t.body.size, lineHeight: t.body.lineHeight },
    label: { fontSize: t.label.size, lineHeight: t.label.lineHeight },
    buttonMin: calm ? size.targetCalm : reg.main,
    small: { fontSize: t.bodySmall.size, lineHeight: t.bodySmall.lineHeight },
    caption: { fontSize: t.caption.size, lineHeight: t.caption.lineHeight },
    rowMin: calm ? size.rowCalm : reg.row,
    gap: reg.gap,
    regular: reg.type,
  } as const;
}

/** A switched-off button of the look has no line, but the room of the line it has when it works: nothing beside or below it moves. */
const noLine = (side: number) => ({ paddingVertical: space[2] + 1, paddingHorizontal: side + 1 });

const weight = (w: number) => String(w) as TextStyle['fontWeight'];
/** Titles and headings of Calm are bold, as they were before STORY-132; `useScale` gives only sizes. */
const calmBold = { fontWeight: weight(typeCalm.title.weight) };

/**
 * The screen frame. The text scrolls; the action buttons (`footer`) stay fixed under it, so the main action is always on screen, even on a small
 * phone or at 200% text. `header` is the same for Back: fixed above the text, so Back never scrolls away and sits in the same place on every screen. The footer keeps the bottom safe-area inset and scrolls on its own only if it ever outgrows 45% of the screen.
 */
// keyboardShouldPersistTaps: with the keyboard open, the first press on a button does what it says instead of only closing the keyboard.
export function Screen({ children, footer, header, toEnd, showY, scrollRef, keepBarRoom, center }: { /** The content in the middle of the room above the buttons. */ center?: boolean; children: ReactNode; footer?: ReactNode; /** When the footer goes, its height stays as room at the end of the scroll, so nothing moves (design section 154). */ keepBarRoom?: boolean; header?: ReactNode; /** Open at the end: the row that gets the focus is the last thing. Read once, as the screen appears. */ toEnd?: boolean; /** Scroll the body to this height, once it is known (a name that gets the focus). */ showY?: number | null; /** For a screen that scrolls its own content to a place (the report page's framed row); not with `toEnd` or `showY`. */ scrollRef?: Ref<ScrollViewInstance> }) {
  const c = useColors();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const end = useRef(toEnd === true);
  const [barHeight, setBarHeight] = useState(0);
  useEffect(() => { if (showY !== null && showY !== undefined) scroll.current?.scrollTo({ y: showY, animated: false }); }, [showY]);
  // targetSdk 36 draws edge to edge: keep content clear of the status and navigation bars.
  const insets = useSafeAreaInsets();
  const { gap, look } = useScale();
  const room = useSide();
  const side = { paddingLeft: insets.left + room, paddingRight: insets.right + room };
  return (
    <View style={{ flex: 1, backgroundColor: c.surface }}>
      {header ? <View style={{ paddingTop: insets.top + space[2], ...side }}>{header}</View> : null}
      <ScrollView
        ref={scrollRef ?? scroll}
        onContentSizeChange={() => { if (!end.current) return; end.current = false; scroll.current?.scrollToEnd({ animated: false }); }}
        keyboardShouldPersistTaps="handled"
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingTop: header ? space[2] : insets.top + gap.top, paddingBottom: footer ? space[3] : keepBarRoom && barHeight > 0 ? space[3] + barHeight : insets.bottom + space[4], ...(center ? { flexGrow: 1, justifyContent: 'center' } : null), ...side }}
      >
        {children}
      </ScrollView>
      {footer ? (
        <ScrollView
          onLayout={keepBarRoom ? (e) => setBarHeight(e.nativeEvent.layout.height) : undefined}
          keyboardShouldPersistTaps="handled"
          style={{ flexGrow: 0, maxHeight: '45%', backgroundColor: c.surface, borderTopWidth: look ? 0 : StyleSheet.hairlineWidth, borderTopColor: c.outlineVariant }}
          contentContainerStyle={{ paddingTop: space[1], paddingBottom: insets.bottom + space[3], ...side }}
        >
          {footer}
        </ScrollView>
      ) : null}
    </View>
  );
}

export function Title({ root, outside, children, testID, error, focus, focusKey, tight, named, onTextLayout }: { /** The person's name follows: it belongs to the title. */ named?: boolean; /** A page of the bottom bar, or Settings: the large title of the phone. */ root?: boolean; /** The line of a page before the app opens: large, in the middle. */ outside?: boolean; children: ReactNode; testID?: string; error?: boolean; /** The phone cut a word of the title: draw it at the body size, medium. */ tight?: boolean; onTextLayout?: TextProps['onTextLayout']; /** Put TalkBack focus on this title when it appears (each new step of a flow). */ focus?: boolean; /** Each new number above 0 puts TalkBack focus on it again. */ focusKey?: number }) {
  const c = useColors();
  const sc = useScale();
  const ref = useRef<ComponentRef<typeof Text>>(null);
  const { width } = useWindowDimensions();
  const look = tight ? sc.body : outside ? asText(typeLook.signInPhone) : root && sc.look ? asText(width < 390 ? typeLook.titlePhoneNarrow : typeLook.titlePhone) : sc.title;
  const cap = useTitleCap(look.fontSize, look.lineHeight);
  useEffect(() => { if (focus || focusKey) focusNode({ handleOf: (n) => findNodeHandle(n as never) ?? null, setFocus: (h) => AccessibilityInfo.setAccessibilityFocus(h) }, ref.current); }, [focus, focusKey]);
  return (
    <View style={styles.titleRow}>
      {error ? <ErrorIcon /> : null}
      <Text ref={ref} accessibilityRole="header" testID={testID} maxFontSizeMultiplier={cap.maxFontSizeMultiplier} onTextLayout={onTextLayout} style={[styles.title, styles.flex, cap.style, sc.look ? null : calmBold, tight ? { fontWeight: '500' } : null, named && sc.look ? { marginBottom: space[1] } : null, outside ? { textAlign: 'center' } : null, { color: error ? c.error : c.onSurface }]}>{children}</Text>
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
  return <Text ref={ref} accessibilityRole="header" testID={testID} style={[styles.heading, sc.heading, sc.look ? null : calmBold, { marginTop: sc.gap.section }, { color: c.onSurface }]}>{children}</Text>;
}

export function Banner({ children, testID, error, icon, title, quiet, spoken, tight }: { /** No margin of its own: the parent sets the gap. */ tight?: boolean; /** What TalkBack reads instead of the text. */ spoken?: string; children: ReactNode; testID?: string; error?: boolean; icon?: ReactNode; /** TalkBack is moved to it instead: a live region as well would say it twice. */ quiet?: boolean; /** A first line in the title size; the whole notice is still one text, so it is spoken as one. */ title?: string }) {
  const radius = useRadius();
  const c = useColors();
  const sc = useScale();
  // The test id and the alert role are on the Text that holds the words (a UI test reads the text of the node with the id); the mark sits beside it.
  return (
    // The look: 12 above and below, icon and words centred, so one line stands in the middle of the least height. Calm: 16, from the top.
    <View style={[styles.banner, { borderRadius: radius.md }, styles.titleRow, { backgroundColor: error ? c.errorContainer : c.primaryContainer }, sc.look ? { minHeight: size.target, alignItems: 'center', paddingVertical: space[3], borderRadius: radius.control, backgroundColor: c.surfaceContainer } : null, tight ? { marginBottom: 0 } : null]}>
      {error ? <ErrorIcon centred /> : icon ?? null}
      <Text testID={testID} accessibilityLabel={spoken} accessibilityRole={error && !quiet ? 'alert' : undefined} accessibilityLiveRegion={quiet ? 'none' : 'polite'} style={[styles.body, sc.body, styles.flex, { color: error ? c.onErrorContainer : c.onPrimaryContainer, marginBottom: 0 }]}>{title ? <Text style={[styles.heading, sc.heading, sc.look ? null : calmBold, { marginTop: sc.gap.section }, { marginTop: 0, marginBottom: 0 }]}>{`${title}\n`}</Text> : null}{children}</Text>
    </View>
  );
}

/** A decorative mark next to error words; the words carry the meaning, so TalkBack skips it. */
function ErrorIcon({ centred }: { /** The row centres it; without it the icon stands on the first line. */ centred?: boolean }) {
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const icon = sc.regular.headline;
  const cap = useTitleCap(icon.size, icon.lineHeight);
  // A separate element beside the words (never nested in them), hidden from TalkBack: the words say it is an error.
  if (sc.look) return <View style={{ marginRight: space[3], marginTop: centred ? 0 : (sc.body.lineHeight - iconSize.normal) / 2 }}><Icon name="error" color={c.error} /></View>;
  return <Text importantForAccessibility="no" accessibilityElementsHidden maxFontSizeMultiplier={cap.maxFontSizeMultiplier} style={[styles.icon, cap.style, { color: c.error }]}>{t('common.iconError')}</Text>;
}

/** Labelled Back: arrow icon plus the word, as high as a main button (design-manager B3). */
export function BackButton({ onPress, testID, disabled, page, heading }: { /** The look: what stands beside the arrow: the page one goes back to, or whose page this is. TalkBack says "Back", then those words. Without it only the arrow stands there. */ page?: string; /** The word is the page's own title (the emergency card). */ heading?: boolean; onPress: () => void; testID?: string; disabled?: boolean }) {
  const radius = useRadius();
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  if (sc.look) return (
    <Pressable accessibilityRole="button" accessibilityLabel={t('common.back')} accessibilityHint={page} accessibilityState={{ disabled: !!disabled }} testID={testID} onPress={() => { if (!disabled) onPress(); }} style={{ minHeight: size.target, minWidth: size.target, flexDirection: 'row', alignSelf: 'flex-start', alignItems: 'center', gap: space[3], paddingRight: space[3] }}>
      <Icon name="back" color={disabled ? c.disabled : c.ink} />
      {page === undefined ? null : <Text style={{ ...sc.body, ...(heading ? { fontWeight: '500' } : null), color: disabled ? c.disabled : heading ? c.ink : c.ink2, flexShrink: 1 }}>{page}</Text>}
    </Pressable>
  );
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t('common.back')} accessibilityState={{ disabled: !!disabled }} testID={testID} onPress={() => { if (!disabled) onPress(); }} style={[styles.button, { borderRadius: radius.lg }, { minHeight: sc.buttonMin, borderColor: 'transparent', flexDirection: 'row', alignSelf: 'flex-start', opacity: disabled ? 0.5 : 1 }]}>
      <Text importantForAccessibility="no" accessibilityElementsHidden style={[styles.buttonText, sc.label, { color: c.primary, marginRight: space[2] }]}>{t('common.iconBack')}</Text>
      <Text style={[styles.buttonText, sc.label, { color: c.primary }]}>{t('common.back')}</Text>
    </Pressable>
  );
}

/** Rows below a Group are drawn flat inside its block. Compared with `true`: a test may stand in for useContext with another value. */
const GroupContext = createContext(false);
const useInGroup = () => useContext(GroupContext) === true;

/** A grouped list or a card (STORY-104, tokens.md 6.0): one rounded surfaceContainer block, a line between rows and none after the last, an optional heading above. */
export function Group({ heading, children, padded, tight }: { /** The look: a heading follows, which has its own room. */ tight?: boolean; heading?: string; children: ReactNode; /** A card: one block of words with room around them. */ padded?: boolean }) {
  const radius = useRadius();
  const c = useColors();
  const sc = useScale();
  const rows = Children.toArray(children);
  if (rows.length === 0) return null;
  if (sc.look && !padded) return (
    <View style={{ marginBottom: tight ? 0 : sc.gap.section }}>
      {heading ? <Text accessibilityRole="header" style={{ color: c.ink, ...sc.label, fontWeight: '500', marginBottom: space[1] }}>{heading}</Text> : null}
      <View testID="group"><GroupContext.Provider value>{rows}</GroupContext.Provider></View>
    </View>
  );
  return (
    <View style={{ marginBottom: sc.gap.section }}>
      {heading ? <Text accessibilityRole="header" style={{ color: c.onSurfaceVariant, ...sc.small, marginBottom: space[2] }}>{heading}</Text> : null}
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

/** A labelled text field: the visible label above, the same words for the screen reader, as high as a main button. */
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
    <View style={sc.look ? { marginBottom: space[2] } : null}>
      <Text style={sc.look ? { ...sc.small, color: c.ink2, marginTop: space[5], marginBottom: 6 } : [styles.body, sc.body, { color: c.onSurface, marginBottom: space[1], marginTop: space[3], fontWeight: weight(type.label.weight) }]}>{p.label}</Text>
      <ScrollOverField>
        <TextInput
          ref={input} testID={p.testID} accessibilityLabel={p.label} value={p.value} onChangeText={p.onChangeText} keyboardType={p.keyboardType} autoComplete={p.autoComplete} maxLength={p.maxLength} onFocus={() => setFocused(true)} onBlur={() => { setFocused(false); p.onBlur?.(); }} autoCapitalize="none" autoCorrect={false}
          style={{
            minHeight: sc.buttonMin, fontSize: sc.body.fontSize, color: c.onSurface, backgroundColor: c.surfaceContainer, borderRadius: radius.lg, borderWidth: focused || p.invalid ? 2 : 1,
            borderColor: p.invalid ? c.error : focused ? c.primary : c.outline, paddingHorizontal: space[3],
          }}
        />
      </ScrollOverField>
    </View>
  );
}

/** The box or dot of a choice in the look: 20, a line of 1, filled with the theme's colour when chosen. */
export function ChoiceMark({ on, round, off, last }: { on: boolean; round?: boolean; off?: boolean; /** It stands at the end of the row. */ last?: boolean }) {
  const c = useColors();
  return (
    <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ width: control.choice, height: control.choice, marginRight: last ? 0 : space[3], alignItems: 'center', justifyContent: 'center', borderRadius: round ? radius.full : radius.mark, borderWidth: on ? 0 : 1, borderColor: off ? c.line : c.edge, backgroundColor: on ? (off ? c.ink3 : c.accent) : 'transparent' }}>
      {!on ? null : round ? <View style={{ width: 8, height: 8, borderRadius: radius.full, backgroundColor: c.onAccent }} /> : <Icon name="check" small color={c.onAccent} />}
    </View>
  );
}

/** A person in a list: the initials in a grey circle. The name stands beside it, so TalkBack skips this. */
export function Avatar({ name, mark, off }: { /** Of a person who cannot be chosen now. */ off?: boolean; name: string; /** Another sign in place of the initials. */ mark?: string }) {
  const c = useColors();
  const sc = useScale();
  return (
    <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ width: 40, height: 40, borderRadius: radius.full, marginRight: space[3], alignItems: 'center', justifyContent: 'center', backgroundColor: c.chip }}>
      <Text maxFontSizeMultiplier={1.3} style={{ ...sc.label, fontWeight: '500', color: off ? c.ink3 : c.ink }}>{mark ?? initialsOf(name)}</Text>
    </View>
  );
}

/** One row of a radio list: bold title, optional one-line meaning. A press target that is not a button, so a screen reader reads it as a radio. */
export function RadioRow({ title, meaning, checked, onPress, testID, focusKey }: { /** Each new number above 0 puts TalkBack focus on it. */ focusKey?: number; title: string; meaning?: string; checked: boolean; onPress: () => void; testID?: string }) {
  const radius = useRadius();
  const c = useColors();
  const flat = useInGroup();
  const sc = useScale();
  const node = useRef<ComponentRef<typeof View>>(null);
  useFocusKey(node, focusKey);
  return (
    <TouchableWithoutFeedback accessibilityRole="radio" accessibilityLabel={meaning ? [title, meaning].join('. ') : title} accessibilityState={{ checked }} testID={testID} {...stillPress(onPress)}>
      <View ref={node} style={[styles.rowBox, { borderRadius: radius.md }, { minHeight: sc.rowMin }, { borderColor: checked ? c.primary : c.outlineVariant, backgroundColor: checked ? c.primaryContainer : 'transparent' }, flat && styles.flatRow, sc.look && styles.lookRow]}>
        {sc.look ? <ChoiceMark on={checked} round /> : <View importantForAccessibility="no" style={[styles.mark, sc.calm && styles.markCalm, { borderRadius: sc.calm ? 14 : 12, borderColor: c.primary, backgroundColor: checked ? c.accent : 'transparent' }]} />}
        <View style={styles.flex}>
          <Text style={[styles.body, sc.body, { color: c.onSurface, fontWeight: sc.look ? '400' : weight(type.label.weight), marginBottom: 0 }]}>{title}</Text>
          {meaning ? <Text style={[styles.body, sc.body, { color: c.onSurfaceVariant, marginBottom: 0 }]}>{meaning}</Text> : null}
        </View>
      </View>
    </TouchableWithoutFeedback>
  );
}

/** A tick row (checkbox or switch): the words beside a mark. */
export function CheckRow({ label, checked, onPress, testID, kind = 'checkbox' }: { label: string; checked: boolean; onPress: () => void; testID?: string; kind?: 'checkbox' | 'switch' }) {
  const radius = useRadius();
  const c = useColors();
  const flat = useInGroup();
  const sc = useScale();
  return (
    <TouchableWithoutFeedback accessibilityRole={kind} accessibilityLabel={label} accessibilityState={{ checked }} testID={testID} {...stillPress(onPress)}>
      <View style={[styles.rowBox, { borderRadius: radius.md }, { minHeight: sc.calm ? size.rowCalm : sc.buttonMin, borderColor: c.outlineVariant, backgroundColor: c.surfaceContainer }, flat && styles.flatRow, sc.look && styles.lookRow]}>
        {sc.look ? <ChoiceMark on={checked} /> : <View importantForAccessibility="no" style={[styles.mark, sc.calm && styles.markCalm, { borderRadius: radius.xs, borderColor: c.primary, backgroundColor: checked ? c.accent : 'transparent' }]} />}
        <Text style={[styles.body, sc.body, styles.flex, { color: c.onSurface, marginBottom: 0 }]}>{label}</Text>
      </View>
    </TouchableWithoutFeedback>
  );
}

/** A small label in a pill (a chip). */
export function Chip({ children, testID }: { children: ReactNode; testID?: string }) {
  const c = useColors();
  const sc = useScale();
  if (sc.look) return <Text testID={testID} style={{ ...sc.small, color: c.ink2 }}>{children}</Text>;
  return <Text testID={testID} style={[styles.chip, sc.caption, { backgroundColor: c.surfaceContainer, color: c.onSurface }]}>{children}</Text>;
}

/** A bottom sheet over the screen. Content stays in the same React tree, so the screen's state and test ids carry over. */
export function Sheet({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  const radius = useRadius();
  const c = useColors();
  const sc = useScale();
  const side = useSide();
  return (
    <Modal transparent animationType="slide" visible onRequestClose={onClose}>
      <KeyboardSafe style={{ backgroundColor: c.scrim }} contentStyle={{ justifyContent: 'flex-end' }}>
        <View style={{ backgroundColor: sc.look ? c.surfaceContainer : c.surfaceContainerHigh, padding: space[4], paddingHorizontal: side, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, maxHeight: '90%' }}><ScrollView style={{ flexGrow: 0 }} keyboardShouldPersistTaps="handled">{children}</ScrollView></View>
      </KeyboardSafe>
    </Modal>
  );
}

type Kind = 'primary' | 'outlined' | 'text';
export function Button({ kind, mark, google, between, label, onPress, testID, disabled, icon, danger, hint, focusRef, pressWhenDisabled, strong, row, focus, flush, spoken, compact, tight }: { /** The look: it opens a page, so the words stand at the left and a chevron at the right. */ between?: boolean; /** A drawing before the words, skipped by TalkBack. */ mark?: ReactNode; /** Google's own colours instead of the theme's: the button that leaves for Google (`googleButton`). */ google?: boolean; /** No margin of its own: the parent sets the gap. */ tight?: boolean; /** 48 high (Calm 64) where the other buttons are taller. */ compact?: boolean; /** What TalkBack reads instead of the label. */ spoken?: string; /** No side padding, so the words line up with the text above. */ flush?: boolean; /** A row of a list (`size.row`, Calm 80). */ row?: boolean; /** Put TalkBack focus on this button when it appears. */ focus?: boolean; kind: Kind; /** An outlined button that weighs as much as the filled one beside it: a 2 dp primary border. */ strong?: boolean; /** Receives the node, so a screen can move TalkBack focus back to this button. */ focusRef?: (node: unknown) => void; /** The press handler still runs while the button is marked disabled (it shows why instead of doing nothing). */ pressWhenDisabled?: boolean; label: string; onPress: () => void; testID?: string; disabled?: boolean; icon?: string; danger?: boolean; /** Read after the label by TalkBack (who a button is about). */ hint?: string }) {
  const radius = useRadius();
  const c = useColors();
  const sc = useScale();
  const accent = danger ? c.error : c.primary;
  const ref = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => { if (focus) focusNode({ handleOf: (n) => findNodeHandle(n as never) ?? null, setFocus: (h) => AccessibilityInfo.setAccessibilityFocus(h) }, ref.current); }, [focus]);
  // the look: one filled button a page in the theme's colour, a second one with a thin line and no fill (grey is only for a button that is switched off), and danger in the error ink, never filled
  const filled = kind === 'primary' && !(sc.look && danger);
  const bg = filled ? (danger ? c.error : google && sc.look ? googleButton.fill : c.accent) : 'transparent';
  const fg = disabled ? (sc.look ? c.ink3 : c.onSurfaceVariant) : filled ? (danger ? c.surface : google && sc.look ? googleButton.words : c.onAccent) : accent;
  // disabled: no primary or error colour; a text button has neither fill nor border
  const off = disabled && kind !== 'text' ? disabledBox(c, kind === 'primary') : null;
  return (
    <Pressable
      ref={(node) => { ref.current = node; focusRef?.(node); }} accessibilityRole="button" accessibilityLabel={spoken ?? label} accessibilityHint={hint} accessibilityState={{ disabled: disabled ?? false }} testID={testID}
      {...stillPress(disabled && !pressWhenDisabled ? undefined : onPress)}
      style={[styles.button, { borderRadius: radius.lg }, { minHeight: row ? sc.rowMin : compact && !sc.calm ? size.target : sc.buttonMin, flexDirection: 'row', backgroundColor: bg, borderColor: kind === 'text' ? 'transparent' : kind === 'outlined' && !danger ? c.outline : accent }, kind === 'outlined' ? { borderWidth: strong ? 2 : 1.5, ...(strong ? { borderColor: accent } : null) } : null, flush ? { paddingHorizontal: 0 } : null, tight ? { marginTop: 0 } : null, sc.look ? { borderWidth: 0, paddingVertical: space[2], paddingHorizontal: flush ? 0 : space[4], ...(disabled && kind !== 'text' ? { backgroundColor: c.hover, ...(google || !filled ? noLine(flush ? 0 : space[4]) : null) } : google ? { borderWidth: 1, borderColor: googleButton.line } : kind !== 'text' && !filled ? lineBox(c) : null) } : off]}
    >
      {mark && sc.look ? <View style={{ marginRight: space[2] }}>{mark}</View> : null}
      {icon ? <Text importantForAccessibility="no" accessibilityElementsHidden style={[styles.buttonText, sc.label, { color: fg, marginRight: space[2] }]}>{icon}</Text> : null}
      <Text style={[styles.buttonText, sc.label, { color: fg }, mark || icon ? { flexShrink: 1 } : null, google && sc.look ? { fontSize: googleButton.size, lineHeight: googleButton.lineHeight } : null, between && sc.look ? { flexGrow: 1, flexShrink: 1, textAlign: 'left', fontWeight: '400' } : null]}>{label}</Text>
      {between && sc.look ? <Icon name="next" small color={fg} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: 'row', alignItems: 'flex-start' },
  flex: { flex: 1 },
  icon: { fontSize: type.headline.size, lineHeight: type.headline.lineHeight, fontWeight: '700', marginRight: space[2] },
  title: { fontSize: type.headline.size, lineHeight: type.headline.lineHeight, fontWeight: weight(type.headline.weight), marginBottom: space[4] },
  heading: { fontSize: type.title.size, lineHeight: type.title.lineHeight, fontWeight: weight(type.title.weight), marginBottom: space[2] },
  body: { fontSize: type.body.size, lineHeight: type.body.lineHeight, fontWeight: weight(type.body.weight), marginBottom: space[4] },
  banner: { padding: space[4], marginBottom: space[4] },
  button: {
    justifyContent: 'center', alignItems: 'center', borderWidth: 2,
    paddingHorizontal: space[5], marginTop: space[4],
  },
  rowBox: { flexDirection: 'row', alignItems: 'center', padding: space[3], marginBottom: space[2], borderWidth: 2 },
  flatRow: { marginBottom: 0, borderWidth: 0, borderRadius: 0, paddingHorizontal: space[4] },
  /** A row of the look: no box, 48 high, in line with the words above it. */
  lookRow: { borderWidth: 0, backgroundColor: 'transparent', paddingHorizontal: 0, paddingVertical: space[2], marginBottom: 0 },
  markCalm: { width: 28, height: 28 },
  mark: { width: 24, height: 24, borderWidth: 2, marginRight: space[3] },
  chip: { alignSelf: 'flex-start', marginTop: space[1], marginRight: space[2], paddingHorizontal: space[3], borderRadius: radius.full, fontSize: type.caption.size, lineHeight: type.caption.lineHeight },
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
  const sc = useScale();
  const room = useWordsRoom(sc.regular.body.size * 10);
  return (
    <View style={{ ...(inline ? { marginTop: space[2] } : { position: 'absolute', left: space[4], right: space[4], bottom: space[4] + lift }), flexDirection: 'row', flexWrap: wraps ? 'wrap' : 'nowrap', justifyContent: 'flex-end', alignItems: 'center', padding: space[3], backgroundColor: c.surfaceContainerHigh, ...(sc.look ? { borderRadius: radius.control, backgroundColor: c.ink, paddingHorizontal: space[4] } : null) }}>
      <Text testID={testID} accessibilityLiveRegion="polite" style={[styles.body, asText(sc.regular.body), wraps ? room : { flexGrow: 1, width: 0 }, { color: sc.look ? c.onInk : c.onSurface, marginBottom: 0 }]}>{message}</Text>
      {onUndo && undoLabel ? (
        <Pressable accessibilityRole="button" accessibilityLabel={undoLabel} testID={undoTestID ?? (testID ? `${testID}-undo` : undefined)} {...stillPress(onUndo)} style={{ minHeight: size.target, justifyContent: 'center', paddingHorizontal: space[3] }}>
          <Text style={[styles.buttonText, asText(sc.regular.label), { color: sc.look ? c.onInk : c.primary }]}>{undoLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** A tab's icon and word. The chosen tab has full ink and a stronger word; its state is also spoken (components.md section 9). */
function TabFace({ icon, label, on, off, android_hyphenationFrequency }: { icon: IconName; label: string; on: boolean; off?: boolean; /** Passed to the word: a tab word is never hyphenated (STORY-073). */ android_hyphenationFrequency: 'none' }) {
  const c = useColors();
  const ink = off ? c.ink3 : on ? c.ink : c.ink2;
  return (
    <>
      <Icon name={icon} color={ink} testID={on ? 'tab-on' : undefined} />
      {/* the word stops growing at 17: five of them share the width of a phone */}
      <Text android_hyphenationFrequency={android_hyphenationFrequency} maxFontSizeMultiplier={17 / type.caption.size} style={[styles.buttonText, asText(type.caption), { color: ink, fontWeight: on ? '500' : '400', marginTop: 2 }]}>{label}</Text>
    </>
  );
}

export interface TabItem { /** Also the name of its icon. */ id: string; label: string; onPress: () => void; testID: string; /** What TalkBack reads instead of the word. */ spoken?: string; /** Not a page but a button ("Add"). */ button?: boolean; disabled?: boolean; /** Why it is off, for TalkBack. */ reason?: string; nodeRef?: (node: unknown) => void }
/** The bottom bar of Standard mode: an icon over a word, 56 dp, on the page's ground with a line above it. Only the destinations that exist for this person are passed in. */
export function TabBar({ tabs, current }: { tabs: TabItem[]; current: string }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  // one row at every text size: the words stop growing at 17, and five of those fit 320 (STORY-132)
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', backgroundColor: c.ground, paddingBottom: insets.bottom, borderTopWidth: 1, borderTopColor: c.line }}>
      {tabs.map((x) => (
        <Pressable
          key={x.id} ref={x.nodeRef} accessibilityRole={x.button ? 'button' : 'tab'} accessibilityLabel={x.spoken ?? x.label} accessibilityHint={x.reason} accessibilityState={x.button ? { disabled: x.disabled === true } : { selected: x.id === current }} testID={x.testID} onPress={x.onPress}
          style={{ flex: 1, minHeight: size.tab, paddingHorizontal: 0, paddingVertical: space[1], alignItems: 'center', justifyContent: 'center' }}
        >
          <TabFace icon={x.id as IconName} label={x.label} on={x.id === current} off={x.disabled} android_hyphenationFrequency="none" />
        </Pressable>
      ))}
    </View>
  );
}

/** A labelled row that opens something: the words, then a chevron that TalkBack skips. */
export function NavRow({ label, onPress, testID, icon, name, plain, children, disabled, accessibilityLabel, focusRef }: { /** It does something here instead of opening a page: no chevron. */ plain?: boolean; /** Receives the node, as `Button`'s does. */ focusRef?: (node: unknown) => void; /** The row's words. A row with more than one line passes them as children instead. */ label?: string; onPress: () => void; testID?: string; icon?: ReactNode; /** The look's icon at the start of the row; a person in Calm has none, as before. */ name?: IconName; children?: ReactNode; disabled?: boolean; accessibilityLabel?: string }) {
  const c = useColors();
  const sc = useScale();
  const fg = disabled ? c.onSurfaceVariant : c.onSurface;
  return (
    <Pressable ref={focusRef} accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label} accessibilityState={{ disabled: disabled ?? false }} testID={testID} {...stillPress(disabled ? undefined : onPress)} style={{ minHeight: sc.calm ? sc.rowMin : Math.max(sc.buttonMin, sc.look ? size.row : 56), flexDirection: 'row', alignItems: 'center', paddingVertical: space[3], paddingHorizontal: sc.look ? 0 : space[4] }}>
      {icon ? <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ marginRight: space[3] }}>{typeof icon === 'string' ? <Text style={[sc.body, { color: fg }]}>{icon}</Text> : icon}</View> : name && sc.look ? <View style={{ marginRight: space[3] }}><Icon name={name} color={c.ink2} /></View> : null}
      <View style={styles.flex}>{label ? <Text style={[styles.body, sc.body, { color: fg, marginBottom: 0 }]}>{label}</Text> : null}{children}</View>
      {sc.look && plain ? null : sc.look ? <EndArrow testID="row-chevron" /> : <View testID="row-chevron" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ width: 10, height: 10, marginLeft: space[3], borderTopWidth: 2, borderRightWidth: 2, borderColor: c.onSurfaceVariant, transform: [{ rotate: '45deg' }] }} />}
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
