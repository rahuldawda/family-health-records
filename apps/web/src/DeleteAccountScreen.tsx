import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Notice } from './look/Notice.tsx';
import { LAST_CHECK_HOLD_MS, pressAllowed } from '@fhr/core';
import { formatDate, formatDateTime } from '@fhr/i18n';
import { PageTitle } from './Heading.tsx';
import { PageHead } from './look/PageTop.tsx';

export type DeleteStep = 'explain' | 'confirm' | 'confirm_last' | 'working' | 'done' | 'owner' | 'managed' | 'offline' | 'error';
export interface DeleteResult { requestedAt: string; cancelUntil: string; deleteBy: string; backupsGoneBy: string }
export interface DeleteAccountScreenProps {
  step: DeleteStep;
  result?: DeleteResult;
  /** How many people the sole owner still looks after (step "managed"). */
  count?: number;
  onDownloadFirst: () => void;
  onStart: () => void;
  onKeep: () => void;
  onConfirm: () => void;
  onConfirmLast: () => void;
  onTransfer: () => void;
  onDone: () => void;
  onRetry: () => void;
  /** Step "managed": the way forward, the Family page. */
  onOpenPeople?: () => void;
  /** Steps "owner" and "managed": the way back to Your privacy ("Keep my account"). */
  onLeave?: () => void;
}

/** "Yes, delete" of Calm Mode's last check sits where "Delete my account" was, so it ignores presses for its first second: a shaky double tap cannot skip the check. Fresh state on every mount. */
function LastCheckButton({ label, onPress }: { label: string; onPress: () => void }) {
  const shownAt = useRef(0);
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    shownAt.current = Date.now();
    const id = setTimeout(() => setArmed(true), LAST_CHECK_HOLD_MS);
    return () => clearTimeout(id);
  }, []);
  return <button type="button" className="btn btn-outlined btn-danger" data-testid="delete-confirm-last" aria-disabled={!armed} onClick={() => { if (armed && pressAllowed(shownAt.current, Date.now())) onPress(); }}>{label}</button>;
}

/** CN-7 Delete my account (web). The safe choice ("Keep my account") comes before the destructive one in the page, and has the first focus. Dates are the server's, written as the app writes dates. */
export function DeleteAccountScreen(p: DeleteAccountScreenProps) {
  const { t } = useTranslation();
  const { step } = p;
  const confirming = step === 'confirm' || step === 'confirm_last';
  // Escape on the confirm steps is "Keep my account" (W-3).
  const keep = p.onKeep;
  useEffect(() => {
    if (!confirming) return;
    const on = (e: KeyboardEvent) => { if (e.key === 'Escape') keep(); };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [confirming, keep]);
  if (step === 'working') return <main className="page"><PageHead><PageTitle>{t('del.title')}</PageTitle></PageHead><p role="status" data-testid="delete-working">{t('del.working')}</p></main>;
  if (step === 'done' && p.result) {
    return (
      <main className="page">
        <PageHead><PageTitle>{t('del.received')}</PageTitle></PageHead>
        <p data-testid="delete-done-dates">{t('del.untilDate', { date: formatDateTime(p.result.cancelUntil) })} {t('del.howToKeep')}</p>
        <p>{t('del.fullyBy', { date: formatDate(p.result.backupsGoneBy) })}</p>
        <button type="button" className="btn btn-primary" data-testid="delete-done-ok" onClick={p.onDone}>{t('del.ok')}</button>
      </main>
    );
  }
  if (step === 'owner') {
    return (
      <main className="page">
        <PageHead><PageTitle>{t('del.owner')}</PageTitle></PageHead>
        <button type="button" className="btn btn-primary" data-testid="delete-transfer" onClick={p.onTransfer}>{t('del.transfer')}</button>
        {p.onLeave ? <button type="button" className="btn btn-outlined" data-testid="delete-leave" onClick={p.onLeave}>{t('del.leave')}</button> : null}
      </main>
    );
  }
  if (step === 'managed') {
    return (
      <main className="page">
        <PageHead><PageTitle>{t('del.title')}</PageTitle></PageHead>
        <p data-testid="delete-managed">{t('del.managed', { count: p.count ?? 0 })}</p>
        <button type="button" className="btn btn-primary" data-testid="delete-managed-open" onClick={p.onOpenPeople ?? p.onTransfer}>{t('del.managedOpen')}</button>
        {p.onLeave ? <button type="button" className="btn btn-outlined" data-testid="delete-leave" onClick={p.onLeave}>{t('del.leave')}</button> : null}
      </main>
    );
  }
  if (step === 'offline' || step === 'error') {
    return (
      <main className="page">
        <PageHead><PageTitle>{t('del.title')}</PageTitle></PageHead>
        {step === 'offline' ? <p role="status" data-testid="delete-offline">{t('family.needsConnection')}</p> : <Notice kind="failed" live="alert" testId="delete-error">{t('del.error')}</Notice>}
        <button type="button" className="btn btn-primary" data-testid="delete-retry" onClick={p.onRetry}>{t('del.retry')}</button>
      </main>
    );
  }
  if (step === 'confirm' || step === 'confirm_last') {
    const last = step === 'confirm_last';
    return (
      <main className="page" role="alertdialog" aria-labelledby="delete-confirm-title">
        <PageHead><h1 id="delete-confirm-title" className="page-title" tabIndex={-1}>{last ? t('del.lastCheck') : t('del.confirmTitle')}</h1></PageHead>
        <button type="button" className="btn btn-primary" data-testid="delete-cancel" autoFocus onClick={p.onKeep}>{t('del.keep')}</button>
        {last
          ? <LastCheckButton label={t('del.confirmLast')} onPress={p.onConfirmLast} />
          : <button type="button" className="btn btn-outlined btn-danger" data-testid="delete-confirm" onClick={p.onConfirm}>{t('del.confirm')}</button>}
      </main>
    );
  }
  return (
    <main className="page">
      <PageHead><PageTitle>{t('del.title')}</PageTitle></PageHead>
      <p>{t('del.body')}</p>
      <ul className="list">
        <li>{t('del.b4')}</li><li>{t('del.b3')}</li><li>{t('del.b1')}</li><li>{t('del.b8')}</li><li>{t('del.b5')}</li><li>{t('del.b6')}</li><li>{t('del.b7')}</li>
      </ul>
      <button type="button" className="btn btn-outlined" data-testid="delete-download-first" onClick={p.onDownloadFirst}>{t('del.downloadFirst')}</button>
      <button type="button" className="btn btn-primary" data-testid="delete-keep" onClick={p.onKeep}>{t('del.keep')}</button>
      <button type="button" className="btn btn-outlined btn-danger delete-gap" data-testid="delete-start" onClick={p.onStart}>{t('del.start')}</button>
    </main>
  );
}
