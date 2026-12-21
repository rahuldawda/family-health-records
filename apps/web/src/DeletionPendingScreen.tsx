import { useTranslation } from 'react-i18next';
import { formatDate } from '@fhr/i18n';
import { PageTitle } from './Heading.tsx';

export interface DeletionPendingProps {
  /** ISO times from the server. */
  deleteBy: string;
  cancelUntil: string;
  backupsGoneBy: string;
  /** Under 7 days: "Keep my account" is offered. From day 8 it is not. */
  canKeep: boolean;
  onKeep: () => void;
  onSignOut: () => void;
}

/** The one screen of an account with a deletion request under way (STORY-088 AC12): the day to change your mind first, then the way out. No tabs, no names, no reports. */
export function DeletionPendingScreen(p: DeletionPendingProps) {
  const { t } = useTranslation();
  return (
    <main className="page">
      <PageTitle>{t('del.pendingTitle')}</PageTitle>
      <p data-testid="pending-by">{t('del.pendingBy', { date: formatDate(p.deleteBy) })}</p>
      {p.canKeep ? <p data-testid="pending-until">{t('del.pendingKeepUntil', { date: formatDate(p.cancelUntil) })}</p> : <p>{t('del.pendingFully', { date: formatDate(p.backupsGoneBy) })}</p>}
      {p.canKeep ? <button type="button" className="btn btn-primary" data-testid="pending-keep" onClick={p.onKeep}>{t('del.pendingKeep')}</button> : null}
      <button type="button" className={p.canKeep ? 'btn btn-outlined' : 'btn btn-primary'} data-testid="pending-signout" onClick={p.onSignOut}>{t('del.pendingSignOut')}</button>
    </main>
  );
}
