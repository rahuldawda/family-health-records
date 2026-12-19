import { Switch, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { space } from '@fhr/ui';
import { Banner, Body, Button, Heading, Screen, useColors } from './kit.tsx';

export interface LockSettingsProps {
  enabled: boolean;
  /** Set by core's decideLockToggle when the phone has no screen lock. The lock is never silently skipped. */
  explain: 'needs_screen_lock' | null;
  onToggle: (wantOn: boolean) => void;
  onOpenSystemSettings: () => void;
}

/** Settings, Lock the app (STORY-078 AC6, AC7): one switch with On/Off in words, and a plain explanation when the phone has no screen lock. */
export function LockSettings({ enabled, explain, onToggle, onOpenSystemSettings }: LockSettingsProps) {
  const { t } = useTranslation();
  const c = useColors();
  return (
    <Screen>
      <Heading>{t('lock.setting')}</Heading>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 72, marginBottom: space[4] }}>
        <Body>{enabled ? t('lock.on') : t('lock.off')}</Body>
        <Switch
          testID="lock-toggle" value={enabled} onValueChange={onToggle} accessibilityLabel={t('lock.setting')}
          trackColor={{ true: c.primary, false: c.outline }} thumbColor={c.surface}
        />
      </View>
      {explain === 'needs_screen_lock' ? (
        <>
          <Banner testID="lock-explain" error>{t('lock.needsScreenLock')}</Banner>
          <Button kind="primary" testID="lock-open-system-settings" onPress={onOpenSystemSettings} label={t('lock.openSettings')} />
        </>
      ) : null}
    </Screen>
  );
}
