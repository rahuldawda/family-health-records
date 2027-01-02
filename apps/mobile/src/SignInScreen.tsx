import { useTranslation } from 'react-i18next';
import { Banner, Body, Button, Screen, Title, useScale } from './kit.tsx';
import { GoogleMark } from './outside/GoogleMark.tsx';
import { Line, Outside } from './outside/Outside.tsx';

export type SignInStatus = 'idle' | 'busy' | 'offline' | 'cancelled' | 'failed' | 'signed_out';
export interface SignInScreenProps {
  onContinueWithGoogle: () => void;
  onUseInvite: () => void;
  onOpenPrivacy: () => void;
  status?: SignInStatus;
  /** The app lock was turned off by "Sign in again": say so plainly and how to turn it on. */
  notice?: boolean;
}

/** SI-1. One filled button; no other sign-in method. A cancelled prompt looks exactly like idle (STORY-085 AC3). */
export function SignInScreen({ onContinueWithGoogle, onUseInvite, onOpenPrivacy, status = 'idle', notice = false }: SignInScreenProps) {
  const { t } = useTranslation();
  const { look } = useScale();
  const busy = status === 'busy';
  if (look) return (
    <Outside title={t('look.outside.line')} onPrivacy={onOpenPrivacy} footer={<>
      <Line small quiet>{t('look.outside.ask')}</Line>
      <Button kind="primary" google mark={<GoogleMark />} testID="signin-google" disabled={busy} onPress={onContinueWithGoogle} label={busy ? t('signin.status.loading') : t('signin.welcome.cta')} />
      <Button kind="text" testID="signin-use-invite" onPress={onUseInvite} label={t('signin.welcome.useInvite')} />
    </>}>
      {status === 'signed_out' ? <Banner testID="signin-signed-out">{t('signin.status.signedOut')}</Banner> : null}
      {notice ? <Banner>{t('lock.turnedOff')}</Banner> : null}
      {status === 'offline' ? <Banner error>{t('signin.status.offline')}</Banner> : null}
      {status === 'failed' ? <Banner error>{t('signin.status.failed')}</Banner> : null}
      <Line quiet>{t('signin.welcome.body2')}</Line>
    </Outside>
  );
  return (
    <Screen footer={<>
      <Button kind="primary" testID="signin-google" disabled={busy} onPress={onContinueWithGoogle} label={busy ? t('signin.status.loading') : t('signin.welcome.cta')} />
      <Button kind="outlined" testID="signin-use-invite" onPress={onUseInvite} label={t('signin.welcome.useInvite')} />
      <Button kind="text" testID="signin-privacy-link" onPress={onOpenPrivacy} label={t('signin.welcome.privacy')} />
    </>}>
      <Title>{t('signin.welcome.title')}</Title>
      {/* directly under the title: below three paragraphs it is off the screen at large text */}
      {status === 'signed_out' ? <Banner testID="signin-signed-out">{t('signin.status.signedOut')}</Banner> : null}
      <Body>{t('signin.welcome.body1')}</Body>
      <Body>{t('signin.welcome.body2')}</Body>
      <Body>{t('signin.welcome.body3')}</Body>
      {notice ? <Banner>{t('lock.turnedOff')}</Banner> : null}
      {status === 'offline' ? <Banner error>{t('signin.status.offline')}</Banner> : null}
      {status === 'failed' ? <Banner error>{t('signin.status.failed')}</Banner> : null}
    </Screen>
  );
}
