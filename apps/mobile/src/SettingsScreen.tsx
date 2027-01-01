import { View } from 'react-native';
import { Text } from './text.tsx';
import { useTranslation } from 'react-i18next';
import type { UiMode } from '@fhr/core';
import { space } from '@fhr/ui';
import { AppearanceGroups, useAppearanceLine } from './AppearanceChoice.tsx';
import { CalmIcon } from './CalmIcons.tsx';
import { BackButton, Body, Button, Group, NavRow, Title, useColors, useScale } from './kit.tsx';
import { LockSettings, type LockSettingsProps } from './LockSettings.tsx';

/** Settings (SC-5): a title, Back at the top like every other screen, How the app looks, Lock the app and Your privacy. */
export function SettingsScreen(p: Omit<LockSettingsProps, 'top' | 'children'> & { onBack: () => void; onOpenPrivacy: () => void; /** S5-B5: "About and disclaimer", shown to every role. */ onOpenAbout?: () => void; uiMode?: UiMode; onOpenLook?: () => void; onSignOut?: () => void; /** Calm only: "Leave the family" (CM-5, STORY-068), for a role that may leave. */ onLeave?: () => void; /** Calm only: the role is still being read. The rows from Leave the family down wait, so nothing moves under a finger once it is known. */ roleLoading?: boolean }) {
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const look = sc.look && (p.uiMode ?? 'standard') === 'standard';
  const appearance = useAppearanceLine();
  const { onBack, onOpenPrivacy, onOpenAbout, uiMode = 'standard', onOpenLook, onSignOut, onLeave, roleLoading = false, ...lock } = p;
  const value = uiMode === 'calm' ? t('calm.look.current.calm') : t('calm.look.current.standard');
  if (look) return (
    <LockSettings
      {...lock} header={<BackButton testID="settings-back" onPress={onBack} />} top={<Title root>{t('settings.title')}</Title>}
      first={(
        <View style={{ marginBottom: sc.gap.section }}>
          <AppearanceGroups calm={false} />
          {onOpenLook ? (
            <View style={{ marginTop: sc.gap.section }}>
              <NavRow testID="settings-look" name="look" onPress={onOpenLook} accessibilityLabel={t('common.labelValue', { label: t('appearance.look.heading'), value })}>
                <Text style={{ ...sc.body, color: c.ink }}>{t('appearance.look.heading')}</Text>
                <Text testID="settings-look-current" style={{ ...sc.small, color: c.ink3 }}>{value}</Text>
              </NavRow>
            </View>
          ) : null}
        </View>
      )}
    >
      <NavRow testID="settings-privacy" name="privacy" onPress={onOpenPrivacy} label={t('settings.yourPrivacy')} />
      {roleLoading ? <Body testID="settings-role-loading" muted live>{t('common.loading')}</Body> : null}
      {onLeave && !roleLoading ? <NavRow testID="settings-leave" name="leave" onPress={onLeave} label={t('family.list.leave.label')} /> : null}
      {onOpenAbout ? <NavRow testID="settings-about" name="info" onPress={onOpenAbout} label={t('settings.about')} /> : null}
      {onSignOut && !roleLoading ? <NavRow testID="signout-button" name="signOut" plain onPress={onSignOut} label={t('home.signOut')} /> : null}
    </LockSettings>
  );
  return (
    <LockSettings
      {...lock} header={<BackButton testID="settings-back" onPress={onBack} />} top={<Title>{t('settings.title')}</Title>}
      first={onOpenLook ? (
        <Group>
          <NavRow testID="settings-look" onPress={onOpenLook} icon={<CalmIcon name="look" size={24} />} accessibilityLabel={t('common.labelValue', { label: t('calm.look.row'), value: t('common.labelValue', { label: uiMode === 'calm' ? t('calm.look.current.calm') : t('calm.look.current.standard'), value: appearance }) })} label={t('calm.look.row')}>
            <Text testID="settings-look-current" style={{ color: c.onSurfaceVariant, ...sc.body }}>{uiMode === 'calm' ? t('calm.look.current.calm') : t('calm.look.current.standard')}</Text>
            <Text testID="settings-look-appearance" style={{ color: c.onSurfaceVariant, ...sc.body }}>{appearance}</Text>
          </NavRow>
        </Group>
      ) : null}
    >
      <Group>
        <NavRow testID="settings-privacy" onPress={onOpenPrivacy} icon={t('common.iconInfo')} label={t('settings.yourPrivacy')} />
        {roleLoading ? <View style={{ paddingHorizontal: space[4], paddingTop: space[3] }}><Body testID="settings-role-loading" muted live>{t('common.loading')}</Body></View> : null}
        {onLeave && !roleLoading ? <NavRow testID="settings-leave" onPress={onLeave} icon={t('common.iconLeave')} label={t('family.list.leave.label')} /> : null}
        {onOpenAbout ? <NavRow testID="settings-about" onPress={onOpenAbout} icon={t('common.iconInfo')} label={t('settings.about')} /> : null}
      </Group>
      {onSignOut && !roleLoading ? <Button kind="text" testID="signout-button" onPress={onSignOut} label={t('home.signOut')} /> : null}
    </LockSettings>
  );
}
