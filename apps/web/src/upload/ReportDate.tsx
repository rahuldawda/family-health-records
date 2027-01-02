import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { DateText, DateIssue } from '@fhr/core';
import { useSteady } from '../home/steady.ts';

/** The error line of a date: the shared FS-1 words (`family.dob.*`), plus the one string of this screen for a future date. */
export function useDateError() {
  const { t } = useTranslation();
  return (e: DateIssue): string => {
    switch (e) {
      case 'day': return t('family.dob.day');
      case 'month': return t('family.dob.month');
      case 'year': return t('family.dob.year');
      case 'not_a_date': return t('family.dob.notADate');
      default: return t('upload.date.future');
    }
  };
}

/** The date of the report as three numeric text boxes in one fieldset (never the native date input), as FS-1. Ids: `upload-date-day`, `-month`, `-year`; the error line is `upload-date-error`. */
export function ReportDate({ value, onChange, onBlur, issue, suggestedId, suggested, hideLegend, showError = true, readOnly, describedBy, helpId }: {
  value: DateText; onChange: (v: DateText) => void; onBlur?: () => void; issue: DateIssue | null; /** The id of the "Suggested" word to tie to the fieldset, when it is shown. */ suggestedId?: string; /** The "Suggested" word, drawn beside the legend. */ suggested?: ReactNode; /** The legend is only for screen readers (a dialog titled the same). */ hideLegend?: boolean; showError?: boolean; readOnly?: boolean; /** Why the boxes cannot be changed: the id of the sentence. */ describedBy?: string; /** A help line under the fields, read with them. */ helpId?: string;
}) {
  const { t } = useTranslation();
  const message = useDateError();
  const bad = showError && issue !== null;
  // the example is there while the date is empty or wrong; it neither comes nor goes while the person types, so the boxes stay where they are
  const needed = issue !== null || !value.day || !value.month || !value.year;
  const [typing, setTyping] = useState<{ example: boolean } | null>(null);
  // a press on a button below takes the focus from a box: the lines around the boxes come and go only after it, or the button moves away from the press
  const example = useSteady(typing ? typing.example : needed, () => true);
  const shown = useSteady(bad ? issue : null, () => true);
  const field = (f: 'day' | 'month' | 'year'): 'day' | 'month' | 'year' | null => (issue === f ? f : issue === 'not_a_date' && (f === 'day' || f === 'month') ? f : issue === 'future' && f === 'year' ? f : null);
  const box = (f: 'day' | 'month' | 'year', len: number, label: string) => (
    <div className={`date-part date-${f}`}>
      <label className="field-label" htmlFor={`upload-date-${f}-input`}>{label}</label>
      <input
        id={`upload-date-${f}-input`} data-testid={`upload-date-${f}`} className="field" type="text" inputMode="numeric" maxLength={len} autoComplete="off" readOnly={readOnly}
        value={value[f]} aria-invalid={bad && field(f) ? true : undefined} aria-describedby={[bad && field(f) ? 'upload-date-error' : null, describedBy].filter(Boolean).join(' ') || undefined}
        onChange={(e) => onChange({ ...value, [f]: e.target.value.replace(/\D/g, '') })} onBlur={onBlur}
      />
    </div>
  );
  return (
    <fieldset className="date-set" onFocus={() => { if (!typing) setTyping({ example: needed }); }} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setTyping(null); }} aria-describedby={[suggestedId, helpId].filter(Boolean).join(' ') || undefined}>
      <legend className={hideLegend ? 'field-label visually-hidden' : 'field-label'}>{t('upload.date.legend')}</legend>
      {suggested ? <div className="date-suggested">{suggested}</div> : null}
      {example ? <p className="note date-hint" data-testid="upload-date-hint">{t('upload.date.hint')}</p> : null}
      <div className="date-row">{box('day', 2, t('upload.date.day'))}{box('month', 2, t('upload.date.month'))}{box('year', 4, t('upload.date.year'))}</div>
      {shown ? <p id="upload-date-error" className="error-text" data-testid="upload-date-error">{message(shown)}</p> : null}
    </fieldset>
  );
}
