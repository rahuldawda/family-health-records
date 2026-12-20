import { useTranslation } from 'react-i18next';
import { todayInIndia } from '@fhr/core';
import { formatDate } from '@fhr/i18n';
import { PageTitle } from './Heading.tsx';
import { ModalDialog } from './ModalDialog.tsx';

export interface LeaveRequestItem { id: string; name: string; requestedAt: string; goes: number; stays: number }
export interface LeaveRequestsScreenProps {
  requests: LeaveRequestItem[];
  /** The request the owner is being asked to confirm. Approving moves a person's page out of the family for good, so it asks once. */
  confirmId?: string | null;
  busy?: 'idle' | 'working' | 'failed';
  /** While busy: which request and which answer, so only that button changes its words. */
  workingId?: string;
  action?: 'approve' | 'decline';
  online?: boolean;
  /** The owner has just declined a request. */
  declined?: boolean;
  onBack?: () => void;
  onApprove: (id: string) => void;
  onConfirmApprove: () => void;
  onCancelApprove: () => void;
  onDecline: (id: string) => void;
}

/** FS-8 Leave requests (owner, STORY-068 AC2, AC3, AC7, AC10): each request says what goes with the person and what stays. */
export function LeaveRequestsScreen(p: LeaveRequestsScreenProps) {
  const { t } = useTranslation();
  const online = p.online ?? true;
  const busy = p.busy ?? 'idle';
  const working = busy === 'working';
  const off = !online || working;
  // Each button is named by who asks ('<Name> asks to leave'), and by the offline reason when there is one.
  const describedBy = (id: string) => [`leave-asks-${id}`, !online ? 'requests-reason-text' : null].filter(Boolean).join(' ');
  const confirming = p.requests.find((r) => r.id === p.confirmId) ?? null;
  return (
    <main className="page">
      {p.onBack ? <button type="button" className="btn btn-text btn-back" onClick={p.onBack}>{t('common.back')}</button> : null}
      <PageTitle testId="requests-title">{t('family.requests.title')}</PageTitle>
      {busy === 'failed' ? <p className="banner banner-error" role="alert" data-testid="requests-banner">{t('family.nothingChanged')}</p> : null}
      <p className="note family-notice" role="status" data-testid="requests-notice">{p.declined ? t('family.requests.declined') : ''}</p>
      {p.requests.length === 0 ? <p className="note" data-testid="requests-empty">{t('family.requests.empty')}</p> : null}
      <ul className="rows">
        {p.requests.map((r) => (
          <li key={r.id} className="leave-request" data-testid={`leave-request-${r.id}`}>
            <strong id={`leave-asks-${r.id}`}>{t('family.requests.asks', { name: r.name })}</strong> <span className="note">{t('family.requests.on', { date: formatDate(todayInIndia(new Date(r.requestedAt))) })}</span>
            <p>{r.goes === 0 ? t('family.requests.goesNone', { name: r.name }) : t('family.requests.goes', { name: r.name, count: r.goes })}</p>
            <p>{r.stays === 0 ? t('family.requests.staysNone', { name: r.name }) : t('family.requests.stays', { name: r.name, count: r.stays })}</p>
            <button type="button" className="btn btn-primary" data-testid={`leave-approve-${r.id}`} aria-disabled={off} aria-describedby={describedBy(r.id)} onClick={() => { if (!off) p.onApprove(r.id); }}>{t('family.requests.approve')}</button>
            <button type="button" className="btn btn-outlined" data-testid={`leave-decline-${r.id}`} aria-disabled={off} aria-describedby={describedBy(r.id)} onClick={() => { if (!off) p.onDecline(r.id); }}>{working && p.workingId === r.id && p.action === 'decline' ? t('family.requests.declining') : t('family.requests.decline')}</button>
          </li>
        ))}
      </ul>
      {!online && p.requests.length > 0 ? <p id="requests-reason-text" className="note" data-testid="requests-reason">{t('family.needsConnection')}</p> : null}
      {confirming ? (
        <ModalDialog labelledBy="leave-approve-text" onCancel={p.onCancelApprove} returnFocusTo={`leave-approve-${confirming.id}`}>
          <>
            <h2>{t('family.requests.asks', { name: confirming.name })}</h2>
            <p id="leave-approve-text" data-testid="leave-approve-text">{t('family.requests.approveConfirm')}</p>
            <button type="button" className="btn btn-outlined" data-testid="leave-approve-cancel" autoFocus onClick={p.onCancelApprove}>{t('common.cancel')}</button>
            <button type="button" className="btn btn-primary" data-testid="leave-approve-yes" aria-disabled={off} onClick={() => { if (!off) p.onConfirmApprove(); }}>{working && p.action === 'approve' ? t('family.requests.approving') : t('family.requests.approveYes')}</button>
          </>
        </ModalDialog>
      ) : null}
    </main>
  );
}
