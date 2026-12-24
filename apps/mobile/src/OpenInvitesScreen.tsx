import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { roleNameKey, space, type RoleWord } from '@fhr/ui';
import { formatDate } from '@fhr/i18n';
import { Banner, Body, Button, Group, Screen, Title, BackButton, useScale } from './kit.tsx';

export interface OpenInvite { id: string; role: RoleWord; forName: string | null; expiresOn: string; status: 'open' | 'refused_under_18' }

/** SI-9 Open invites (read-only; no cancel). A refused under-18 invite shows the reason and nothing about the person. */
export function OpenInvitesScreen(o: { invites: OpenInvite[]; onAddPerson: () => void; onBack?: () => void; /** The person arrives because an invite's answer, with its link, never came. */ linkLost?: boolean; onInvite?: () => void; online?: boolean }) {
  const { invites, onAddPerson } = o;
  const { t } = useTranslation();
  const sc = useScale();
  return (
    <Screen header={o.onBack ? <BackButton onPress={o.onBack} /> : undefined}>
      <Title>{t('signin.open.title')}</Title>
      {o.linkLost ? (
        <>
          <Banner testID="invites-link-lost">{t('signin.open.linkLost')}</Banner>
          <Button kind="primary" testID="invites-new" label={t('family.list.invite')} disabled={o.online === false} onPress={() => o.onInvite?.()} />
          {o.online === false ? <Body muted>{t('family.needsConnection')}</Body> : null}
        </>
      ) : null}
      {invites.length === 0 ? <Body testID="open-empty" muted>{t('signin.open.empty')}</Body> : null}
      <Group>
        {invites.map((i) => (
          <View key={i.id} testID={`open-invite-${i.id}`} style={{ minHeight: sc.rowMin, justifyContent: 'center', paddingHorizontal: space[4], paddingTop: space[4] }}>
            {i.status === 'refused_under_18' ? (
              <Body testID={`open-under18-${i.id}`}>{t('signin.open.under18')}</Body>
            ) : (
              <Body>{t(roleNameKey[i.role])} {i.forName ?? t('signin.open.forNew')} {t('signin.ready.expires', { date: formatDate(i.expiresOn) })}</Body>
            )}
          </View>
        ))}
      </Group>
      {invites.some((i) => i.status === 'refused_under_18') ? <Button kind="text" testID="open-add-person" label={t('family.list.add')} onPress={onAddPerson} /> : null}
    </Screen>
  );
}
