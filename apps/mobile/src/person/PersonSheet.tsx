import { useEffect, useRef, useState, type ComponentRef, type Ref } from 'react';
import { AccessibilityInfo, Modal, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { Text } from '../text.tsx';
import { useTranslation } from 'react-i18next';
import { goneDismissMs, type ChoicePerson } from '@fhr/core';
import { icon, space, size, typeCalmClose, typeLook } from '@fhr/ui';
import { initialsOf } from '../initials.ts';
import { Group, NavRow, useColors } from '../kit.tsx';
import { Icon } from '../Icon.tsx';
import { useLook, useSide } from '../look.ts';
import { useTitleCap } from '../title-cap.ts';
import { RoomyText } from '../text-scale.tsx';
import { usePersonButtonHeight } from './button-height.ts';
import { asText, useRegular, useRadius } from '../regular-sizes.tsx';
import { LoadState } from '../LoadState.tsx';
import { PersonRow } from '../rows.tsx';

export interface PersonSheetProps {
  /** Exactly what the server listed, own person first. The sheet never adds or removes a row; a child waiting and a withdrawn adult are listed but cannot be chosen. */
  people: ChoicePerson[];
  selectedId: string | null;
  everyone?: boolean;
  /** Reports only: the first row is "Everyone". */
  showEveryone?: boolean;
  status?: 'ready' | 'loading' | 'error';
  /** The phone has no connection: every row but the selected one is disabled and says "Needs a connection". */
  offline?: boolean;
  onPick: (id: string) => void;
  onPickEveryone?: () => void;
  onClose: () => void;
  onRetry?: () => void;
  /** Home only: the two pages that are reached from the name (STORY-132 AC10). */
  menu?: PersonMenu;
}
export interface PersonMenu { onSettings: () => void; onActivity: () => void }

const STAR = '\u2605';
const DOWN = '\u25BE';

const useBody = () => ({ color: useColors().onSurface, ...asText(useRegular().close.body) }) as const;
const useNote = () => ({ color: useColors().onSurfaceVariant, ...asText(useRegular().close.small) }) as const;

function Row(r: { testID: string; selected: boolean; disabled: boolean; onPress: () => void; mark: string; children: React.ReactNode; label: string }) {
  const radius = useRadius();
  const c = useColors();
  const reg = useRegular();
  return (
    <Pressable
      testID={r.testID} accessibilityRole="button" accessibilityLabel={r.label} accessibilityState={{ selected: r.selected, disabled: r.disabled }}
      onPress={r.onPress}
      style={{ minHeight: reg.row, flexDirection: 'row', alignItems: 'center', paddingVertical: space[2], paddingHorizontal: space[3], borderRadius: radius.md, backgroundColor: r.selected ? c.primaryContainer : 'transparent' }}
    >
      <View importantForAccessibility="no" accessibilityElementsHidden style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.surfaceContainerHigh, alignItems: 'center', justifyContent: 'center', marginRight: space[3] }}>
        <Text style={{ color: c.onSurface, fontWeight: '700', fontSize: reg.close.body.size }}>{r.mark}</Text>
      </View>
      <View style={{ flex: 1 }}>{r.children}</View>
    </Pressable>
  );
}
function Selected({ id }: { id: string }) {
  const { t } = useTranslation();
  const body = useBody();
  return <Text testID={`whose-selected-${id}`} style={[body, { fontWeight: '700' }]}><Text style={{ marginRight: space[1] }}>{t('common.iconTick')}</Text>{t('person.selected')}</Text>;
}

