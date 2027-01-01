import { useEffect, useLayoutEffect, useRef, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { WithdrawalDates } from '@fhr/core';
import { indiaDate, indiaDateTime } from './indiaDate.ts';
import { keepEscape, stayOpen } from './stay-open.ts';

export interface WithdrawConsentDialogProps {
  name: string;
  kind: 'adult' | 'child';
  /** The server's dates; null while they load (the button waits and no date is shown). */
  dates: WithdrawalDates | null;
  /** A handover invite is open for this person and will stop working. */
  hasOpenInvite: boolean;
  state: 'ready' | 'saving' | 'error' | 'done' | 'not_allowed';
  online?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  /** The caller may undo (the owner or the person who added the profile). False: the copy says who can undo instead of promising it. Default true. */
  mayUndo?: boolean;
  /** A line above "Withdraw consent" (STORY-110 3b: how to undo from "needs an update"). */
  note?: string;
  /** Load the dates again after they failed to load. */
  onRetry?: () => void;
  /** After success (OK) and from the not-allowed notice (Back): back to Family. */
  onDone: () => void;
}

/** FS-11 Withdraw consent, a modal dialog (STORY-101 AC9). The dates are the server's. "Cancel" comes first in focus order; the destructive button is last. */
export function WithdrawConsentDialog(p: WithdrawConsentDialogProps) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  // A real modal: the page behind is inert, Tab stays inside, Escape closes it like "Cancel".
  useEffect(() => { const d = ref.current; if (d && !d.open && typeof d.showModal === 'function') d.showModal(); }, []);
  // Closing hands focus back to what opened the dialog (the Withdraw row). The caller unmounts the dialog, so close it explicitly first.
  useLayoutEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const d = ref.current;
    return () => {
      if (d && d.open) d.close();
      if (opener && opener.isConnected) opener.focus();
    };
  }, []);
  // The buttons stay at the bottom edge while the text scrolls under them (.dialog-actions in styles.css). The stylesheet needs to know how high they are, so that a focused button in the text is not
  // behind them, and whether text is hidden below (`data-more`), so that it can draw the line. Both change with the text, the text size and the window.
  const follow = () => {
    const el = ref.current;
    const bar = el?.querySelector<HTMLElement>('.dialog-actions');
    const text = bar?.previousElementSibling;
    if (!el || !bar || !text) return;
    el.style.setProperty('--dialog-actions-h', `${bar.offsetHeight}px`);
    el.toggleAttribute('data-more', text.getBoundingClientRect().bottom > bar.getBoundingClientRect().top + 0.5);
  };
  useEffect(follow);
  useEffect(() => {
    if (!ref.current || typeof ResizeObserver === 'undefined') return;
    const sizes = new ResizeObserver(follow);
    for (const el of [ref.current, ...ref.current.querySelectorAll('#withdraw-body, .dialog-actions')]) sizes.observe(el);
    return () => sizes.disconnect();
  }, []);
  // Tab: the browsers scroll to the focused button at different times; this keeps to the same scroll margin once the key comes up (as in PersonSheet.tsx).
  const onKeyUp = (e: KeyboardEvent<HTMLDialogElement>) => { if (e.key === 'Tab' && (e.target as Element).closest('#withdraw-body')) (e.target as Element).scrollIntoView({ block: 'nearest' }); };
  const mayUndo = p.mayUndo ?? true;
  const online = p.online ?? true;
  const saving = p.state === 'saving';
  const d = p.dates;
  const disabled = !d || saving || !online;
  const reasonId = 'withdraw-offline-reason-text';
  const describedBy = p.state === 'ready' || p.state === 'saving' || p.state === 'error' ? 'withdraw-body' : p.state === 'done' ? 'withdraw-done' : undefined;
  const shell = (children: React.ReactNode) => (
    <dialog ref={ref} className="dialog-card dialog-native dialog-bottom" aria-modal="true" aria-labelledby="withdraw-title" aria-describedby={describedBy} onCancel={(e) => { e.preventDefault(); if (!saving) (p.state === 'done' || p.state === 'not_allowed' ? p.onDone : p.onCancel)(); }} onClose={stayOpen} onKeyDown={saving ? keepEscape : undefined} onKeyUp={onKeyUp} onScroll={follow}>
      {children}
    </dialog>
  );
  if (p.state === 'not_allowed') {
    return shell(<>
      <h2 id="withdraw-title" data-testid="withdraw-title">{t('family.withdraw.cannot', { name: p.name })}</h2>
      <button type="button" className="btn btn-primary" data-testid="withdraw-back" autoFocus onClick={p.onDone}>{t('common.back')}</button>
    </>);
  }
  if (p.state === 'done') {
    return shell(<>
      <h2 id="withdraw-title" data-testid="withdraw-title">{t('family.withdraw.title', { name: p.name })}</h2>
      <p role="status" data-testid="withdraw-done">{(mayUndo ? t('family.withdraw.done', { name: p.name, date: d ? indiaDateTime(d.undoUntil, t) : '' }) : t('family.withdraw.doneNoUndo', { name: p.name, date: d ? indiaDateTime(d.undoUntil, t) : '' }))}</p>
      <button type="button" className="btn btn-primary" data-testid="withdraw-ok" autoFocus onClick={p.onDone}>{t('common.ok')}</button>
    </>);
  }
  return shell(<>
    <h2 id="withdraw-title" data-testid="withdraw-title">{t('family.withdraw.title', { name: p.name })}</h2>
    <div id="withdraw-body" data-testid="withdraw-body">
      <p>{p.kind === 'child' ? t('family.withdraw.askedChild', { name: p.name }) : t('family.withdraw.askedAdult', { name: p.name })}</p>
      {mayUndo ? <p>{t('family.withdraw.hidden', { name: p.name })}</p> : null}
      {d ? (
        <>
          <p>{mayUndo ? t('family.withdraw.undoUntil', { date: indiaDateTime(d.undoUntil, t) }) : t('family.withdraw.confirmNoUndo', { name: p.name, date: indiaDateTime(d.undoUntil, t) })}</p>
          <p>{t('family.withdraw.deleteBy', { name: p.name, date: indiaDate(d.deleteBy), backup: indiaDate(d.backupsGoneBy) })}</p>
        </>
      ) : p.state === 'error' ? (
        <div role="alert" data-testid="withdraw-loadfailed">
          <p className="banner banner-error">{t('common.loadFailed')}</p>
          <button type="button" className="btn btn-outlined" data-testid="withdraw-retry" onClick={() => p.onRetry?.()}>{t('common.tryAgain')}</button>
        </div>
      ) : <p role="status">{t('common.loading')}</p>}
      {p.hasOpenInvite ? <p>{t('family.withdraw.invite', { name: p.name })}</p> : null}
    </div>
    {p.state === 'error' && d ? <p className="banner banner-error" role="alert" data-testid="withdraw-banner">{t('family.nothingChanged')}</p> : null}
    {p.note ? <p data-testid="held-undo-update">{p.note}</p> : null}
    {!online ? <p id={reasonId} className="note" data-testid="withdraw-offline-reason">{t('family.needsConnection')}</p> : null}
    <div className="dialog-actions">
      <button type="button" className="btn btn-outlined" data-testid="withdraw-cancel" autoFocus aria-disabled={saving} onClick={() => { if (!saving) p.onCancel(); }}>{t('common.cancel')}</button>
      <button type="button" className="btn btn-primary btn-danger" data-testid="withdraw-confirm" aria-disabled={disabled} aria-describedby={!online ? reasonId : undefined} onClick={() => { if (!disabled) p.onConfirm(); }}>
        {saving ? t('family.withdraw.working') : t('family.withdraw.cta')}
      </button>
    </div>
  </>);
}
