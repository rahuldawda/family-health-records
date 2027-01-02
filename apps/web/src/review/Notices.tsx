import { useEffect, useState, type PointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Notice } from '../look/Notice.tsx';
import type { ReviewState, ReviewStore } from '@fhr/core';
import { cameByMove, isMove } from './pointer.ts';
import { snackWords } from './words.ts';

/** What the person is told about the save: saving, offline, failed (with Try again), not waiting any more, not allowed, too many. Fixed words only. */
export function SaveNotices({ state, store, online, inDialog = false }: { state: ReviewState; store: ReviewStore; online: boolean; inDialog?: boolean }) {
  const { t } = useTranslation();
  const pr = state.problem;
  return (
    <div className="review-notices">
      {state.saving ? <p role="status" data-testid="review-saving">{t('review.saving')}</p> : null}
      {!online ? <p className="note" data-testid="review-offline-reason">{t('review.offline')}</p> : null}
      {pr === 'saveError' ? <div role="alert" className="banner banner-error"><p data-testid="review-save-error">{t('review.saveFailed')}</p><button type="button" className="btn btn-outlined" data-testid="review-save-retry" onClick={() => void store.retrySave()}>{t('common.tryAgain')}</button></div> : null}
      {pr === 'gone' ? <p role="status" data-testid="review-gone">{t('review.gone')}</p> : null}
      {pr === 'refused' ? <Notice kind="failed" live="alert" testId="review-refused">{t('review.refused')}</Notice> : null}
      {pr === 'limit' ? <Notice kind="failed" live="alert" testId="review-limit">{t('review.limit')}</Notice> : null}
      {!inDialog && state.lastFailed ? <Notice kind="failed" live="status" testId="review-last-failed">{t('review.lastFailed')}</Notice> : null}
    </div>
  );
}

/** A press that began on the button counts, although the bar is pushed away under a still pointer before it is let go (the next value's picture arrives): let go where the button stood at the start, it acts.
 *  Slid off that place, it does nothing; a scroll calls it off (`pointercancel`). The keyboard and screen readers go through the button's own click. */
function pressedWhereItStood(press: PointerEvent<HTMLButtonElement>, act: () => void): void {
  if (press.button !== 0 || !press.isPrimary) return;
  const at = press.currentTarget.getBoundingClientRect();
  const end = (e: globalThis.PointerEvent) => {
    if (e.pointerId !== press.pointerId) return;
    window.removeEventListener('pointerup', end, true);
    window.removeEventListener('pointercancel', end, true);
    // after the button's own click, so that the release cannot fall on what takes this place next; a second call does nothing
    if (e.type === 'pointerup' && e.clientX >= at.left && e.clientX <= at.right && e.clientY >= at.top && e.clientY <= at.bottom) setTimeout(act, 0);
  };
  window.addEventListener('pointerup', end, true);
  window.addEventListener('pointercancel', end, true);
}

/** "Marked as matching. Undo" and its kind: Undo only for the two held answers; "Value changed." has none. The held answer waits while the person points at it or has the focus on it. A page that moved under a pointer that stands still is no pointing: after "Yes, it matches" the message can come up exactly there, and it stayed, with its answer unsent, until the mouse was moved. */
export function Snack({ state, store, reserve = false }: { state: ReviewState; store: ReviewStore; /** Keep the message's place while it is not shown, so the buttons below never move: the free height before the first one, the last one's own size after it (design section 152). */ reserve?: boolean }) {
  const { t } = useTranslation();
  const s = state.snackbar;
  // the last message this screen showed: each value is a new screen, so it is forgotten with the value
  const [last, setLast] = useState(s);
  if (s && s !== last) setLast(s);
  // gone from the page while the time stood still: no "left" comes for it any more, so the time goes on here (nothing held: nothing happens)
  useEffect(() => () => store.resumeSnackbar(), [store]);
  if (!s) {
    if (!reserve) return null;
    // drawn again, neither seen nor read nor pressable, so that it keeps its own height at any text size
    return (
      <div className="review-snack-slot" aria-hidden="true">
        {last ? (
          <div className="snackbar review-snackbar review-snackbar--gone">
            <span>{snackWords(t, last.kind)}</span>
            {last.undo ? <button type="button" className="btn btn-text snackbar-undo" tabIndex={-1}>{t('common.undo')}</button> : null}
          </div>
        ) : null}
      </div>
    );
  }
  const bar = (
    <div className="snackbar review-snackbar" role="status" data-testid="review-snackbar" onMouseEnter={(e) => { if (cameByMove(e)) store.pauseSnackbar(); }} onMouseMove={() => { if (isMove()) store.pauseSnackbar(); }} onMouseLeave={() => store.resumeSnackbar()} onFocus={() => store.pauseSnackbar()} onBlur={() => store.resumeSnackbar()}>
      <span>{snackWords(t, s.kind)}</span>
      {s.undo ? <button type="button" className="btn btn-text snackbar-undo" data-testid="review-undo" onPointerDown={(e) => pressedWhereItStood(e, () => store.undo())} onClick={() => store.undo()}>{t('common.undo')}</button> : null}
    </div>
  );
  return reserve ? <div className="review-snack-slot">{bar}</div> : bar;
}

/** One lasting status region whose text changes (a region inserted together with its text is not spoken): "Marked as matching. Undo". Lives above the screens, so a new value does not replace it. */
export function LiveStatus({ state }: { state: ReviewState }) {
  const { t } = useTranslation();
  const s = state.snackbar;
  return <p className="review-sr" role="status" aria-live="polite" aria-atomic="true" data-testid="review-live">{s ? [snackWords(t, s.kind), s.undo ? t('common.undo') : ''].filter(Boolean).join(' ') : ''}</p>;
}
