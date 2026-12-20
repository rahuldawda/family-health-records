import { useTranslation } from 'react-i18next';
import { PageTitle } from './Heading.tsx';

export interface LeaveScreenProps {
  /** The owner cannot leave until ownership moves (STORY-068 AC8). */
  isOwner: boolean;
  /** What goes with the person and what stays, from the server's rows. */
  counts: { goes: number; stays: number };
  /** `pending`: the owner has been asked and has not answered. */
  status: 'form' | 'pending';
  /** The owner's last answer was "decline": said once, and the person may ask again. */
  declined?: boolean;
  busy?: 'idle' | 'working' | 'failed';
  online?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  onTransfer: () => void;
  /** Withdraws the pending request (FS-9 "Cancel request"). */
  onCancelRequest: () => void;
}

/** FS-9 Leave the family (STORY-068 AC1, AC7, AC8, AC10): the person reads what goes and what stays before asking. Asking sends a request; nothing moves until the owner approves. */
export function LeaveScreen(p: LeaveScreenProps) {
  const { t } = useTranslation();
  const online = p.online ?? true;
  const busy = p.busy ?? 'idle';
  const reason = online ? null : t('family.needsConnection');
  const disabled = reason !== null || busy === 'working';
  const { goes, stays } = p.counts;
  const back = <button type="button" className="btn btn-text btn-back" data-testid="leave-back" onClick={p.onCancel}>{t('common.back')}</button>;

  if (p.isOwner) {
    return (
      <main className="page">
        {back}
        <PageTitle key="owner" testId="leave-title">{t('family.leave.title')}</PageTitle>
        <p>{t('family.leave.ownerLead')}</p>
        <p data-testid="leave-owner-note">{t('family.leave.ownerNote')}</p>
        <button type="button" className="btn btn-primary" data-testid="leave-transfer" onClick={p.onTransfer}>{t('family.roles.transfer')}</button>
      </main>
    );
  }
  if (p.status === 'pending') {
    return (
      <main className="page">
        {back}
        <PageTitle key="pending" testId="leave-title">{t('family.leave.title')}</PageTitle>
        <p className="banner" role="status" data-testid="leave-pending">{t('family.leave.pending')}</p>
        <p className="note">{t('family.leave.pendingNote')}</p>
        {busy === 'failed' ? <p className="banner banner-error" role="alert" data-testid="leave-banner">{t('family.nothingChanged')}</p> : null}
        {reason ? <p id="leave-reason-text" className="note" data-testid="leave-reason">{reason}</p> : null}
        <button type="button" className="btn btn-outlined" data-testid="leave-cancel-request" aria-disabled={disabled} aria-describedby={reason ? 'leave-reason-text' : undefined} onClick={() => { if (!disabled) p.onCancelRequest(); }}>
          {busy === 'working' ? t('family.leave.cancelling') : t('family.leave.cancelRequest')}
        </button>
      </main>
    );
  }
  return (
    <main className="page">
      {back}
      <PageTitle key="form" testId="leave-title">{t('family.leave.title')}</PageTitle>
      {p.declined ? <p className="banner" role="status" data-testid="leave-declined">{t('family.leave.declined')}</p> : null}
      <div className="leave-columns">
        <section className="leave-card" aria-labelledby="leave-goes-h">
          <h2 id="leave-goes-h">{t('family.leave.goesHeading')}</h2>
          <p data-testid="leave-goes">{goes === 0 ? t('family.leave.goesNone') : t('family.leave.goes', { count: goes })}</p>
        </section>
        <section className="leave-card" aria-labelledby="leave-stays-h">
          <h2 id="leave-stays-h">{t('family.leave.staysHeading')}</h2>
          <p data-testid="leave-stays">{stays === 0 ? t('family.leave.staysNone') : t('family.leave.stays', { count: stays })}</p>
        </section>
      </div>
      <p>{t('family.leave.newFamily')}</p>
      {busy === 'failed' ? <p className="banner banner-error" role="alert" data-testid="leave-banner">{t('family.nothingChanged')}</p> : null}
      {reason ? <p id="leave-reason-text" className="note" data-testid="leave-reason">{reason}</p> : null}
      <button type="button" className="btn btn-primary" data-testid="leave-confirm" aria-disabled={disabled} aria-describedby={reason ? 'leave-reason-text' : undefined} onClick={() => { if (!disabled) p.onConfirm(); }}>
        {busy === 'working' ? t('family.leave.working') : t('family.leave.confirm')}
      </button>
      <button type="button" className="btn btn-outlined" data-testid="leave-cancel" onClick={p.onCancel}>{t('common.cancel')}</button>
    </main>
  );
}
