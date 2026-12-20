import { useTranslation } from 'react-i18next';
import { roleMeaningKey, roleNameKey } from '@fhr/ui';
import { Banner, Body, Button, CheckRow, Heading, RadioRow, Screen, Title, BackButton } from './kit.tsx';

export type InviteRole = 'caregiver' | 'member' | 'viewer';
const ROLES: InviteRole[] = ['caregiver', 'member', 'viewer'];
export interface InvitePerson { id: string; name: string; age: number }

export interface InviteCreateScreenProps {
  /** Labelled Back, for a screen that is not a tab root. */
  onBack?: () => void;
  role?: InviteRole | null;
  handover?: boolean;
  forPersonId?: string | null;
  adultTicked?: boolean;
  /** Managed people with no account. The screen offers only those 18 or older (a child cannot be handed over, STORY-065 AC9). */
  people: InvitePerson[];
  online?: boolean;
  status?: 'idle' | 'creating' | 'failed';
  onRole: (r: InviteRole) => void;
  onForPerson: (id: string) => void;
  onTick: (on: boolean) => void;
  onCreate: () => void;
  /** Turns the "someone already in the app" switch on or off. */
  onHandover?: (on: boolean) => void;
}

/** SI-7 Invite someone (owner). Roles never include Owner. The age tick sits directly above the button. */
export function InviteCreateScreen(p: InviteCreateScreenProps) {
  const { t } = useTranslation();
  const online = p.online ?? true;
  const creating = p.status === 'creating';
  const adults = p.people.filter((x) => x.age >= 18);
  const reason = !online ? t('family.needsConnection')
    : !p.role ? t('signin.new.reasonRole')
      : !p.adultTicked ? t('signin.new.reasonAdult')
        : p.handover && !p.forPersonId ? t('family.transfer.reasonChoose') : null;
  const disabled = reason !== null || creating;
  return (
    <Screen
      header={p.onBack ? <BackButton onPress={p.onBack} /> : undefined}
      footer={(
        <>
          <CheckRow testID="invite-adult" label={t('signin.new.adult')} checked={p.adultTicked ?? false} onPress={() => p.onTick(!p.adultTicked)} />
          {reason ? <Body testID="invite-reason" muted live>{reason}</Body> : null}
          <Button kind="primary" testID="invite-create" label={creating ? t('signin.new.creating') : t('signin.new.cta')} disabled={disabled} onPress={p.onCreate} />
        </>
      )}
    >
      <Title testID="invite-title">{t('signin.new.title')}</Title>
      {p.status === 'failed' ? <Banner testID="invite-banner" error>{t('signin.new.failed')}</Banner> : null}
      <Heading>{t('signin.new.role')}</Heading>
      {ROLES.map((r) => <RadioRow key={r} testID={`invite-role-${r}`} title={t(roleNameKey[r])} meaning={t(roleMeaningKey[r])} checked={p.role === r} onPress={() => p.onRole(r)} />)}
      {adults.length > 0 ? <CheckRow kind="switch" testID="invite-for-switch" label={t('signin.new.forPerson')} checked={p.handover ?? false} onPress={() => p.onHandover?.(!p.handover)} /> : null}
      {p.handover && adults.length > 0 ? adults.map((x) => <RadioRow key={x.id} testID={`invite-for-${x.id}`} title={x.name} checked={p.forPersonId === x.id} onPress={() => p.onForPerson(x.id)} />) : null}
    </Screen>
  );
}
