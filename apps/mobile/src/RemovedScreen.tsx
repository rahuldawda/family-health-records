import { useTranslation } from 'react-i18next';
import { Body, Button, Screen, Title } from './kit.tsx';

/** SI-6 You are no longer in this family (STORY-069 AC2). Drawn after the phone has wiped what it stored and signed out; OK goes to sign-in. */
export function RemovedScreen({ onOk }: { onOk: () => void }) {
  const { t } = useTranslation();
  return (
    <Screen footer={<Button kind="primary" testID="removed-ok" label={t('common.ok')} onPress={onOk} />}>
      <Title testID="removed-title">{t('signin.removed.title')}</Title>
      <Body testID="removed-body">{t('signin.removed.body')}</Body>
    </Screen>
  );
}
