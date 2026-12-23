import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { roleNameKey, type RoleWord } from '@fhr/ui';
import { formatDate } from '@fhr/i18n';
import { Body, Button, Screen, Title, BackButton } from './kit.tsx';

export interface OpenInvite { id: string; role: RoleWord; forName: string | null; expiresOn: string; status: 'open' | 'refused_under_18' }

/** SI-9 Open invites (read-only; no cancel). A refused under-18 invite shows the reason and nothing about the person. */
export function OpenInvitesScreen(o: { invites: OpenInvite[]; /** Set while there is no answer to show: no list and no "No open invites". */ status?: 'loading' | 'failed' | 'offline'; onAddPerson: () => void; onBack?: () => void }) {
  const { invites, onAddPerson } = o;
  const { t } = useTranslation();
  return (
    <Screen header={o.onBack ? <BackButton onPress={o.onBack} /> : undefined}>
      <Title>{t('signin.open.title')}</Title>
      {o.status === 'loading' ? <Body muted live>{t('family.loading')}</Body> : null}
      {o.status === 'failed' || o.status === 'offline' ? <Body live>{t(o.status === 'offline' ? 'family.needsConnection' : 'family.loadFailed')}</Body> : null}
      {!o.status && invites.length === 0 ? <Body testID="open-empty" muted>{t('signin.open.empty')}</Body> : null}
      {invites.map((i) => (
        <View key={i.id} testID={`open-invite-${i.id}`} style={{ minHeight: 72, justifyContent: 'center' }}>
          {i.status === 'refused_under_18' ? (
            <Body testID={`open-under18-${i.id}`}>{t('signin.open.under18')}</Body>
          ) : (
            <Body>{t(roleNameKey[i.role])} {i.forName ?? t('signin.open.forNew')} {t('signin.ready.expires', { date: formatDate(i.expiresOn) })}</Body>
          )}
        </View>
      ))}
      {invites.some((i) => i.status === 'refused_under_18') ? <Button kind="text" testID="open-add-person" label={t('family.list.add')} onPress={onAddPerson} /> : null}
    </Screen>
  );
}
