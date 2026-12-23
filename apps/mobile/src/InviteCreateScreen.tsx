import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { checkEmail } from '@fhr/core';
import { roleMeaningKey, roleNameKey } from '@fhr/ui';
import { Banner, Body, Button, CheckRow, Field, Heading, RadioRow, Screen, Title, BackButton } from './kit.tsx';

export type InviteRole = 'caregiver' | 'member' | 'viewer';
const ROLES: InviteRole[] = ['caregiver', 'member', 'viewer'];
export interface InvitePerson { id: string; name: string; age: number }

export interface InviteCreateScreenProps {
  /** Labelled Back, for a screen that is not a tab root. */
  onBack?: () => void;
  role?: InviteRole | null;
  handover?: boolean;
  /** The person is already chosen (STORY-110 AC16): neither the "for a person" switch nor the list is drawn. */
  fixedPerson?: boolean;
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
  /** The Google email of the person being handed over (STORY-065). Held in memory only; never shown again after the invite is made. */
  email?: string;
  onEmail?: (v: string) => void;
  /** The server said the email is not valid (400 invalid_email): shows the same line as a malformed one. */
  emailRejected?: boolean;
}

/** SI-7 Invite someone (owner). Roles never include Owner. The age tick sits directly above the button. */
export function InviteCreateScreen(p: InviteCreateScreenProps) {
  const { t } = useTranslation();
  const online = p.online ?? true;
  const creating = p.status === 'creating';
  const adults = p.people.filter((x) => x.age >= 18);
  const [touched, setTouched] = useState(false);
  const person = p.handover ? adults.find((x) => x.id === p.forPersonId) : undefined;
  const emailProblem = person ? (checkEmail(p.email ?? '') ?? (p.emailRejected ? 'invalid' : null)) : null;
  const reason = !online ? t('family.needsConnection')
    : !p.role ? t('signin.new.reasonRole')
      : p.handover && !p.forPersonId ? t('family.transfer.reasonChoose')
        : emailProblem ? t('signin.new.reason.email')
          : !p.adultTicked ? t('signin.new.reasonAdult') : null;
  const disabled = reason !== null || creating;
  return (
    <Screen
      header={p.onBack ? <BackButton onPress={p.onBack} /> : undefined}
      footer={(
        <>
          <CheckRow testID="invite-adult" label={t('signin.new.adult')} checked={p.adultTicked ?? false} onPress={() => p.onTick(!p.adultTicked)} />
          {reason ? <Body testID="invite-reason" muted live>{reason}</Body> : null}
          <Button kind="primary" testID="invite-create" label={creating ? t('signin.new.creating') : t('signin.new.cta')} disabled={disabled} onPress={() => { setTouched(true); p.onCreate(); }} />
        </>
      )}
    >
      <Title testID="invite-title" focus>{t('signin.new.title')}</Title>
      {p.status === 'failed' ? <Banner testID="invite-banner" error>{t('signin.new.failed')}</Banner> : null}
      <Heading>{t('signin.new.role')}</Heading>
      {ROLES.map((r) => <RadioRow key={r} testID={`invite-role-${r}`} title={t(roleNameKey[r])} meaning={t(roleMeaningKey[r])} checked={p.role === r} onPress={() => p.onRole(r)} />)}
      {adults.length > 0 && !p.fixedPerson ? <CheckRow kind="switch" testID="invite-for-switch" label={t('signin.new.forPerson')} checked={p.handover ?? false} onPress={() => p.onHandover?.(!p.handover)} /> : null}
      {p.handover && adults.length > 0 && !p.fixedPerson ? adults.map((x) => <RadioRow key={x.id} testID={`invite-for-${x.id}`} title={x.name} checked={p.forPersonId === x.id} onPress={() => p.onForPerson(x.id)} />) : null}
      {person ? (
        <>
          <Field testID="invite-email" label={t('signin.new.email.label')} value={p.email ?? ''} onChangeText={(v) => p.onEmail?.(v)} keyboardType="email-address" autoComplete="off" invalid={touched && emailProblem !== null} onBlur={() => setTouched(true)} />
          <Body muted>{t('signin.new.email.help', { name: person.name })}</Body>
          {touched && emailProblem ? <Banner testID="invite-email-error" error>{emailProblem === 'empty' ? t('signin.new.email.error.empty') : t('signin.new.email.error.invalid')}</Banner> : null}
        </>
      ) : null}
    </Screen>
  );
}
