import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { checkDateOfBirth, type DateOfBirthInput } from '@fhr/core';
import { DateFields } from './DateFields.tsx';
import { dropFormDraft, useFormDraft } from './form-drafts.ts';
import { PageTitle } from './Heading.tsx';
import { PageHead } from './look/PageTop.tsx';
import { useMissing } from './missing.tsx';

export type Relationship = 'parent' | 'spouse_or_partner' | 'child' | 'sibling' | 'grandparent' | 'other';
const RELATIONSHIPS: Relationship[] = ['parent', 'spouse_or_partner', 'child', 'sibling', 'grandparent', 'other'];

/** What is typed here stays while another page is open, until the person is added or "Back" gives it up (form-drafts.ts). */
export const ADD_PERSON_DRAFT = 'add-person';

export interface AddPersonScreenProps {
  initialName?: string;
  initialDate?: DateOfBirthInput;
  /** No default: nothing is chosen until the person chooses (the server refuses a missing relationship). */
  relationship?: Relationship | null;
  showErrors?: boolean;
  online?: boolean;
  today: string;
  /** Nothing is saved here; the save happens on FS-4 (a child) or FS-6 (an adult). */
  onContinue: (v: { full_name: string; date_of_birth: string; relationship: Relationship }) => void;
  onBack: () => void;
}

/** FS-3 Add a person: name, date of birth, relationship. Saves nothing. */
export function AddPersonScreen(p: AddPersonScreenProps) {
  const { t } = useTranslation();
  const [{ name, date, rel }, set] = useFormDraft<{ name: string; date: DateOfBirthInput; rel: Relationship | '' }>(ADD_PERSON_DRAFT, () => ({ name: p.initialName ?? '', date: p.initialDate ?? { day: '', month: '', year: '' }, rel: p.relationship ?? '' }));
  const [tried, setTried] = useState(false);
  const online = p.online ?? true;
  const filled = date.day.trim() !== '' && date.month.trim() !== '' && date.year.trim() !== '';
  const nameOk = name.trim() !== '';
  const reason = online ? null : t('family.needsConnection');
  // [id=...], not #...: the check for fixed colours (STORY-102) reads "#add" as a colour
  const empty = date.day.trim() === '' ? '[id=add-day-input]' : date.month.trim() === '' ? '[id=add-month-input]' : '[id=add-year-input]';
  const missing = useMissing(!nameOk ? { field: '[id=add-name-input]', words: t('family.add.reason.name') } : !filled ? { field: empty, words: t('family.add.reason.date') } : rel === '' ? { field: '[id=add-relationship-input]', words: t('family.add.reason.relationship') } : null, 'add-reason');
  const check = filled ? checkDateOfBirth(date, p.today) : null;
  const bad = check && !check.ok ? check : null;
  const dateError = bad
    ? { day: t('family.dob.day'), month: t('family.dob.month'), year: t('family.dob.year'), future: t('family.dob.future'), not_a_date: t('family.dob.notADate') }[bad.error]
    : null;
  const show = p.showErrors || tried;
  const error = !nameOk ? (p.showErrors ? t('family.nameNeeded') : null) : show ? dateError : null;
  const nameInvalid = show && !nameOk;
  const invalid = (f: 'day' | 'month' | 'year') => show && nameOk && bad !== null && (bad.field === f || bad.field === 'date');
  const press = () => {
    if (reason !== null) return;
    setTried(true);
    if (missing.ask() || !check || !check.ok || rel === '') return;
    p.onContinue({ full_name: name.trim(), date_of_birth: check.iso, relationship: rel });
  };
  return (
    <main className="page">
      <PageHead><PageTitle testId="add-title">{t('family.add.title')}</PageTitle></PageHead>
      <label className="field-label" htmlFor="add-name-input">{t('family.add.name')}</label>
      <input id="add-name-input" data-testid="add-name" className="field" type="text" autoComplete="off" value={name} aria-invalid={nameInvalid ? true : undefined} aria-describedby={missing.by('[id=add-name-input]') ?? (error && !nameOk ? 'add-error-text' : undefined)} onChange={(e) => set({ name: e.target.value })} />
      {missing.at('[id=add-name-input]')}
      <DateFields prefix="add" value={date} onChange={(d) => set({ date: d })} invalid={invalid} errorId="add-error-text" missing={missing} />
      <label className="field-label" htmlFor="add-relationship-input">{t('family.add.relationship')}</label>
      <select id="add-relationship-input" data-testid="add-relationship" className="field" value={rel} aria-describedby={missing.by('[id=add-relationship-input]')} onChange={(e) => set({ rel: e.target.value as Relationship | '' })}>
        <option value="">{t('family.add.reason.relationship')}</option>
        {RELATIONSHIPS.map((r) => <option key={r} value={r}>{{
          parent: t('family.add.rel.parent'), spouse_or_partner: t('family.add.rel.spouse_or_partner'), child: t('family.add.rel.child'),
          sibling: t('family.add.rel.sibling'), grandparent: t('family.add.rel.grandparent'), other: t('family.add.rel.other'),
        }[r]}</option>)}
      </select>
      {missing.at('[id=add-relationship-input]')}
      <p className="note" data-testid="add-note">{t('family.add.note')}</p>
      {error ? <p id="add-error-text" className="error-text" role="alert" data-testid="add-error">{error}</p> : null}
      {reason ? <p id="add-reason-text" className="note" data-testid="add-reason">{reason}</p> : null}
      <button type="button" className="btn btn-primary" data-testid="add-continue" aria-disabled={reason !== null} aria-describedby={reason ? 'add-reason-text' : undefined} onClick={press}>{t('common.continue')}</button>
      <button type="button" className="btn btn-text" onClick={() => { dropFormDraft(ADD_PERSON_DRAFT); p.onBack(); }}>{t('common.back')}</button>
    </main>
  );
}
