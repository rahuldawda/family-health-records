import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { WithdrawalDates } from '@fhr/core';
import { indiaDate, indiaDateTime } from './indiaDate.ts';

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
  /** After success (OK) and from the not-allowed notice (Back): back to Family. */
  onDone: () => void;
}

/** FS-11 Withdraw consent, a modal dialog (STORY-101 AC9). The dates are the server's. "Cancel" comes first in focus order; the destructive button is last. */
export function WithdrawConsentDialog(p: WithdrawConsentDialogProps) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  // A real modal: the page behind is inert, Tab stays inside, Escape closes it like "Cancel".
  useEffect(() => { const d = ref.current; if (d && !d.open && typeof d.showModal === 'function') d.showModal(); }, []);
  const online = p.online ?? true;
  const saving = p.state === 'saving';
  const d = p.dates;
  const disabled = !d || saving || !online;
  const reasonId = 'withdraw-offline-reason-text';
  const shell = (children: React.ReactNode) => (
    <dialog ref={ref} className="dialog-card dialog-native" aria-modal="true" aria-labelledby="withdraw-title" onCancel={(e) => { e.preventDefault(); if (!saving) (p.state === 'done' || p.state === 'not_allowed' ? p.onDone : p.onCancel)(); }}>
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
      <p role="status" data-testid="withdraw-done">{t('family.withdraw.done', { name: p.name, date: d ? indiaDateTime(d.undoUntil) : '' })}</p>
      <button type="button" className="btn btn-primary" data-testid="withdraw-ok" autoFocus onClick={p.onDone}>{t('common.ok')}</button>
    </>);
  }
  return shell(<>
    <h2 id="withdraw-title" data-testid="withdraw-title">{t('family.withdraw.title', { name: p.name })}</h2>
    <div data-testid="withdraw-body">
      <p>{p.kind === 'child' ? t('family.withdraw.askedChild', { name: p.name }) : t('family.withdraw.askedAdult', { name: p.name })}</p>
      <p>{t('family.withdraw.hidden', { name: p.name })}</p>
      {d ? (
        <>
          <p>{t('family.withdraw.undoUntil', { date: indiaDateTime(d.undoUntil) })}</p>
          <p>{t('family.withdraw.deleteBy', { name: p.name, date: indiaDate(d.deleteBy), backup: indiaDate(d.backupsGoneBy) })}</p>
        </>
      ) : <p role="status">{t('common.loading')}</p>}
      {p.hasOpenInvite ? <p>{t('family.withdraw.invite', { name: p.name })}</p> : null}
    </div>
    {p.state === 'error' ? <p className="banner banner-error" role="alert" data-testid="withdraw-banner">{t('family.nothingChanged')}</p> : null}
    {!online ? <p id={reasonId} className="note" data-testid="withdraw-offline-reason">{t('family.needsConnection')}</p> : null}
    <button type="button" className="btn btn-outlined" data-testid="withdraw-cancel" autoFocus onClick={p.onCancel}>{t('common.cancel')}</button>
    <button type="button" className="btn btn-primary btn-danger" data-testid="withdraw-confirm" aria-disabled={disabled} aria-describedby={!online ? reasonId : undefined} onClick={() => { if (!disabled) p.onConfirm(); }}>
      {saving ? t('family.withdraw.working') : t('family.withdraw.cta')}
    </button>
  </>);
}
