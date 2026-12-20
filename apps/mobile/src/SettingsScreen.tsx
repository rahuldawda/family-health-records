import { Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { UiMode } from '@fhr/core';
import { radius, space, type } from '@fhr/ui';
import { BackButton, Button, STANDARD_SCALE, Title, useColors } from './kit.tsx';
import { LockSettings, type LockSettingsProps } from './LockSettings.tsx';

/** Settings (SC-5): a title, Back at the top like every other screen, How the app looks, Lock the app and Your privacy. */
export function SettingsScreen(p: Omit<LockSettingsProps, 'top' | 'children'> & { onBack: () => void; onOpenPrivacy: () => void; uiMode?: UiMode; onOpenLook?: () => void; onSignOut?: () => void }) {
  const { t } = useTranslation();
  const c = useColors();
  const { onBack, onOpenPrivacy, uiMode = 'standard', onOpenLook, onSignOut, ...lock } = p;
  return (
    <LockSettings
      {...lock} header={<BackButton testID="settings-back" onPress={onBack} />} top={<Title>{t('settings.title')}</Title>}
      first={onOpenLook ? (
        <Pressable
          accessibilityRole="button" testID="settings-look" onPress={onOpenLook} accessibilityLabel={t('common.labelValue', { label: t('calm.look.row'), value: uiMode === 'calm' ? t('calm.look.current.calm') : t('calm.look.current.standard') })}
          style={{ flexDirection: 'row', alignItems: 'center', minHeight: 72, paddingHorizontal: space[5], marginBottom: space[4], borderRadius: radius.full, borderWidth: 2, borderColor: c.primary }}
        >
          <Text importantForAccessibility="no" accessibilityElementsHidden style={{ color: c.primary, fontSize: type.label.size, lineHeight: type.label.lineHeight, marginRight: space[2] }}>{t('common.iconLook')}</Text>
          <View style={{ flex: 1 }}>
            <Text style={{ color: c.primary, fontSize: type.label.size, lineHeight: type.label.lineHeight, fontWeight: '700' }}>{t('calm.look.row')}</Text>
            <Text testID="settings-look-current" style={{ color: c.onSurfaceVariant, fontSize: STANDARD_SCALE.bodySize, lineHeight: type.body.lineHeight }}>{uiMode === 'calm' ? t('calm.look.current.calm') : t('calm.look.current.standard')}</Text>
          </View>
        </Pressable>
      ) : null}
    >
      <Button kind="outlined" testID="settings-privacy" onPress={onOpenPrivacy} icon={t('common.iconInfo')} label={t('settings.yourPrivacy')} />
      {onSignOut ? <Button kind="text" testID="signout-button" onPress={onSignOut} label={t('home.signOut')} /> : null}
    </LockSettings>
  );
}
