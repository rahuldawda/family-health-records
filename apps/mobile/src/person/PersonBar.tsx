import { useRef, useState, type ComponentRef } from 'react';
import { AccessibilityInfo, findNodeHandle, Pressable, useWindowDimensions, View } from 'react-native';
import { Text } from '../text.tsx';
import { useTranslation } from 'react-i18next';
import { choosablePeople, showPersonButton, type PersonChoiceController } from '@fhr/core';
import { size, space, typeCalmClose } from '@fhr/ui';
import { useColors } from '../kit.tsx';
import { PersonSheet, type PersonMenu, useTitleRoom, WhoseButton, WhoseGone, WhoseNotSaved } from './PersonSheet.tsx';
import { usePersonChoice } from './usePersonChoice.ts';
import { usePersonButtonHeight } from './button-height.ts';
import { asText, regularSizes } from '../regular-sizes.tsx';
import { LoadState } from '../LoadState.tsx';

export type PersonTab = 'home' | 'reports' | 'trends';

const NBSP = '\u00a0';

/**
 * The person button of Home, Reports and Trends (S5-B4) with its sheet, "not saved" line and "person gone" message. The button is drawn only once the people and the stored
 * choice have loaded and at least two people can be chosen; until then, and with one person, its room stays empty, so nothing under it moves while someone is pressing it. `everyone` is Reports only (S5-B9 mounts it).
 */
export function PersonBar({ choice, tab, online = true, calm = false, everyone = false, part = 'both', menu }: { /** Home in the new look: the name is the page's title and is always there once the people have answered, because Settings and Activity are behind it. */ menu?: PersonMenu; choice: PersonChoiceController; tab: PersonTab; online?: boolean; calm?: boolean; everyone?: boolean; /** Calm keeps only the button in the fixed top bar; the "not saved" line and the "gone" message go at the top of the content. */ part?: 'button' | 'notices' | 'both' }) {
  const { t } = useTranslation();
  const st = usePersonChoice(choice);
  const [open, setOpen] = useState(false);
  const { width, fontScale } = useWindowDimensions();
  const roomHeight = usePersonButtonHeight(calm);
  const titleHeight = useTitleRoom();
  const reg = regularSizes(calm);
  const text = asText((calm ? typeCalmClose : reg.close).body);
  // The label runs to two lines beside Settings on a phone's Calm bar, and on any phone at large text: the room takes two lines there.
  const roomText = (calm && width < 600) || width / fontScale < 220 ? `${NBSP}\n${NBSP}` : NBSP;
  const ref = useRef<ComponentRef<typeof Pressable>>(null);
  const close = () => {
    setOpen(false);
    // TalkBack goes back to the button.
    const node = ref.current ? findNodeHandle(ref.current) : null;
    if (node) setTimeout(() => AccessibilityInfo.setAccessibilityFocus(node), 300);
  };
  const ready = st.status === 'ready';
  const r = ready ? choice.resolve(tab) : null;
  const name = r ? st.people.find((x) => x.id === r.personId) : undefined;
  const notices = ready && (st.notSaved || st.unsure || st.goneNotice) ? (
    <View style={{ marginBottom: space[3] }}>
      {st.notSaved || st.unsure ? <WhoseNotSaved unsure={st.unsure} /> : null}
      {st.goneNotice ? <WhoseGone calm={calm} onDismiss={() => choice.dismissGone()} /> : null}
    </View>
  ) : null;
  if (part === 'notices') return notices;
  const answered = ready || st.status === 'error';
  const hasButton = menu ? answered : r !== null && showPersonButton(st.people) && (name || r.everyone);
  const showEveryone = everyone && tab === 'reports' && choosablePeople(st.people).length >= 2;
  const button = hasButton ? (
    <>
      <WhoseButton anchor={ref} name={name?.name ?? (menu ? t('home.title') : '')} isYou={name?.isYou} everyone={r?.everyone} title={!!menu} expanded={open} calm={calm} onOpen={() => { setOpen(true); void choice.refreshPeople(); }} />
      {open ? (
        <PersonSheet
          people={st.people} selectedId={r?.personId ?? null} everyone={r?.everyone} menu={menu && { onSettings: () => { setOpen(false); menu.onSettings(); }, onActivity: () => { setOpen(false); menu.onActivity(); } }} showEveryone={showEveryone} offline={!online}
          status={st.people.length > 0 ? 'ready' : st.refresh === 'failed' ? 'error' : 'loading'}
          onPick={(id) => { close(); void choice.pick(id); }} onPickEveryone={() => { close(); void choice.pickEveryone(); }}
          onClose={close} onRetry={() => void choice.refreshPeople()}
        />
      ) : null}
    </>
  ) : menu ? (
    // the name has not come yet: its room, and the emergency card already stands beside it
    <View testID="whose-space" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ minHeight: titleHeight, flexShrink: 1 }} />
  ) : (
    // The button's room (STORY-058), with nothing to see or hear.
    <View testID="whose-space" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ minHeight: roomHeight, justifyContent: 'center', paddingVertical: space[2], borderWidth: 1, borderColor: 'transparent' }}>
      <Text style={{ ...text }}>{roomText}</Text>
    </View>
  );
  if (part === 'button') return button;
  return <View style={{ alignItems: 'flex-start', marginBottom: space[3] }}>{button}{notices}</View>;
}

/** What a tab shows in place of its person content when the people or the stored choice could not load (offline, or a load error). One retry for both. */
export function PersonLoadState({ choice, online, calm = false }: { choice: PersonChoiceController; online: boolean; calm?: boolean }) {
  const { t } = useTranslation();
  const c = useColors();
  const st = usePersonChoice(choice);
  const reg = regularSizes(calm);
  if (st.status !== 'error') return null;
  const text = asText((calm ? typeCalmClose : reg.close).body);
  const body = { color: c.onSurface, ...text, marginBottom: space[3] } as const;
  return (
    <LoadState on={!calm} offline={!online} noticeAbove testID="whose-load-state" retryTestID="whose-load-retry" onRetry={() => void choice.load()}>
    <View testID="whose-load-state" accessibilityLiveRegion="polite" style={{ marginVertical: space[3] }}>
      {online ? <Text accessibilityRole="alert" style={body}>{t('common.loadFailed')}</Text> : (
        <Text style={[body, { fontWeight: '700' }]}>{t('family.needsConnection')}</Text>
      )}
      <Pressable testID="whose-load-retry" accessibilityRole="button" accessibilityLabel={t('common.tryAgain')} onPress={() => void choice.load()} style={{ minHeight: calm ? size.targetCalm : reg.main, alignItems: 'center', justifyContent: 'center', borderRadius: 999, backgroundColor: c.accent, paddingHorizontal: space[5] }}>
        <Text style={{ color: c.onAccent, fontSize: text.fontSize, fontWeight: '500' }}>{t('common.tryAgain')}</Text>
      </Pressable>
    </View>
    </LoadState>
  );
}

/** The zero-size signal that the people and the stored choice have settled (a test can tell "one person, no button" from "not loaded yet"). Hidden from TalkBack. */
export function WhoseLoaded({ choice }: { choice: PersonChoiceController }) {
  const st = usePersonChoice(choice);
  if (st.status !== 'ready') return null;
  return <View testID="whose-loaded" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ width: 0, height: 0 }} />;
}
