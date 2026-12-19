import { useTranslation } from 'react-i18next';
import { Body, Button, Screen, Title } from './kit.tsx';

/** SI-4. No request-an-invite and no sign-up path. */
export function InviteOnlyScreen({ onBack, onUseInvite }: { onBack: () => void; onUseInvite: () => void }) {
  const { t } = useTranslation();
  return (
    <Screen footer={<>
      <Button kind="outlined" testID="invite-only-use-invite" onPress={onUseInvite} label={t('signin.welcome.useInvite')} />
      <Button kind="primary" testID="invite-only-back" onPress={onBack} label={t('common.back')} />
    </>}>
      <Title testID="invite-only-title">{t('signin.inviteOnly.title')}</Title>
      <Body>{t('signin.inviteOnly.body')}</Body>
      <Body>{t('signin.inviteOnly.saved')}</Body>
      <Body muted>{t('signin.inviteOnly.haveLink')}</Body>
    </Screen>
  );
}
