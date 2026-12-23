import { useRef, useState, type ComponentRef } from 'react';
import { AccessibilityInfo, findNodeHandle, Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { choosablePeople, showPersonButton, type PersonChoiceController } from '@fhr/core';
import { size, space } from '@fhr/ui';
import { useColors } from '../kit.tsx';
import { PersonSheet, WhoseButton, WhoseGone, WhoseNotSaved } from './PersonSheet.tsx';
import { usePersonChoice } from './usePersonChoice.ts';

export type PersonTab = 'home' | 'reports' | 'trends';

/**
 * The person button of Home, Reports and Trends (S5-B4) with its sheet, "not saved" line and "person gone" message. Nothing is drawn until the people and the stored
 * choice have loaded and at least two people can be chosen. `everyone` is Reports only (S5-B9 mounts it).
 */
export function PersonBar({ choice, tab, online = true, calm = false, everyone = false, part = 'both' }: { choice: PersonChoiceController; tab: PersonTab; online?: boolean; calm?: boolean; everyone?: boolean; /** Calm keeps only the button in the fixed top bar; the "not saved" line and the "gone" message go at the top of the content. */ part?: 'button' | 'notices' | 'both' }) {
  const st = usePersonChoice(choice);
  const [open, setOpen] = useState(false);
  const ref = useRef<ComponentRef<typeof Pressable>>(null);
  const close = () => {
    setOpen(false);
    // TalkBack goes back to the button.
    const node = ref.current ? findNodeHandle(ref.current) : null;
    if (node) setTimeout(() => AccessibilityInfo.setAccessibilityFocus(node), 300);
  };
  if (st.status !== 'ready') return null;
  const r = choice.resolve(tab);
  const name = st.people.find((x) => x.id === r.personId);
  const notices = st.notSaved || st.unsure || st.goneNotice ? (
    <View style={{ marginBottom: space[3] }}>
      {st.notSaved || st.unsure ? <WhoseNotSaved unsure={st.unsure} /> : null}
      {st.goneNotice ? <WhoseGone calm={calm} onDismiss={() => choice.dismissGone()} /> : null}
    </View>
  ) : null;
  if (part === 'notices') return notices;
  const hasButton = showPersonButton(st.people) && (name || r.everyone);
  const showEveryone = everyone && tab === 'reports' && choosablePeople(st.people).length >= 2;
  const button = hasButton ? (
    <>
      <WhoseButton anchor={ref} name={name?.name ?? ''} isYou={name?.isYou} everyone={r.everyone} expanded={open} calm={calm} onOpen={() => { setOpen(true); void choice.refreshPeople(); }} />
      {open ? (
        <PersonSheet
          people={st.people} selectedId={r.personId} everyone={r.everyone} showEveryone={showEveryone} offline={!online}
          status={st.people.length > 0 ? 'ready' : st.refresh === 'failed' ? 'error' : 'loading'}
          onPick={(id) => { close(); void choice.pick(id); }} onPickEveryone={() => { close(); void choice.pickEveryone(); }}
          onClose={close} onRetry={() => void choice.refreshPeople()}
        />
      ) : null}
    </>
  ) : null;
  if (part === 'button') return button;
  return <View style={{ alignItems: 'flex-start', marginBottom: space[3] }}>{button}{notices}</View>;
}

/** What a tab shows in place of its person content when the people or the stored choice could not load (offline, or a load error). One retry for both. */
export function PersonLoadState({ choice, online, calm = false }: { choice: PersonChoiceController; online: boolean; calm?: boolean }) {
  const { t } = useTranslation();
  const c = useColors();
  const st = usePersonChoice(choice);
  if (st.status !== 'error') return null;
  const body = { color: c.onSurface, fontSize: calm ? 22 : 18, lineHeight: calm ? 30 : 26, marginBottom: space[3] } as const;
  return (
    <View testID="whose-load-state" accessibilityLiveRegion="polite" style={{ marginVertical: space[3] }}>
      {online ? <Text accessibilityRole="alert" style={body}>{t('common.loadFailed')}</Text> : (
        <>
          <Text style={[body, { fontWeight: '700' }]}>{t('family.needsConnection')}</Text>
          <Text style={body}>{t('person.offlineHelp')}</Text>
        </>
      )}
      <Pressable testID="whose-load-retry" accessibilityRole="button" accessibilityLabel={t('common.tryAgain')} onPress={() => void choice.load()} style={{ minHeight: calm ? size.targetCalm : size.targetMain, alignItems: 'center', justifyContent: 'center', borderRadius: 999, backgroundColor: c.primary, paddingHorizontal: space[5] }}>
        <Text style={{ color: c.onPrimary, fontSize: calm ? 22 : 18, fontWeight: '500' }}>{t('common.tryAgain')}</Text>
      </Pressable>
    </View>
  );
}

/** The zero-size signal that the people and the stored choice have settled (a test can tell "one person, no button" from "not loaded yet"). Hidden from TalkBack. */
export function WhoseLoaded({ choice }: { choice: PersonChoiceController }) {
  const st = usePersonChoice(choice);
  if (st.status !== 'ready') return null;
  return <View testID="whose-loaded" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ width: 0, height: 0 }} />;
}
