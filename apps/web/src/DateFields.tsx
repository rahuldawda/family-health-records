import { useTranslation } from 'react-i18next';
import type { DateOfBirthInput } from '@fhr/core';
import type { useMissing } from './missing.tsx';

/** The date of birth as three numeric text boxes in one fieldset (never the native date input): Day, Month, Year. `prefix` gives the test ids (`about-day`). */
export function DateFields({ prefix, value, onChange, invalid, errorId, missing }: {
  prefix: string; value: DateOfBirthInput; onChange: (v: DateOfBirthInput) => void; invalid: (f: 'day' | 'month' | 'year') => boolean; errorId: string;
  /** The form's rule for what is missing: its words stand under the three boxes. */
  missing?: ReturnType<typeof useMissing>;
}) {
  const { t } = useTranslation();
  const box = (f: 'day' | 'month' | 'year', len: number, label: string) => (
    <div className={`date-part date-${f}`}>
      <label className="field-label" htmlFor={`${prefix}-${f}-input`}>{label}</label>
      <input
        id={`${prefix}-${f}-input`} data-testid={`${prefix}-${f}`} className="field" type="text" inputMode="numeric" maxLength={len} autoComplete="off"
        value={value[f]} aria-invalid={invalid(f) ? true : undefined} aria-describedby={invalid(f) ? errorId : missing?.by(`[id=${prefix}-${f}-input]`)}
        onChange={(e) => onChange({ ...value, [f]: e.target.value.replace(/\D/g, '') })}
      />
    </div>
  );
  return (
    <fieldset className="date-set">
      <legend className="field-label">{t('family.about.dob')}</legend>
      <p className="note date-hint">{t('family.about.hint')}</p>
      <div className="date-row">{box('day', 2, t('family.about.day'))}{box('month', 2, t('family.about.month'))}{box('year', 4, t('family.about.year'))}</div>
      {missing?.at(`[id=${prefix}-day-input]`, `[id=${prefix}-month-input]`, `[id=${prefix}-year-input]`)}
    </fieldset>
  );
}
