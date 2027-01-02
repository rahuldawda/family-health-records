import { useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { AccessibilityInfo, findNodeHandle, useWindowDimensions, View } from 'react-native';
import { Text } from '../text.tsx';
import { useTranslation } from 'react-i18next';
import type { ReviewState, ReviewStore, ReviewValue } from '@fhr/core';
import { space } from '@fhr/ui';
import { Body, Button, useColors, useScale } from '../kit.tsx';
import { focusNode } from '../upload/focus.ts';
import { ChangeValue } from './ChangeValue.tsx';
import { ValueFrame } from './Frame.tsx';
import { HiddenLine } from './HiddenLine.tsx';
import { SaveNotices } from './Notices.tsx';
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
  const { width, fontScale } = useWindowDimensions();
  // STORY-107 (tokens.md 6.0b): in Standard, from 768 wide at normal text size, the two answers stand in one row; in Calm they are always stacked
  const row = !sc.calm && width >= 768 && fontScale <= 1;
  const half = row ? { flexGrow: 1, width: 0 } : null; // not flex: see the tab bar in kit.tsx
  const [pic, setPic] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [still, setStill] = useState(false);
  const [changing, setChanging] = useState(false);
  const [rowHidden, setRowHidden] = useState(false);
  const noRef = useRef<ComponentRef<typeof View>>(null);
  // closing the sheet without a save returns TalkBack focus to "No, change it"
  const closeSheet = () => { setChanging(false); setTimeout(() => focusNode({ handleOf: (n) => findNodeHandle(n as never) ?? null, setFocus: (h) => AccessibilityInfo.setAccessibilityFocus(h) }, noRef.current), 0); };
  const may = p.canAnswer && p.state.problem !== 'refused';
  const loading = pic === 'loading';
  // not yet 700 ms since the value came or anything last moved: off without a word (design section 157)
  const blocked = !p.online || p.state.saving || loading || !still;
  const act = (fn: () => void) => () => { if (!blocked) fn(); };
  // the notices stand straight under the answers, before "More" (design section 159); one place with and without answers, so they stay on the screen when those go
  const bar = (
    <View>
      {may ? (
        <View style={row ? { flexDirection: 'row', alignItems: 'stretch', gap: space[4] } : null}>
          <View style={half}><Button kind="primary" testID="review-yes" label={t('review.check.matches')} disabled={blocked} onPress={act(() => p.store.answer('matches'))} /></View>
          <View ref={noRef} collapsable={false} style={half}><Button kind="outlined" strong testID="review-no" label={t('review.check.changeIt')} disabled={blocked} onPress={act(() => setChanging(true))} /></View>
        </View>
      ) : null}
      <SaveNotices state={p.state} store={p.store} online={p.online || !may} below />
      {may ? <MoreMenu disabled={blocked} onNotResult={() => p.store.answer('notResult')} onSkip={() => p.store.skip()} /> : null}
      {may && loading ? <View style={{ marginTop: space[2] }}><Body testID="review-loading-reason" muted tight>{t('review.crop.loadingReason')}</Body></View> : null}
    </View>
  );
  return (
    <>
      <ValueFrame state={p.state} store={p.store} pictures={p.pictures} value={p.value} docDate={p.docDate} personName={p.personName} title={t('review.check.title')} titleId="review-check-title" onBack={p.onBack} onPicture={setPic} onStill={setStill} onHidden={setRowHidden} footer={p.footer} bar={bar}>
        <ReadBlock value={p.value} />
        <HiddenLine hidden={rowHidden} />
        {may
          ? <Text testID="review-question" style={[sc.body, { color: c.onSurface, fontWeight: '700' }]}>{t('review.check.question')}</Text>
          : <Body testID="review-readonly" muted>{t('review.onlyThese', { name: p.forName })}</Body>}
      </ValueFrame>
      {changing ? <ChangeValue state={p.state} store={p.store} value={p.value} online={p.online} onClose={closeSheet} /> : null}
    </>
  );
}
