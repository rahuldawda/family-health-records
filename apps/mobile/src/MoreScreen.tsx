import { useTranslation } from 'react-i18next';
import { Group, NavRow, Screen, Title } from './kit.tsx';

/** The More tab (NAVIGATION section 4): the rows that exist in this build, in the design's order: Family, Activity, Settings. */
export function MoreScreen({ onFamily, onActivity, onSettings }: { onFamily: () => void; onActivity: () => void; onSettings: () => void }) {
  const { t } = useTranslation();
  return (
    <Screen>
      <Title testID="more-title">{t('nav.moreTitle')}</Title>
      <Group>
        <NavRow testID="more-family" label={t('nav.family')} onPress={onFamily} />
        <NavRow testID="more-activity" label={t('nav.activity')} onPress={onActivity} />
        <NavRow testID="more-settings" label={t('home.settings')} onPress={onSettings} />
      </Group>
    </Screen>
  );
}
