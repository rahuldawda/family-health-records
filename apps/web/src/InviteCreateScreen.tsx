import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { checkEmail } from '@fhr/core';
import { roleMeaningKey, roleNameKey } from '@fhr/ui';
import { PageTitle } from './Heading.tsx';
import { RadioRows } from './RadioRows.tsx';

export type InviteRole = 'caregiver' | 'member' | 'viewer';
const ROLES: InviteRole[] = ['caregiver', 'member', 'viewer'];
export interface InvitePerson { id: string; name: string; age: number }

export interface InviteCreateScreenProps {
  /** Labelled Back, for a screen that is not a tab root. */
  onBack?: () => void;
  role?: InviteRole | null;
  handover?: boolean;
  /** The person is already chosen (STORY-110 AC16): neither the "for a person" tick nor the list is drawn. */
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
    <main className="page">
      {p.onBack ? <button type="button" className="btn btn-text btn-back" onClick={p.onBack}>{t('common.back')}</button> : null}
      <PageTitle testId="invite-title">{t('signin.new.title')}</PageTitle>
      <h2 className="block-title">{t('signin.new.role')}</h2>
      <RadioRows
        label={t('signin.new.role')}
        rows={ROLES.map((r) => ({ id: r, testId: `invite-role-${r}`, checked: p.role === r, children: <><strong>{t(roleNameKey[r])}</strong><span className="radio-meaning">{t(roleMeaningKey[r])}</span></> }))}
        onPick={(id) => p.onRole(id as InviteRole)}
      />
      {adults.length > 0 && !p.fixedPerson ? (
        <label className="check-row" data-testid="invite-for-switch">
          <input type="checkbox" checked={p.handover ?? false} onChange={(e) => p.onHandover?.(e.target.checked)} />
          <span>{t('signin.new.forPerson')}</span>
        </label>
      ) : null}
      {p.handover && adults.length > 0 && !p.fixedPerson ? (
        <RadioRows
          label={t('signin.new.forPerson')}
          rows={adults.map((x) => ({ id: x.id, testId: `invite-for-${x.id}`, checked: p.forPersonId === x.id, children: <strong>{x.name}</strong> }))}
          onPick={p.onForPerson}
        />
      ) : null}
      {person ? (
        <>
          <label className="field-label" htmlFor="invite-email-input">{t('signin.new.email.label')}</label>
          <p id="invite-email-help" className="note">{t('signin.new.email.help', { name: person.name })}</p>
          <input
            id="invite-email-input" data-testid="invite-email" className="field" type="email" inputMode="email" autoComplete="off" required value={p.email ?? ''}
            aria-invalid={touched && emailProblem ? true : undefined} aria-describedby={touched && emailProblem ? 'invite-email-help invite-email-error' : 'invite-email-help'}
            onChange={(e) => p.onEmail?.(e.target.value)} onBlur={() => setTouched(true)}
          />
          {touched && emailProblem ? <p id="invite-email-error" className="error-text" role="alert" data-testid="invite-email-error">{emailProblem === 'empty' ? t('signin.new.email.error.empty') : t('signin.new.email.error.invalid')}</p> : null}
        </>
      ) : null}
      <label className="check-row" data-testid="invite-adult">
        <input type="checkbox" checked={p.adultTicked ?? false} onChange={(e) => p.onTick(e.target.checked)} />
        <span>{t('signin.new.adult')}</span>
      </label>
      {p.status === 'failed' ? <p className="banner banner-error" role="alert" data-testid="invite-banner">{t('signin.new.failed')}</p> : null}
      {reason ? <p id="invite-reason-text" className="note" data-testid="invite-reason">{reason}</p> : null}
      <button type="button" className="btn btn-primary" data-testid="invite-create" aria-disabled={disabled} aria-describedby={reason ? 'invite-reason-text' : undefined} onClick={() => { setTouched(true); if (!disabled) p.onCreate(); }}>
        {creating ? t('signin.new.creating') : t('signin.new.cta')}
      </button>
    </main>
  );
}
