import { Pressable, Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { UiMode } from '@fhr/core';
import { space, type } from '@fhr/ui';
import { BackButton, Button, STANDARD_SCALE, Title, useColors } from './kit.tsx';
import { LockSettings, type LockSettingsProps } from './LockSettings.tsx';

/** Settings (SC-5): a title, Back at the top like every other screen, How the app looks, Lock the app and Your privacy. */
export function SettingsScreen(p: Omit<LockSettingsProps, 'top' | 'children'> & { onBack: () => void; onOpenPrivacy: () => void; uiMode?: UiMode; onOpenLook?: () => void; onSignOut?: () => void }) {
  const { t } = useTranslation();
  const c = useColors();
  const { onBack, onOpenPrivacy, uiMode = 'standard', onOpenLook, onSignOut, ...lock } = p;
  return (
    <LockSettings {...lock} header={<BackButton testID="settings-back" onPress={onBack} />} top={<Title>{t('settings.title')}</Title>}>
      {onOpenLook ? (
        <Pressable accessibilityRole="button" testID="settings-look" onPress={onOpenLook} style={{ minHeight: STANDARD_SCALE.mainButtonMinHeight, justifyContent: 'center', marginTop: space[3] }}>
          <Text style={{ color: c.onSurface, fontSize: STANDARD_SCALE.bodySize, lineHeight: type.body.lineHeight }}>{t('calm.look.row')}</Text>
          <Text testID="settings-look-current" style={{ color: c.onSurfaceVariant, fontSize: type.bodySmall.size }}>{uiMode === 'calm' ? t('calm.look.current.calm') : t('calm.look.current.standard')}</Text>
        </Pressable>
      ) : null}
      <Button kind="outlined" testID="settings-privacy" onPress={onOpenPrivacy} icon={t('common.iconInfo')} label={t('settings.yourPrivacy')} />
      {onSignOut ? <Button kind="text" testID="signout-button" onPress={onSignOut} label={t('home.signOut')} /> : null}
    </LockSettings>
  );
}
