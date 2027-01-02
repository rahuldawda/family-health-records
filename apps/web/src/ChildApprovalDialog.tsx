import { useTranslation } from 'react-i18next';
import { Notice } from './look/Notice.tsx';

export interface ChildApprovalProps {
  name: string;
  age: number;
  /** Full name of the person who added the child; empty once that person has left the family. */
  addedBy: string;
  confirming?: boolean;
  /** Only the confirm step of "Decline" (STORY-110 AC16): nothing can be approved there. */
  confirmOnly?: boolean;
  status?: 'idle' | 'approving' | 'declining' | 'failed';
  result?: 'declined' | null;
  online?: boolean;
  onApprove: () => void;
  onDecline: () => void;
  onConfirmDecline: () => void;
  onCancel: () => void;
}

/** The owner's approval of a waiting child (STORY-092 AC7). Decline deletes the profile and the parent's agreement, after one confirm; the creator is told nothing (B2). */
export function ChildApprovalDialog(p: ChildApprovalProps) {
  const { t } = useTranslation();
  const online = p.online ?? true;
  const working = p.status === 'approving' || p.status === 'declining';
  if (p.result === 'declined') return <Notice live="status" testId="approval-snackbar">{t('family.child.declined')}</Notice>;
  const off = !online || working;
  const first = p.addedBy.split(' ')[0] ?? p.addedBy;
  return (
    <div className="dialog">
      {p.confirmOnly ? null : <div className="dialog-card" role="dialog" aria-modal="true" aria-labelledby="approval-name">
        <h2 id="approval-name" data-testid="approval-name">{p.name}</h2>
        <p data-testid="approval-age">{t('family.list.age', { age: p.age })}</p>
        {p.addedBy ? <p data-testid="approval-by">{t('family.child.addedBy', { name: p.addedBy })}</p> : null}
        {p.status === 'failed' ? <Notice kind="failed" live="alert" testId="approval-banner">{t('family.nothingChanged')}</Notice> : null}
        {!online ? <p className="note" data-testid="approval-reason">{t('family.needsConnection')}</p> : null}
        <button type="button" className="btn btn-primary" data-testid="approval-approve" aria-disabled={off} onClick={() => { if (!off) p.onApprove(); }}>
          {p.status === 'approving' ? t('family.child.approving') : t('family.child.approve')}
        </button>
        <button type="button" className="btn btn-outlined" data-testid="approval-decline" aria-disabled={off} onClick={() => { if (!off) p.onDecline(); }}>{t('family.child.decline')}</button>
      </div>}
      {p.confirming ? (
        <div className="dialog-card" role="alertdialog" aria-modal="true" aria-labelledby="approval-confirm-text">
          <p id="approval-confirm-text" data-testid="approval-confirm-text">{[t('family.child.declineConfirm', { name: p.name }), first ? t('family.child.notTold', { name: first }) : ''].filter(Boolean).join(' ')}</p>
          <button type="button" className="btn btn-outlined" data-testid="approval-confirm-cancel" autoFocus onClick={p.onCancel}>{t('common.cancel')}</button>
          <button type="button" className="btn btn-primary" data-testid="approval-confirm-yes" aria-disabled={working || !online} onClick={() => { if (!working && online) p.onConfirmDecline(); }}>
            {p.status === 'declining' ? t('family.child.declining') : t('family.child.declineYes')}
          </button>
        </div>
      ) : null}
    </div>
  );
}