/** CM-4 "Whose reports?" (S5-B4, Android): a bottom sheet. System Back closes it; "Close" is there for TalkBack users. Selected is a check and the word. */
export function PersonSheet(p: PersonSheetProps) {
  const radius = useRadius();
  const { t } = useTranslation();
  const c = useColors();
  const online = !(p.offline ?? false);
  const status = p.status ?? 'ready';
  const off = (selected: boolean) => !online && !selected;
  const you = t('family.list.you');
  const age = (n: number) => t('family.list.age', { age: n });
  const note = useNote();
  const body = useBody();
  const reg = useRegular();
  const look = useLook();
  const side = useSide();
  const everyoneLabel = [t('person.everyone'), off(p.everyone === true) ? t('family.needsConnection') : ''].filter(Boolean).join('. ');
  const onEveryone = () => { if (off(p.everyone === true)) return; if (p.everyone) p.onClose(); else p.onPickEveryone?.(); };
  const title = look ? { ...reg.type.title } : reg.close.title;
  return (
    <Modal transparent animationType="slide" visible onRequestClose={p.onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: c.scrim }}>
        <View testID="whose-sheet" accessibilityViewIsModal accessibilityLabel={t('person.sheet.title')} style={{ backgroundColor: look ? c.surfaceContainer : c.surface, padding: space[4], paddingHorizontal: look ? side : space[4], borderTopLeftRadius: look ? radius.surface : radius.lg, borderTopRightRadius: look ? radius.surface : radius.lg, maxHeight: '90%' }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end' }}>
            <RoomyText points={title.size * 4.5} accessibilityRole="header" testID="whose-title" style={[body, { ...asText(title), fontWeight: '700' }]}>{t('person.sheet.title')}</RoomyText>
            <Pressable testID="whose-close" accessibilityRole="button" accessibilityLabel={t('person.sheet.close')} onPress={p.onClose} style={{ minHeight: size.target, minWidth: size.target, justifyContent: 'center', ...(look ? { paddingLeft: space[3], alignItems: 'flex-end' } : { paddingHorizontal: space[3] }) }}>
              <Text style={[body, { color: c.primary }]}>{t('person.sheet.close')}</Text>
            </Pressable>
          </View>
          {status === 'loading' ? <Text testID="whose-loading" accessibilityLiveRegion="polite" style={body}>{t('person.loading')}</Text> : null}
          {status === 'error' ? (
            <LoadState testID="whose-error" retryTestID="whose-retry" onRetry={p.onRetry}>
            <View testID="whose-error" accessibilityRole="alert" accessibilityLiveRegion="polite">
              <Text style={body}>{t('person.loadFailed')}</Text>
              <Pressable testID="whose-retry" accessibilityRole="button" accessibilityLabel={t('common.tryAgain')} onPress={p.onRetry} style={{ minHeight: reg.row, justifyContent: 'center', alignItems: 'center', borderRadius: 999, backgroundColor: c.accent, marginTop: space[3] }}>
                <Text style={[body, { color: c.onAccent }]}>{t('common.tryAgain')}</Text>
              </Pressable>
            </View>
            </LoadState>
          ) : null}
          {status === 'ready' ? (
            <ScrollView keyboardShouldPersistTaps="handled" testID="whose-list" accessibilityRole="list">
              {p.showEveryone ? (
                look ? (
                  <PersonRow
                    testID="whose-row-everyone" name={t('person.everyone')} mark={STAR} selected={p.everyone === true} selectedTestID="whose-selected-everyone" off={off(p.everyone === true)} label={everyoneLabel} onPress={onEveryone}
                    lines={off(p.everyone === true) ? [{ text: t('family.needsConnection'), testID: 'whose-offline-reason-everyone' }] : []}
                  />
                ) : (
                <View style={{ borderBottomWidth: 2, borderBottomColor: c.outline, paddingBottom: space[1], marginBottom: space[1] }}>
                  <Row
                    testID="whose-row-everyone" selected={p.everyone === true} disabled={off(p.everyone === true)} mark={STAR}
                    label={everyoneLabel}
                    onPress={onEveryone}
                  >
                    <Text style={[body, { fontWeight: '700' }]}>{t('person.everyone')}</Text>
                    {off(p.everyone === true) ? <Text testID="whose-offline-reason-everyone" style={note}>{t('family.needsConnection')}</Text> : null}
                    {p.everyone ? <Selected id="everyone" /> : null}
                  </Row>
                </View>
                )
              ) : null}
              <Group tight>
              {p.people.map((x) => {
                const selected = !p.everyone && x.id === p.selectedId;
                const blocked = x.waiting === true || x.withdrawn === true;
                const offline = off(selected);
                const disabled = blocked || offline;
                const label = [x.isYou ? `${x.name} ${you}` : x.name, age(x.age), x.waiting ? t('family.list.waiting') : '', x.withdrawn ? t('family.withdraw.chip') : '', offline && !blocked ? t('family.needsConnection') : '', selected ? t('person.selected') : ''].filter(Boolean).join(', ');
                const press = () => { if (selected) p.onClose(); else if (!disabled) p.onPick(x.id); };
                if (look) return (
                  <PersonRow
                    key={x.id} testID={`whose-row-${x.id}`} name={x.name} you={x.isYou ? you : undefined} selected={selected} selectedTestID={`whose-selected-${x.id}`} off={disabled} label={label} onPress={press}
                    lines={[{ text: age(x.age) }, ...(x.waiting ? [{ text: t('family.list.waiting'), testID: `whose-waiting-${x.id}` }] : []), ...(x.withdrawn ? [{ text: t('family.withdraw.chip'), testID: `whose-withdrawn-${x.id}` }] : []), ...(offline && !blocked ? [{ text: t('family.needsConnection'), testID: `whose-offline-reason-${x.id}` }] : [])]}
                  />
                );
                return (
                  <Row
                    key={x.id} testID={`whose-row-${x.id}`} selected={selected} disabled={disabled} mark={initialsOf(x.name)}
                    label={label}
                    onPress={press}
                  >
                    <Text style={body}><Text style={{ fontWeight: '700' }}>{x.name}</Text>{x.isYou ? ` ${you}` : ''}<Text style={note}>{` ${age(x.age)}`}</Text></Text>
                    {x.waiting ? <Text testID={`whose-waiting-${x.id}`} style={note}>{t('family.list.waiting')}</Text> : null}
                    {x.withdrawn ? <Text testID={`whose-withdrawn-${x.id}`} style={note}>{t('family.withdraw.chip')}</Text> : null}
                    {offline && !blocked ? <Text testID={`whose-offline-reason-${x.id}`} style={note}>{t('family.needsConnection')}</Text> : null}
                    {selected ? <Selected id={x.id} /> : null}
                  </Row>
                );
              })}
              </Group>
            </ScrollView>
          ) : null}
          {p.menu ? (
            <View style={{ marginTop: space[2], paddingTop: space[2], borderTopWidth: 1, borderTopColor: c.line }}>
              <NavRow testID="more-settings" name="settings" label={t('home.settings')} onPress={p.menu.onSettings} />
              <NavRow testID="more-activity" name="activity" label={t('nav.activity')} onPress={p.menu.onActivity} />
            </View>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

/** The size and line of the page title on Home. */
function useBigTitle(): [number, number] {
  const { width } = useWindowDimensions();
  const big = width < 390 ? typeLook.titlePhoneNarrow : typeLook.titlePhone;
  return [big.size, big.lineHeight];
}
/** One line of the title at the person's text size, at least 56: the room kept while the names load and the least height of the button, so nothing below moves (STORY-120 AC5). */
export function useTitleRoom(): number {
  const { fontScale } = useWindowDimensions();
  const [size, line] = useBigTitle();
  const cap = useTitleCap(size, line);
  return Math.max(56, cap.style.lineHeight * Math.min(fontScale, cap.maxFontSizeMultiplier));
}

/** The person button of Home, Reports and Trends: the initials, "<name> (you)" or "Everyone", and a down arrow. TalkBack says "Showing: <name> (you)". At least as high as a main button; a long name wraps. */
export function WhoseButton({ name, isYou, everyone, expanded, onOpen, calm, anchor, title }: { /** Home: the name is the page's title, in the large size. */ title?: boolean; name: string; isYou?: boolean; everyone?: boolean; expanded: boolean; onOpen: () => void; calm?: boolean; anchor?: Ref<ComponentRef<typeof Pressable>> }) {
  const { t } = useTranslation();
  const c = useColors();
  const minHeight = usePersonButtonHeight(calm);
  const reg = useRegular(calm);
  const label = everyone ? t('person.showingEveryone') : isYou ? t('person.showingYou', { name: name }) : t('person.showing', { name: name });
  const words = asText((calm ? typeCalmClose : reg.close).body);
  const look = useLook() && !calm;
  const cap = useTitleCap(...useBigTitle());
  const titleHeight = useTitleRoom();
  const { fontScale } = useWindowDimensions();
  const [wraps, setWraps] = useState(false);
  // a name of more than one line: the arrow stands beside its first line
  const besideLineOne = title && wraps ? { alignSelf: 'flex-start', marginTop: (cap.style.lineHeight * Math.min(fontScale, cap.maxFontSizeMultiplier) - icon.small * Math.min(Math.max(fontScale, 1), 1.6)) / 2 } as const : null;
  if (look) return (
    <Pressable ref={anchor} testID="whose-button" accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ expanded: expanded }} onPress={onOpen} style={{ minHeight: title ? titleHeight : size.target, flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: title ? space[1] : space[2] }}>
      {title
        ? <Text testID="home-title" onTextLayout={(e) => setWraps(e.nativeEvent.lines.length > 1)} accessibilityRole="header" maxFontSizeMultiplier={cap.maxFontSizeMultiplier} style={{ ...cap.style, color: c.ink, flexShrink: 1 }}>{everyone ? t('person.everyone') : name}</Text>
        : <Text style={{ ...asText(reg.type.body), color: c.ink2, flexShrink: 1 }}>{everyone ? t('person.everyone') : name}</Text>}
      <View style={besideLineOne}><Icon name="down" small color={c.ink3} /></View>
    </Pressable>
  );
  return (
    <Pressable
      ref={anchor} testID="whose-button" accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ expanded: expanded }} onPress={onOpen}
      style={{ minHeight, flexDirection: 'row', alignItems: 'center', paddingHorizontal: space[4], paddingVertical: space[2], borderRadius: 24, borderWidth: 1, borderColor: c.primary }}
    >
      <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ minWidth: words.lineHeight, paddingHorizontal: space[1], borderRadius: 15, backgroundColor: c.surfaceContainerHigh, alignItems: 'center', marginRight: space[2] }}>
        <Text maxFontSizeMultiplier={1.3} style={{ color: c.onSurface, fontWeight: '700', fontSize: typeLook.quiet.size, lineHeight: words.lineHeight }}>{everyone ? STAR : initialsOf(name)}</Text>
      </View>
      <Text testID="whose-name" style={{ flexShrink: 1, color: c.primary, ...words, fontWeight: '500' }}>{everyone ? t('person.everyone') : isYou ? <>{name} {t('family.list.you')}</> : name}</Text>
      <Text importantForAccessibility="no" accessibilityElementsHidden style={{ color: c.primary, ...words, marginLeft: space[2] }}>{DOWN}</Text>
    </Pressable>
  );
}

