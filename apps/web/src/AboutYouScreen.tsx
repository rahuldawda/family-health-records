import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Notice } from './look/Notice.tsx';
import { checkDateOfBirth, type DateOfBirthInput } from '@fhr/core';
import { DateFields } from './DateFields.tsx';
import { PageTitle } from './Heading.tsx';
import { PageHead } from './look/PageTop.tsx';
import { useMissing } from './missing.tsx';

export interface AboutYouScreenProps {
  initialName: string;
  initialDate?: DateOfBirthInput;
  /** The profile was handed over: the saved name and date are shown to be checked. */
  handover?: boolean;
  online?: boolean;
  /** `unsure`: the save got no answer and could not be read back. */
  status?: 'idle' | 'saving' | 'failed' | 'unsure' | 'under_18';
  /** Show the typed-date error now (the person has tried). The screen also shows it after its own Continue press. */
  showErrors?: boolean;
  /** 'YYYY-MM-DD' in India. */
  today: string;
  onContinue: (v: { full_name: string; date_of_birth: string }) => void;
  onOk: () => void;
}

/** FS-1 About you (STORY-100). Only the name and the date of birth. The age decision is the server's; this checks the typed date's format. */
export function AboutYouScreen(p: AboutYouScreenProps) {
  const { t } = useTranslation();
  const [name, setName] = useState(p.initialName);
  const [date, setDate] = useState<DateOfBirthInput>(p.initialDate ?? { day: '', month: '', year: '' });
  const [tried, setTried] = useState(false);
  const online = p.online ?? true;
  const status = p.status ?? 'idle';
  const filled = date.day.trim() !== '' && date.month.trim() !== '' && date.year.trim() !== '';
  const nameOk = name.trim() !== '';
  const empty = date.day.trim() === '' ? '[id=about-day-input]' : date.month.trim() === '' ? '[id=about-month-input]' : '[id=about-year-input]';
  const missing = useMissing(!nameOk ? { field: '[id=about-name-input]', words: t('family.nameNeeded') } : !filled ? { field: empty, words: t('family.about.reasonDate') } : null, 'about-reason');

  if (status === 'under_18') {
    // Nothing typed is drawn or kept here: the refusal only.
    return (
      <main className="page">
        <div role="alert"><PageTitle testId="about-under18-title">{t('family.about.under18.title')}</PageTitle></div>
        <button type="button" className="btn btn-primary" data-testid="about-under18-ok" onClick={p.onOk}>{t('family.about.under18.ok')}</button>
      </main>
    );
  }

  const busy = status === 'saving';
  const reason = online ? null : t('family.needsConnection');
  const disabled = reason !== null || busy;
  const check = filled ? checkDateOfBirth(date, p.today) : null;
  const bad = check && !check.ok ? check : null;
  const errorText = bad
    ? { day: t('family.dob.day'), month: t('family.dob.month'), year: t('family.dob.year'), future: t('family.dob.future'), not_a_date: t('family.dob.notADate') }[bad.error]
    : null;
  const showError = (p.showErrors || tried) && errorText !== null;
  const invalid = (f: 'day' | 'month' | 'year') => showError && bad !== null && (bad.field === f || bad.field === 'date');

  const press = () => {
    if (disabled || missing.ask()) return;
    setTried(true);
    if (check && check.ok) p.onContinue({ full_name: name.trim(), date_of_birth: check.iso });
  };
  return (
    <main className="page">
      <PageHead><PageTitle testId="about-you-title">{t('family.about.title')}</PageTitle></PageHead>
      {p.handover ? <p className="note" data-testid="about-handover-hint">{t('family.about.handover')}</p> : null}
      <label className="field-label" htmlFor="about-name-input">{t('family.about.name')}</label>
      <input id="about-name-input" data-testid="about-name" className="field" type="text" autoComplete="name" value={name} aria-describedby={missing.by('[id=about-name-input]')} onChange={(e) => setName(e.target.value)} />
      {missing.at('[id=about-name-input]')}
      <DateFields prefix="about" value={date} onChange={setDate} invalid={invalid} errorId="about-error-text" missing={missing} />
      {showError ? <p id="about-error-text" className="error-text" role="alert" data-testid="about-error">{errorText}</p> : null}
      {status === 'unsure' ? <Notice live="status" testId="about-unsure">{t('family.about.unsure')}</Notice> : null}
      {reason ? <p id="about-reason-text" className="note" data-testid="about-reason">{reason}</p> : null}
      {status === 'failed' ? <Notice kind="failed" live="alert" testId="about-banner">{t('family.about.failed')}</Notice> : null}
      <button type="button" className="btn btn-primary" data-testid="about-continue" aria-disabled={disabled} aria-describedby={reason ? 'about-reason-text' : undefined} onClick={press}>
        {busy ? t('family.saving') : t('common.continue')}
      </button>
    </main>
  );
}
