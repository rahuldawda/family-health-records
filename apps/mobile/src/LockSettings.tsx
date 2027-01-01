import type { ReactNode } from 'react';
import { Pressable, Switch, View } from 'react-native';
import { Text } from './text.tsx';
import { useTranslation } from 'react-i18next';
import { Icon } from './Icon.tsx';
import { space } from '@fhr/ui';
import { Banner, Body, Button, Heading, Screen, useColors, useScale } from './kit.tsx';
import { useRegular, useRadius } from './regular-sizes.tsx';
import { stillPress } from './still-press.ts';

export interface LockSettingsProps {
  enabled: boolean;
  /** From core's decideLockToggleWithReason. The lock is never silently skipped. */
  explain: 'needs_screen_lock' | 'not_confirmed' | null;
  onToggle: (wantOn: boolean) => void;
  onOpenSystemSettings: () => void;
  /** Other settings rows, drawn under the lock section inside the same screen. */
  children?: ReactNode;
  /** Drawn first: the screen's Back and title. */
  top?: ReactNode;
  /** Drawn right under the title, before the lock section: the first row of Settings. */
  first?: ReactNode;
  /** Fixed above the text: Back. */
  header?: ReactNode;
}

/** Settings, Lock the app (STORY-078 AC6, AC7): the whole row is one switch with On/Off in words. */
export function LockSettings({ enabled, explain, onToggle, onOpenSystemSettings, children, top, first, header }: LockSettingsProps) {
  const radius = useRadius();
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const reg = useRegular(sc.calm);
  const why = (
    <>
      {explain === 'needs_screen_lock' ? (
        <>
          <Banner testID="lock-explain" error>{t('lock.needsScreenLock')}</Banner>
          <Body>{t('lock.thenTurnOn')}</Body>
          <Button kind="primary" testID="lock-open-system-settings" onPress={onOpenSystemSettings} label={t('lock.openSettings')} />
        </>
      ) : null}
      {explain === 'not_confirmed' ? <Banner testID="lock-explain" error>{t('lock.notConfirmed')}</Banner> : null}
    </>
  );
  if (sc.look) return (
    <Screen header={header}>
      {top}
      {first}
      <Pressable
        testID="lock-toggle" accessibilityRole="switch" accessibilityLabel={t('lock.setting')} accessibilityHint={t('lock.desc')} accessibilityState={{ checked: enabled }} {...stillPress(() => onToggle(!enabled))}
        style={{ flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: reg.row, paddingVertical: space[3] }}
      >
        <Icon name="lock" color={c.ink2} />
        <View style={{ flex: 1 }}>
          <Text style={{ ...sc.body, color: c.ink }}>{t('lock.setting')}</Text>
          <Text style={{ ...sc.small, color: c.ink3 }}>{t('lock.desc')}</Text>
        </View>
        {/* the row is the one switch for TalkBack and for tests; this one only draws the state */}
        <View pointerEvents="none" importantForAccessibility="no-hide-descendants"><Switch value={enabled} trackColor={{ true: c.accent, false: c.edge }} thumbColor={c.surfaceContainer} /></View>
      </Pressable>
      {why}
      {children}
    </Screen>
  );
  return (
    <Screen header={header}>
      {top}
      {first}
      <Heading>{t('lock.setting')}</Heading>
      <Body muted>{t('lock.desc')}</Body>
      <Pressable
        testID="lock-toggle" accessibilityRole="switch" accessibilityLabel={t('lock.setting')} accessibilityState={{ checked: enabled }} {...stillPress(() => onToggle(!enabled))}
        style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: reg.row, marginBottom: space[4], paddingHorizontal: space[4], borderRadius: radius.md, backgroundColor: c.surfaceContainer }}
      >
        <Text style={{ ...sc.body, color: c.onSurface }}>{enabled ? t('lock.on') : t('lock.off')}</Text>
        {/* The row is the one switch for TalkBack and for tests; this one only draws the state. */}
        <View pointerEvents="none" importantForAccessibility="no-hide-descendants">
          <Switch value={enabled} trackColor={{ true: c.accent, false: c.outline }} thumbColor={c.surface} />
        </View>
      </Pressable>
      {why}
      {children}
    </Screen>
  );
}
