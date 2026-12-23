import { Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { UiMode } from '@fhr/core';
import { radius, space } from '@fhr/ui';
import { useAppearanceLine } from './AppearanceChoice.tsx';
import { CalmIcon } from './CalmIcons.tsx';
import { BackButton, Body, Button, Title, useColors, useScale } from './kit.tsx';
import { LockSettings, type LockSettingsProps } from './LockSettings.tsx';

/** Settings (SC-5): a title, Back at the top like every other screen, How the app looks, Lock the app and Your privacy. */
export function SettingsScreen(p: Omit<LockSettingsProps, 'top' | 'children'> & { onBack: () => void; onOpenPrivacy: () => void; /** S5-B5: "About and disclaimer", shown to every role. */ onOpenAbout?: () => void; uiMode?: UiMode; onOpenLook?: () => void; onSignOut?: () => void; /** Calm only: "Leave the family" (CM-5, STORY-068), for a role that may leave. */ onLeave?: () => void; /** Calm only: the role is still being read. The rows from Leave the family down wait, so nothing moves under a finger once it is known. */ roleLoading?: boolean }) {
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const appearance = useAppearanceLine();
  const { onBack, onOpenPrivacy, onOpenAbout, uiMode = 'standard', onOpenLook, onSignOut, onLeave, roleLoading = false, ...lock } = p;
  return (
    <LockSettings
      {...lock} header={<BackButton testID="settings-back" onPress={onBack} />} top={<Title>{t('settings.title')}</Title>}
      first={onOpenLook ? (
        <Pressable
          accessibilityRole="button" testID="settings-look" onPress={onOpenLook} accessibilityLabel={t('common.labelValue', { label: t('calm.look.row'), value: t('common.labelValue', { label: uiMode === 'calm' ? t('calm.look.current.calm') : t('calm.look.current.standard'), value: appearance }) })}
          style={{ flexDirection: 'row', alignItems: 'center', minHeight: Math.max(72, sc.buttonMin), paddingHorizontal: space[5], marginBottom: space[4], borderRadius: radius.lg, borderWidth: 1.5, borderColor: c.outline }}
        >
          <View style={{ marginRight: space[2] }}><CalmIcon name="look" size={24} /></View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: c.primary, ...sc.body, fontWeight: '700' }}>{t('calm.look.row')}</Text>
            <Text testID="settings-look-current" style={{ color: c.onSurfaceVariant, ...sc.body }}>{uiMode === 'calm' ? t('calm.look.current.calm') : t('calm.look.current.standard')}</Text>
            <Text testID="settings-look-appearance" style={{ color: c.onSurfaceVariant, ...sc.body }}>{appearance}</Text>
          </View>
        </Pressable>
      ) : null}
    >
      <Button kind="outlined" testID="settings-privacy" onPress={onOpenPrivacy} icon={t('common.iconInfo')} label={t('settings.yourPrivacy')} />
      {roleLoading ? <Body testID="settings-role-loading" muted live>{t('common.loading')}</Body> : null}
      {onLeave && !roleLoading ? <Button kind="outlined" testID="settings-leave" onPress={onLeave} icon={t('common.iconLeave')} label={t('family.list.leave.label')} /> : null}
      {!onOpenAbout ? null : <Button kind="outlined" testID="settings-about" onPress={onOpenAbout} icon={t('common.iconInfo')} label={t('settings.about')} />}
      {onSignOut && !roleLoading ? <Button kind="text" testID="signout-button" onPress={onSignOut} label={t('home.signOut')} /> : null}
    </LockSettings>
  );
}
