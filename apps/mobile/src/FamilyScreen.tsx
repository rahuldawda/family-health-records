import { Pressable, View } from 'react-native';
import { space } from '@fhr/ui';
import { useLook } from './look.ts';
import { stillPress } from './still-press.ts';
import { Text } from './text.tsx';
import { useTranslation } from 'react-i18next';
import { Avatar, Banner, Body, Button, Chip, Group, NavRow, Screen, Title, useColors, useScale, BackButton } from './kit.tsx';

export type FamilyRole = 'owner' | 'caregiver' | 'member' | 'viewer';
export interface FamilyPerson { id: string; name: string; age: number; isYou?: boolean; hasSignIn: boolean; waiting?: boolean; withdrawn?: boolean }

export interface FamilyScreenProps {
  /** Labelled Back, for a screen that is not a tab root. */
  onBack?: () => void;
  role: FamilyRole;
  /** Exactly what the server returned. The screen never filters or adds (STORY-058). */
  people: FamilyPerson[];
  /** How many ask to leave; the row is there from 1 on. 'unknown': they could not be read. Then the row is there without a number, so the owner can look, and its page offers "Try again". */
  leaveRequests?: number | 'unknown';
  /** The owner declined this person's last request to leave (STORY-068 AC7): said once on this page, until they ask again. */
  leaveDeclined?: boolean;
  online?: boolean;
  onOpenPerson: (id: string) => void;
  onApprove: (id: string) => void;
  onAdd: () => void;
  onInvite: () => void;
  onRoles: () => void;
  onRequests: () => void;
  onLeave: () => void;
}

/** FS-2 Family (STORY-058, STORY-062, STORY-092 AC7). Controls the role may not use are not rendered. */
export function FamilyScreen(p: FamilyScreenProps) {
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const look = useLook() && !sc.calm;
  const online = p.online ?? true;
  const people = [...p.people.filter((x) => x.isYou), ...p.people.filter((x) => !x.isYou)];
  const owner = p.role === 'owner';
  const canAdd = owner || p.role === 'caregiver';
  const needsOnline = (fn: () => void) => () => { if (online) fn(); };

  return (
    <Screen header={p.onBack ? <BackButton onPress={p.onBack} /> : undefined} footer={canAdd && !look ? (
      <>
        {!online ? <Body muted live>{t('family.needsConnection')}</Body> : null}
        <Button kind="primary" testID="family-add" label={t('family.list.add')} disabled={!online} onPress={needsOnline(p.onAdd)} />
      </>
    ) : undefined}
    >
      <Title root testID="family-title">{t('family.list.title')}</Title>
      {p.leaveDeclined ? <Banner testID="leave-declined">{t('family.leave.declined')}</Banner> : null}
      {people.length === 1 ? <Body testID="family-empty" muted>{t('family.list.empty')}</Body> : null}
      <Group>
        {people.map((x) => {
          const approve = owner && x.waiting === true;
          if (look) return (
            <Pressable key={x.id} testID={approve ? `family-approve-${x.id}` : `family-person-${x.id}`} accessibilityRole="button" accessibilityLabel={[[x.name, x.isYou ? t('family.list.you') : null].filter(Boolean).join(' '), t('family.list.age', { age: x.age }), x.hasSignIn ? null : t('family.list.noPhone'), x.withdrawn ? t('family.withdraw.chip') : null, x.waiting ? t('family.list.waiting') : null].filter(Boolean).join(', ')} {...stillPress(() => (approve ? p.onApprove(x.id) : p.onOpenPerson(x.id)))} style={{ minHeight: 64, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', paddingVertical: space[2] }}>
              <Avatar name={x.name} />
              <View style={{ flexGrow: 1, flexShrink: 1 }}>
                <Text style={{ ...sc.body, color: c.ink }}>{x.name}{x.isYou ? <Text style={{ color: c.ink3 }}>{['', t('family.list.you')].join(' ')}</Text> : null}</Text>
                <Text style={{ ...sc.small, color: c.ink3 }}>{t('family.list.age', { age: x.age })}</Text>
                {x.withdrawn ? <Text testID={`family-withdrawn-${x.id}`} style={{ ...sc.small, color: c.ink2 }}>{t('family.withdraw.chip')}</Text> : null}
                {x.waiting ? <Text testID={`family-waiting-${x.id}`} style={{ ...sc.small, color: c.ink2 }}>{t('family.list.waiting')}</Text> : null}
              </View>
              {x.hasSignIn ? null : <Text style={{ ...sc.small, color: c.ink2, marginLeft: space[2] }}>{t('family.list.noPhone')}</Text>}
            </Pressable>
          );
          return (
            <NavRow key={x.id} testID={approve ? `family-approve-${x.id}` : `family-person-${x.id}`} onPress={() => (approve ? p.onApprove(x.id) : p.onOpenPerson(x.id))}>
              <Text style={{ color: c.onSurface, fontSize: sc.calm ? sc.heading.fontSize : sc.body.fontSize, fontWeight: '500' }}>{[x.name, x.isYou ? t('family.list.you') : null].filter(Boolean).join(' ')}</Text>
              <Text style={{ color: c.onSurfaceVariant, fontSize: sc.small.fontSize }}>{t('family.list.age', { age: x.age })}</Text>
              {x.hasSignIn ? null : <Chip>{t('family.list.noPhone')}</Chip>}
              {x.withdrawn ? <Chip testID={`family-withdrawn-${x.id}`}>{t('family.withdraw.chip')}</Chip> : null}
              {x.waiting ? <Chip testID={`family-waiting-${x.id}`}>{t('family.list.waiting')}</Chip> : null}
            </NavRow>
          );
        })}
      </Group>
      {look && canAdd ? (
        <View style={{ marginBottom: sc.gap.section }}>
          {!online ? <Body muted live>{t('family.needsConnection')}</Body> : null}
          <Button kind="outlined" tight testID="family-add" label={t('family.list.add')} disabled={!online} onPress={needsOnline(p.onAdd)} />
        </View>
      ) : null}
      {owner ? (
        <Group>
          <NavRow testID="family-invite" label={t('family.list.invite')} disabled={!online} onPress={needsOnline(p.onInvite)} />
          <NavRow testID="family-roles" label={t('family.list.roles')} onPress={p.onRoles} />
          {p.leaveRequests ? <NavRow testID="family-requests" label={p.leaveRequests === 'unknown' ? t('family.list.leaveRequests.label') : t('family.list.leaveRequests.withCount', { n: p.leaveRequests })} onPress={p.onRequests} /> : null}
        </Group>
      ) : null}
      {!owner ? <Button kind="text" testID="family-leave" label={t('family.list.leave.label')} onPress={p.onLeave} /> : null}
    </Screen>
  );
}
