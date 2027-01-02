import { useTranslation } from 'react-i18next';
import { formatDate, formatDateTime } from '@fhr/i18n';
import { Banner, Body, Button, Screen, Title, useScale } from './kit.tsx';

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
  const { look } = useScale();
  return (
    <Screen
      center={look}
      footer={(
        <>
          {p.canKeep && p.keepState === 'offline' ? <Body testID="pending-keep-offline" muted live>{t('family.needsConnection')}</Body> : null}
          {p.canKeep ? <Button kind="primary" testID="pending-keep" disabled={p.keepState === 'busy'} onPress={p.onKeep} label={p.keepState === 'busy' ? t('del.keeping') : t('del.pendingKeep')} /> : null}
          <Button kind={!p.canKeep ? 'primary' : look ? 'text' : 'outlined'} testID="pending-signout" onPress={p.onSignOut} label={t('del.pendingSignOut')} />
        </>
      )}
    >
      <Title>{t('del.pendingTitle')}</Title>
      <Body testID="pending-by">{t('del.pendingBy', { date: formatDate(p.deleteBy) })}</Body>
      {p.canKeep && p.keepState === 'failed' ? <Banner error testID="pending-keep-error">{t('del.keepError')}</Banner> : null}
      {p.canKeep ? <Body testID="pending-until">{t('del.pendingKeepUntil', { date: formatDateTime(p.cancelUntil) })}</Body> : <Body>{t('del.pendingFully', { date: formatDate(p.backupsGoneBy) })}</Body>}
    </Screen>
  );
}
