import { Pressable, Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Banner, Body, Button, Chip, Screen, Title, useColors, useScale, BackButton } from './kit.tsx';

export type FamilyRole = 'owner' | 'caregiver' | 'member' | 'viewer';
export interface FamilyPerson { id: string; name: string; age: number; isYou?: boolean; hasSignIn: boolean; waiting?: boolean; withdrawn?: boolean }

export interface FamilyScreenProps {
  /** Labelled Back, for a screen that is not a tab root. */
  onBack?: () => void;
  role: FamilyRole;
  /** Exactly what the server returned. The screen never filters or adds (STORY-058). */
  people: FamilyPerson[];
  leaveRequests?: number;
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
  const online = p.online ?? true;
  const people = [...p.people.filter((x) => x.isYou), ...p.people.filter((x) => !x.isYou)];
  const owner = p.role === 'owner';
  const canAdd = owner || p.role === 'caregiver';
  const needsOnline = (fn: () => void) => () => { if (online) fn(); };

  return (
    <Screen header={p.onBack ? <BackButton onPress={p.onBack} /> : undefined} footer={canAdd ? (
      <>
        {!online ? <Body muted live>{t('family.needsConnection')}</Body> : null}
        <Button kind="primary" testID="family-add" label={t('family.list.add')} disabled={!online} onPress={needsOnline(p.onAdd)} />
      </>
    ) : undefined}
    >
      <Title testID="family-title">{t('family.list.title')}</Title>
      {p.leaveDeclined ? <Banner testID="leave-declined">{t('family.leave.declined')}</Banner> : null}
      {people.length === 1 ? <Body testID="family-empty" muted>{t('family.list.empty')}</Body> : null}
      {people.map((x) => {
        const approve = owner && x.waiting === true;
        return (
          <Pressable
            key={x.id} accessibilityRole="button" testID={approve ? `family-approve-${x.id}` : `family-person-${x.id}`}
            onPress={() => (approve ? p.onApprove(x.id) : p.onOpenPerson(x.id))} style={{ minHeight: sc.rowMin, justifyContent: 'center', paddingVertical: sc.calm ? 12 : 8 }}
          >
            <Text style={{ color: c.onSurface, fontSize: sc.calm ? sc.heading.fontSize : 18, fontWeight: '500' }}>{[x.name, x.isYou ? t('family.list.you') : null].filter(Boolean).join(' ')}</Text>
            <Text style={{ color: c.onSurfaceVariant, fontSize: sc.calm ? sc.small.fontSize : 16 }}>{t('family.list.age', { age: x.age })}</Text>
            <Chip>{x.hasSignIn ? t('family.list.signIn') : t('family.list.noPhone')}</Chip>
            {x.withdrawn ? <Chip testID={`family-withdrawn-${x.id}`}>{t('family.withdraw.chip')}</Chip> : null}
            {x.waiting ? <Chip testID={`family-waiting-${x.id}`}>{t('family.list.waiting')}</Chip> : null}
          </Pressable>
        );
      })}
      {owner ? (
        <>
          <Button kind="outlined" testID="family-invite" label={t('family.list.invite')} disabled={!online} onPress={needsOnline(p.onInvite)} />
          <Button kind="outlined" testID="family-roles" label={t('family.list.roles')} onPress={p.onRoles} />
          <Button kind="outlined" testID="family-requests" label={p.leaveRequests === undefined ? t('family.list.leaveRequests.label') : t('family.list.leaveRequests.withCount', { n: p.leaveRequests })} onPress={p.onRequests} />
        </>
      ) : null}
      {!owner ? <Button kind="text" testID="family-leave" label={t('family.list.leave.label')} onPress={p.onLeave} /> : null}
    </Screen>
  );
}
