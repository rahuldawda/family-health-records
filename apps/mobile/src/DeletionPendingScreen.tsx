import { useTranslation } from 'react-i18next';
import { formatDate } from '@fhr/i18n';
import { Body, Button, Screen, Title } from './kit.tsx';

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
    <Screen
      footer={(
        <>
          {p.canKeep ? <Button kind="primary" testID="pending-keep" onPress={p.onKeep} label={t('del.pendingKeep')} /> : null}
          <Button kind={p.canKeep ? 'outlined' : 'primary'} testID="pending-signout" onPress={p.onSignOut} label={t('del.pendingSignOut')} />
        </>
      )}
    >
      <Title>{t('del.pendingTitle')}</Title>
      <Body testID="pending-by">{t('del.pendingBy', { date: formatDate(p.deleteBy) })}</Body>
      {p.canKeep ? <Body testID="pending-until">{t('del.pendingKeepUntil', { date: formatDate(p.cancelUntil) })}</Body> : <Body>{t('del.pendingFully', { date: formatDate(p.backupsGoneBy) })}</Body>}
    </Screen>
  );
}
