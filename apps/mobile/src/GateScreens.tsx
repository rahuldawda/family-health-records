import { useTranslation } from 'react-i18next';
import { Body, Button, Screen } from './kit.tsx';

/** Waiting for the age-gate check, or its failure with a retry. Nothing about the family is drawn until FS-1 is done. */
export function GateWaiting({ failed, onRetry }: { failed: boolean; onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <Screen footer={failed ? <Button kind="primary" testID="gate-retry" label={t('common.tryAgain')} onPress={onRetry} /> : undefined}>
      {failed ? <Body testID="gate-failed">{t('family.loadFailed')}</Body> : <Body muted live>{t('common.loading')}</Body>}
    </Screen>
  );
}
