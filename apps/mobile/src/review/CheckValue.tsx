import { useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { AccessibilityInfo, findNodeHandle, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { ReviewState, ReviewStore, ReviewValue } from '@fhr/core';
import { Body, Button, useColors, useScale } from '../kit.tsx';
import { focusNode } from '../upload/focus.ts';
import { ChangeValue } from './ChangeValue.tsx';
import { ValueFrame } from './Frame.tsx';
import { SaveNotices, Snack } from './Notices.tsx';
import { MoreMenu, ReadBlock } from './parts.tsx';
import type { Pictures } from './pictures.ts';

export interface CheckProps {
  state: ReviewState; store: ReviewStore; pictures: Pictures; value: ReviewValue; docDate: string | null; personName: string | null; forName: string;
  canAnswer: boolean; online: boolean; footer: ReactNode; onBack: () => void;
}

/** VR-2 Check this value: the row from the paper next to what the app read; "Yes, it matches", "No, change it" and More. Viewers see the same with no answer controls. */
export function CheckValue(p: CheckProps) {
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const [pic, setPic] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [changing, setChanging] = useState(false);
  const noRef = useRef<ComponentRef<typeof View>>(null);
  // closing the sheet without a save returns TalkBack focus to "No, change it"
  const closeSheet = () => { setChanging(false); setTimeout(() => focusNode({ handleOf: (n) => findNodeHandle(n as never) ?? null, setFocus: (h) => AccessibilityInfo.setAccessibilityFocus(h) }, noRef.current), 0); };
  const may = p.canAnswer && p.state.problem !== 'refused';
  const loading = pic === 'loading';
  const blocked = !p.online || p.state.saving || loading;
  const act = (fn: () => void) => () => { if (!blocked) fn(); };
  const bar = may ? (
    <View>
      <Snack state={p.state} store={p.store} />
      <Button kind="primary" testID="review-yes" label={t('review.check.matches')} disabled={blocked} onPress={act(() => p.store.answer('matches'))} />
      <View ref={noRef} collapsable={false}><Button kind="outlined" testID="review-no" label={t('review.check.changeIt')} disabled={blocked} onPress={act(() => setChanging(true))} /></View>
      <MoreMenu disabled={blocked} onNotResult={() => p.store.answer('notResult')} onSkip={() => p.store.skip()} />
    </View>
  ) : <Snack state={p.state} store={p.store} />;
  return (
    <>
      <ValueFrame state={p.state} store={p.store} pictures={p.pictures} value={p.value} docDate={p.docDate} personName={p.personName} title={t('review.check.title')} titleId="review-check-title" onBack={p.onBack} onPicture={setPic} footer={p.footer} bar={bar}>
        <ReadBlock value={p.value} />
        {may ? (
          <>
            <Text testID="review-question" style={[sc.body, { color: c.onSurface, fontWeight: '600' }]}>{t('review.check.question')}</Text>
            {loading ? <Body testID="review-loading-reason" muted>{t('review.crop.loadingReason')}</Body> : null}
          </>
        ) : <Body testID="review-readonly" muted>{t('review.onlyThese', { name: p.forName })}</Body>}
        <SaveNotices state={p.state} store={p.store} online={p.online || !may} />
      </ValueFrame>
      {changing ? <ChangeValue state={p.state} store={p.store} value={p.value} online={p.online} onClose={closeSheet} /> : null}
    </>
  );
}
