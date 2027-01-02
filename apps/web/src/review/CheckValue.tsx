import { InfoSign } from '../look/InfoSign.tsx';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { ReviewState, ReviewStore, ReviewValue } from '@fhr/core';
import { ChangeValue } from './ChangeValue.tsx';
import { ValueFrame } from './Frame.tsx';
import { HiddenLine } from './HiddenLine.tsx';
import { SaveNotices, Snack } from './Notices.tsx';
import { AiChip, MoreMenu, ReadBlock } from './parts.tsx';
import type { Pictures } from './pictures.ts';

export interface CheckProps {
  state: ReviewState; store: ReviewStore; pictures: Pictures; value: ReviewValue; docDate: string | null; personName: string | null; forName: string;
  canAnswer: boolean; online: boolean; wide: boolean; calm: boolean; footer: ReactNode; onBack: () => void;
}

/** VR-2 Check this value: the row from the paper next to what the app read; "Yes, it matches", "No, change it" and More. Viewers see the same with no answer controls. */
export function CheckValue(p: CheckProps) {
  const { t } = useTranslation();
  const [pic, setPic] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [still, setStill] = useState(false);
  const [changing, setChanging] = useState(false);
  const [rowHidden, setRowHidden] = useState(false);
  const refused = p.state.problem === 'refused';
  const may = p.canAnswer && !refused;
  const loading = pic === 'loading';
  // not yet 700 ms since the value came or anything last moved: off without a word (design section 157)
  const blocked = !p.online || p.state.saving || loading || !still;
  const act = (fn: () => void) => () => { if (!blocked) fn(); };
  return (
    <>
      <ValueFrame {...p} titleKey="check" title={t('review.check.title')} backId="review-check-back" titleId="review-check-title" onPicture={setPic} onStill={setStill} onHidden={setRowHidden} ai={<AiChip origin={p.value.origin} />}>
        <ReadBlock value={p.value} calm={p.calm} />
        {p.wide ? null : <HiddenLine hidden={rowHidden} />}
        <Snack state={p.state} store={p.store} reserve />
        {may ? (
          <>
            <p className="review-question" data-testid="review-question">{t('review.check.question')}</p>
            <div className="review-actions">
              <button type="button" id="review-yes" className="btn btn-primary" data-testid="review-yes" aria-disabled={blocked || undefined} onClick={act(() => p.store.answer('matches'))}>{t('review.check.matches')}</button>
              <button type="button" className="btn btn-outlined review-no" data-testid="review-no" aria-disabled={blocked || undefined} onClick={act(() => setChanging(true))}>{t('review.check.changeIt')}</button>
            </div>
          </>
        ) : <div className="review-readonly-row"><InfoSign /><p className="note review-readonly" data-testid="review-readonly">{t('review.onlyThese', { name: p.forName })}</p></div>}
        {/* straight under the answers, before "More" (design section 159); one place with and without answers, so it stays on the screen when they go */}
        {changing ? null : <SaveNotices state={p.state} store={p.store} online={p.online || !may} />}
        {may ? (
          <>
            <MoreMenu disabled={blocked} onNotResult={() => p.store.answer('notResult')} onSkip={() => p.store.skip()} />
            {loading ? <p className="note" data-testid="review-loading-reason">{t('review.crop.loadingReason')}</p> : null}
          </>
        ) : null}
      </ValueFrame>
      {changing ? <ChangeValue state={p.state} store={p.store} value={p.value} online={p.online} onClose={() => setChanging(false)} /> : null}
    </>
  );
}
