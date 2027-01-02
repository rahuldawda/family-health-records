import { useTranslation } from 'react-i18next';
import { Notice } from './look/Notice.tsx';
import { formatDate, formatDateTime } from '@fhr/i18n';
import { PageTitle } from './Heading.tsx';
import { PageHead } from './look/PageTop.tsx';

export interface DeletionPendingProps {
  /** ISO times from the server. */
  deleteBy: string;
  cancelUntil: string;
  backupsGoneBy: string;
  /** Under 7 days: "Keep my account" is offered. From day 8 it is not. */
  canKeep: boolean;
  /** "Keep my account" in progress or failed: busy disables the button (one request only), the others say why nothing changed. */
  keepState?: 'idle' | 'busy' | 'failed' | 'offline';
  onKeep: () => void;
  onSignOut: () => void;
}

/** The one screen of an account with a deletion request under way (STORY-088 AC12): the day to change your mind first, then the way out. No tabs, no names, no reports. */
export function DeletionPendingScreen(p: DeletionPendingProps) {
  const { t } = useTranslation();
  return (
    <main className="page">
      <PageHead><PageTitle>{t('del.pendingTitle')}</PageTitle></PageHead>
      <p data-testid="pending-by">{t('del.pendingBy', { date: formatDate(p.deleteBy) })}</p>
      {p.canKeep ? <p data-testid="pending-until">{t('del.pendingKeepUntil', { date: formatDateTime(p.cancelUntil) })}</p> : <p>{t('del.pendingFully', { date: formatDate(p.backupsGoneBy) })}</p>}
      {p.canKeep && p.keepState === 'failed' ? <Notice kind="failed" live="alert" testId="pending-keep-error">{t('del.keepError')}</Notice> : null}
      {p.canKeep && p.keepState === 'offline' ? <p id="pending-keep-reason" role="status" data-testid="pending-keep-offline">{t('family.needsConnection')}</p> : null}
      {p.canKeep ? (
        <button type="button" className="btn btn-primary" data-testid="pending-keep" aria-disabled={p.keepState === 'busy'} aria-describedby={p.keepState === 'offline' ? 'pending-keep-reason' : undefined} onClick={() => { if (p.keepState !== 'busy') p.onKeep(); }}>
          {p.keepState === 'busy' ? t('del.keeping') : t('del.pendingKeep')}
        </button>
      ) : null}
      <button type="button" className={p.canKeep ? 'btn btn-outlined' : 'btn btn-primary'} data-testid="pending-signout" onClick={p.onSignOut}>{t('del.pendingSignOut')}</button>
    </main>
  );
}
