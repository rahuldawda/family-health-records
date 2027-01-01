import { View } from 'react-native';
import { Text } from './text.tsx';
import { useTranslation } from 'react-i18next';
import { roleNameKey, space, type RoleWord } from '@fhr/ui';
import { Banner, Body, Group, NavRow, Screen, Title, useColors, useScale, BackButton } from './kit.tsx';

export interface RoleMember { id: string; name: string; role: RoleWord; isYou?: boolean }

/** FS-7 People and roles (owner): members with a sign-in and their role. A row opens the role sheet; the owner's row has no control. */
export function PeopleAndRolesScreen(p: { members: RoleMember[]; onOpen: (id: string) => void; onTransfer: () => void; onBack?: () => void; /** A role change did not go through: "Nothing was changed. Try again." */ failed?: boolean }) {
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const others = p.members.filter((m) => m.role !== 'owner');
  const line = (m: RoleMember) => (
    <>
      <Text style={{ color: c.onSurface, fontSize: sc.calm ? sc.heading.fontSize : sc.body.fontSize, fontWeight: '500' }}>{[m.name, m.isYou ? t('family.list.you') : null].filter(Boolean).join(' ')}</Text>
      <Text style={{ color: c.onSurfaceVariant, fontSize: sc.small.fontSize }}>{t(roleNameKey[m.role])}</Text>
    </>
  );
  return (
    <Screen header={p.onBack ? <BackButton onPress={p.onBack} /> : undefined}>
      <Title testID="roles-title">{t('family.roles.title')}</Title>
      {p.failed ? <Banner testID="roles-banner" error>{t('family.nothingChanged')}</Banner> : null}
      <Group>
        {p.members.filter((m) => m.role === 'owner').map((m) => <View key={m.id} testID={`roles-owner-${m.id}`} style={{ minHeight: sc.rowMin, justifyContent: 'center', paddingHorizontal: space[4] }}>{line(m)}</View>)}
        {others.map((m) => <NavRow key={m.id} testID={`roles-member-${m.id}`} onPress={() => p.onOpen(m.id)}>{line(m)}</NavRow>)}
      </Group>
      {others.length === 0 ? <Body testID="roles-empty" muted>{t('family.roles.empty')}</Body> : null}
      <Group><NavRow testID="roles-transfer" label={t('family.roles.transfer')} onPress={p.onTransfer} /></Group>
    </Screen>
  );
}
