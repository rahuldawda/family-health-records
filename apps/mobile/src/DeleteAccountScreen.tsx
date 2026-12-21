import { useTranslation } from 'react-i18next';
import { formatDate } from '@fhr/i18n';
import { Banner, Body, Button, Screen, Title } from './kit.tsx';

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
  /** Step "managed": the way forward, the People page. */
  onOpenPeople?: () => void;
}

/** CN-7 Delete my account (Android). The safe choice ("Keep my account") is the main action and comes before the destructive one; the destructive one is lower, outlined. */
export function DeleteAccountScreen(p: DeleteAccountScreenProps) {
  const { t } = useTranslation();
  const { step } = p;
  if (step === 'working') return <Screen><Title>{t('del.title')}</Title><Body testID="delete-working" live>{t('del.working')}</Body></Screen>;
  if (step === 'done' && p.result) {
    return (
      <Screen footer={<Button kind="primary" testID="delete-done-ok" onPress={p.onDone} label={t('del.ok')} />}>
        <Title>{t('del.received')}</Title>
        <Body testID="delete-done-dates">{t('del.untilDate', { date: formatDate(p.result.cancelUntil) })}</Body>
        <Body>{t('del.fullyBy', { date: formatDate(p.result.backupsGoneBy) })}</Body>
      </Screen>
    );
  }
  if (step === 'owner') {
    return <Screen footer={<Button kind="primary" testID="delete-transfer" onPress={p.onTransfer} label={t('del.transfer')} />}><Title>{t('del.owner')}</Title></Screen>;
  }
  if (step === 'managed') {
    return (
      <Screen footer={<Button kind="primary" testID="delete-managed-open" onPress={p.onOpenPeople ?? p.onTransfer} label={t('del.managedOpen')} />}>
        <Title>{t('del.title')}</Title>
        <Body testID="delete-managed">{t('del.managed', { count: p.count ?? 0 })}</Body>
      </Screen>
    );
  }
  if (step === 'offline' || step === 'error') {
    return (
      <Screen footer={<Button kind="primary" testID="delete-retry" onPress={p.onRetry} label={t('del.retry')} />}>
        <Title>{t('del.title')}</Title>
        {step === 'offline' ? <Body testID="delete-offline" live>{t('family.needsConnection')}</Body> : <Banner error testID="delete-error">{t('del.error')}</Banner>}
      </Screen>
    );
  }
  if (step === 'confirm' || step === 'confirm_last') {
    const last = step === 'confirm_last';
    return (
      <Screen>
        <Title>{last ? t('del.lastCheck') : t('del.confirmTitle')}</Title>
        <Button kind="primary" testID="delete-cancel" onPress={p.onKeep} label={t('del.keep')} />
        {last
          ? <Button kind="outlined" testID="delete-confirm-last" onPress={p.onConfirmLast} label={t('del.confirmLast')} />
          : <Button kind="outlined" testID="delete-confirm" onPress={p.onConfirm} label={t('del.confirm')} />}
      </Screen>
    );
  }
  return (
    <Screen>
      <Title>{t('del.title')}</Title>
      <Body>{t('del.body')}</Body>
      <Body>{t('del.b1')}</Body>
      <Body>{t('del.b2')}</Body>
      <Body>{t('del.b3')}</Body>
      <Body>{t('del.b4')}</Body>
      <Body>{t('del.b5')}</Body>
      <Body>{t('del.b6')}</Body>
      <Button kind="outlined" testID="delete-download-first" onPress={p.onDownloadFirst} label={t('del.downloadFirst')} />
      <Button kind="primary" testID="delete-keep" onPress={p.onKeep} label={t('del.keep')} />
      <Button kind="outlined" testID="delete-start" onPress={p.onStart} label={t('del.start')} />
    </Screen>
  );
}