/** The "person gone" message: one nameless string, announced, dismissible with a labelled text button, hidden by itself (15 s with a screen reader on). */
export function WhoseGone({ onDismiss, calm = false, ms }: { onDismiss: () => void; calm?: boolean; ms?: number }) {
  const radius = useRadius();
  const { t } = useTranslation();
  const c = useColors();
  const reg = useRegular(calm);
  const text = asText((calm ? typeCalmClose : reg.close).body);
  const done = useRef(onDismiss);
  useEffect(() => { done.current = onDismiss; });
  // A message that appears with its words already in it is often not read out: say it once.
  useEffect(() => { AccessibilityInfo.announceForAccessibility(t('person.gone')); }, [t]);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let live = true;
    void (async () => {
      const reader = ms === undefined ? await AccessibilityInfo.isScreenReaderEnabled().catch(() => false) : false;
      if (live) timer = setTimeout(() => done.current(), ms ?? goneDismissMs(reader));
    })();
    return () => { live = false; if (timer) clearTimeout(timer); };
  }, [ms]);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', flexWrap: 'wrap', padding: space[3], borderRadius: radius.md, backgroundColor: c.primaryContainer }}>
      <RoomyText points={text.fontSize * 8} testID="whose-gone" accessibilityRole="alert" accessibilityLiveRegion="polite" style={{ color: c.onPrimaryContainer, ...text }}>{t('person.gone')}</RoomyText>
      <Pressable testID="whose-gone-dismiss" accessibilityRole="button" accessibilityLabel={t('common.dismiss')} onPress={onDismiss} style={{ minHeight: calm ? size.targetCalm : size.target, minWidth: size.target, justifyContent: 'center', paddingHorizontal: space[3] }}>
        <Text style={{ color: c.onPrimaryContainer, textDecorationLine: 'underline', fontSize: text.fontSize }}>{t('common.dismiss')}</Text>
      </Pressable>
    </View>
  );
}

/** "We could not remember your choice." under the button when a pick could not be saved (the tab switched for this session anyway); `unsure`: no answer, so it only may not be remembered. */
export function WhoseNotSaved({ unsure }: { unsure?: boolean } = {}) {
  const { t } = useTranslation();
  const note = useNote();
  return <Text testID="whose-not-saved" accessibilityLiveRegion="polite" style={{ ...note, marginTop: space[1] }}>{unsure ? t('person.unsure') : t('person.notSaved')}</Text>;
}
