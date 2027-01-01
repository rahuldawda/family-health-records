import { useTranslation } from 'react-i18next';
import { Banner, Body, Button, Screen, Title, useColors, useScale } from './kit.tsx';
import { Icon } from './Icon.tsx';
import { Line, Outside } from './outside/Outside.tsx';

export interface LockScreenProps {
  onUnlock: () => void;
  /** no_screen_lock: the phone has none now (never unlock); failed: the check did not work. */
  problem?: 'no_screen_lock' | 'failed' | null;
  onOpenSystemSettings?: () => void;
  /** Ends the session, then runs the normal Google sign-in. TODO(ADR-006 item 6): also wipe the offline cache once it exists (slice 5+); today there is no offline copy. */
  onSignInAgain?: () => void;
}

/** CM-6 Locked: nothing from the app, no health text. Cancelling the system prompt returns here. */
export function LockScreen({ onUnlock, problem = null, onOpenSystemSettings, onSignInAgain }: LockScreenProps) {
  const { t } = useTranslation();
  const noLock = problem === 'no_screen_lock';
  const { look } = useScale();
  const c = useColors();
  if (look) return (
    <Outside bare title={t('lock.title')} titleId="lock-screen" footer={noLock ? (
      <>
        <Button kind="primary" testID="lock-open-system-settings" onPress={onOpenSystemSettings ?? (() => {})} label={t('lock.openSettings')} />
        <Button kind="outlined" testID="lock-unlock" onPress={onUnlock} label={t('common.tryAgain')} />
        <Button kind="text" testID="lock-sign-in-again" onPress={onSignInAgain ?? (() => {})} label={t('lock.signInAgain')} />
        <Line small quiet>{t('lock.signInAgainNote')}</Line>
      </>
    ) : (
      <Button kind="primary" mark={<Icon name="unlock" color={c.onAccent} />} testID="lock-unlock" onPress={onUnlock} label={t('lock.unlock')} />
    )}>
      {noLock ? <Banner error testID="lock-problem">{t('lock.noLockNow')}</Banner> : <Line quiet>{t('lock.hint')}</Line>}
      {problem === 'failed' ? <Banner error testID="lock-problem">{t('lock.failed')}</Banner> : null}
    </Outside>
  );
  return (
    <Screen
      footer={noLock ? (
        <>
          <Button kind="primary" testID="lock-open-system-settings" onPress={onOpenSystemSettings ?? (() => {})} label={t('lock.openSettings')} />
          <Button kind="outlined" testID="lock-unlock" onPress={onUnlock} label={t('common.tryAgain')} />
          <Button kind="outlined" testID="lock-sign-in-again" onPress={onSignInAgain ?? (() => {})} label={t('lock.signInAgain')} />
          <Body muted>{t('lock.signInAgainNote')}</Body>
        </>
      ) : (
        <Button kind="primary" testID="lock-unlock" onPress={onUnlock} label={t('lock.unlock')} />
      )}
    >
      <Title testID="lock-screen">{t('lock.title')}</Title>
      {noLock ? null : <Body>{t('lock.hint')}</Body>}
      {noLock ? <Banner error testID="lock-problem">{t('lock.noLockNow')}</Banner> : null}
      {problem === 'failed' ? <Banner error testID="lock-problem">{t('lock.failed')}</Banner> : null}
    </Screen>
  );
}
