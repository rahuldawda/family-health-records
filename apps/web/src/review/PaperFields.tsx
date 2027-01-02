// STORY-127: the fields of a row: "Keep the name on the paper" or "Choose a test from the list", and the value, unit and range as the paper prints them. One set for every form of the review. It holds nothing:
// what is typed is the caller's (core, row-form.ts), and choosing another test empties no field.
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { OWN_NAME_MAX, OWN_RANGE_MAX, OWN_UNIT_MAX, REVIEW_CONFIG, cleanTyped, markerName, testOptions, unitChoices, type FieldIssues, type PaperForm } from '@fhr/core';
import './check-all.css';

/** One labelled field with its error. */
export function TextField(p: { id: string; label: string; value: string; max: number; error?: string | null; line?: string; onChange: (typed: string) => void }) {
  const about = [p.error ? `${p.id}-error` : '', p.line ? `${p.id}-line` : ''].filter(Boolean).join(' ') || undefined;
  return (
    <div className="paper-field">
      <label className="field-label" htmlFor={p.id}>{p.label}</label>
      <input id={p.id} data-testid={p.id} className="field" type="text" autoComplete="off" spellCheck={false} maxLength={p.max} value={p.value} aria-invalid={p.error ? true : undefined} aria-describedby={about} onChange={(e) => p.onChange(cleanTyped(e.target.value))} />
      {p.error ? <p className="error-text" role="alert" id={`${p.id}-error`} data-testid={`${p.id}-error`}>{p.error}</p> : null}
      {p.line ? <p className="note" id={`${p.id}-line`}>{p.line}</p> : null}
    </div>
  );
}

export interface TestChoice { key: string; name: string; note?: string }
/** The search field of a test, with its list below. The typed words are the field's own; `onPick` gets the key of the row. */
export function TestSearch(p: { id: string; label: string; value: string; options: readonly TestChoice[]; error?: string | null; /** Said when no test of the list fits what is typed. */ none?: ReactNode; /** Said under the field while the list is not open. */ line?: string; onType: (typed: string) => void; onPick: (key: string) => void }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const { options } = p;
  const typed = p.value.trim() !== '';
  const on = open ? options[active] : undefined;
  const pick = (o: TestChoice) => { setOpen(false); p.onPick(o.key); };
  const key = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((i) => Math.min(options.length - 1, open ? i + 1 : 0)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(0, i - 1)); }
    else if (e.key === 'Enter' && on) { e.preventDefault(); pick(on); }
    else if (e.key === 'Escape' && open) { e.preventDefault(); e.stopPropagation(); setOpen(false); }
  };
  return (
    <div className="paper-field">
      <label className="field-label" htmlFor={p.id}>{p.label}</label>
      <input id={p.id} data-testid={p.id} className="field" type="text" role="combobox" aria-expanded={open && options.length > 0} aria-controls={`${p.id}-list`} aria-autocomplete="list" aria-activedescendant={on ? `${p.id}-option-${on.key}` : undefined} maxLength={OWN_NAME_MAX}
        autoComplete="off" spellCheck={false} value={p.value} onKeyDown={key} aria-invalid={p.error ? true : undefined} aria-describedby={p.error ? `${p.id}-error` : undefined}
        onBlur={() => setOpen(false)} onChange={(e) => { setOpen(true); setActive(0); p.onType(cleanTyped(e.target.value)); }} />
      {open && typed && options.length > 0 ? (
        <ul id={`${p.id}-list`} role="listbox" className="review-listbox" aria-label={p.label}>
          {options.map((o, i) => (
            <li key={o.key} id={`${p.id}-option-${o.key}`} role="option" aria-selected={i === active} data-testid={`${p.id}-option-${o.key}`} className={i === active ? 'review-option review-option--on' : 'review-option'} onMouseDown={(e) => { e.preventDefault(); pick(o); }}>{o.name}{o.note ? <span className="note">{` ${o.note}`}</span> : null}</li>
          ))}
        </ul>
      ) : null}
      {typed && options.length === 0 ? p.none : null}
      {typed && p.line && (!open || options.length === 0) ? <p className="note" role="status" data-testid={`${p.id}-line`}>{p.line}</p> : null}
      {p.error ? <p className="error-text" role="alert" id={`${p.id}-error`} data-testid={`${p.id}-error`}>{p.error}</p> : null}
    </div>
  );
}

const listOptions = (query: string): TestChoice[] => testOptions(query).map((o) => ({ key: o.code, name: o.name }));

/** The words under each field that needs something; one literal key each. */
export function useFieldWords(f: PaperForm, issues: FieldIssues): { name: string | null; test: string | null; value: string | null; unit: string | null; range: string | null } {
  const { t } = useTranslation();
  return {
    name: issues.name ? t('checkAll.form.nameMissing') : null,
    test: issues.test ? t('review.change.test') : null,
    value: issues.value ? t('checkAll.form.valueMissing') : null,
    unit: issues.unit === 'fit' && f.markerCode && f.unit.trim() === '' ? t('changes.chooseUnit') : issues.unit === 'fit' && f.markerCode ? t('review.change.unitMismatch', { test: markerName(f.markerCode) }) : issues.unit ? t('checkAll.form.unitCheck') : null,
    range: issues.range ? t('checkAll.form.rangeCheck') : null,
  };
}

/** Value, unit and report range. The unit is free text for an own test and a choice for a listed one; what the paper prints stays in the choice when the test does not take it. */
export function ReadingFields({ id, form, issues, set }: { id: string; form: PaperForm; issues: FieldIssues; set: (p: Partial<PaperForm>) => void }) {
  const { t } = useTranslation();
  const words = useFieldWords(form, issues);
  const { units, chosen } = unitChoices(form);
  return (
    <div className="paper-reading">
      <TextField id={`${id}-value`} label={t('review.change.value')} value={form.value} max={REVIEW_CONFIG.maxValueChars} error={words.value} onChange={(value) => set({ value })} />
      {form.use === 'own' || form.markerCode === null ? <TextField id={`${id}-unit`} label={t('review.change.unit')} value={form.unit} max={OWN_UNIT_MAX} error={words.unit} onChange={(unit) => set({ unit })} /> : (
        <div className="paper-field">
          <label className="field-label" htmlFor={`${id}-unit`}>{t('review.change.unit')}</label>
          <select id={`${id}-unit`} data-testid={`${id}-unit`} className="field" value={chosen} aria-invalid={words.unit ? true : undefined} aria-describedby={words.unit ? `${id}-unit-error` : undefined} onChange={(e) => set({ unit: e.target.value })}>
            {chosen === '' && !units.includes('') ? <option value="" disabled aria-label={t('changes.chooseUnit')} /> : null}
            {units.map((u) => <option key={u} value={u}>{u}</option>)}
          </select>
          {words.unit ? <p className="error-text" role="alert" id={`${id}-unit-error`} data-testid={`${id}-unit-error`}>{words.unit}</p> : null}
        </div>
      )}
      <TextField id={`${id}-range`} label={t('trends.table.range')} value={form.range} max={OWN_RANGE_MAX} error={words.range} onChange={(range) => set({ range })} />
    </div>
  );
}

/** The whole form of a row. `personName`: whose next report will know the name. */
export function PaperFields({ id, title, form, issues, personName, askSample, set }: { id: string; title: string; /** The paper does not say which sample it is, and neither does the name yet. */ askSample: boolean; form: PaperForm; issues: FieldIssues; personName: string; set: (p: Partial<PaperForm>) => void }) {
  const { t } = useTranslation();
  const words = useFieldWords(form, issues);
  const [query, setQuery] = useState(form.markerCode ? markerName(form.markerCode) : '');
  const box = useRef<HTMLDivElement>(null);
  // the first field that needs something takes the focus
  useEffect(() => { if (Object.keys(issues).length > 0) box.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(); }, [issues]);
  const own = form.use === 'own';
  return (
    <div ref={box} className="paper-form">
      <fieldset className="paper-choice">
        <legend className="visually-hidden">{title}</legend>
        <label className="paper-radio"><input type="radio" autoComplete="off" name={`${id}-use`} data-testid={`${id}-keep`} checked={own} onChange={() => set({ use: 'own' })} /><span>{t('checkAll.form.keep')}</span></label>
        {own ? <TextField id={`${id}-name`} label={t('checkAll.form.name')} value={form.name} max={OWN_NAME_MAX} error={words.name} line={t('checkAll.form.keepLine', { name: personName })} onChange={(name) => set({ name })} /> : null}
        {askSample ? <p className="note" data-testid={`${id}-sample`}>{t('checkAll.askSample')}</p> : null}
        <label className="paper-radio"><input type="radio" autoComplete="off" name={`${id}-use`} data-testid={`${id}-choose`} checked={!own} onChange={() => set({ use: 'listed' })} /><span>{t('checkAll.form.choose')}</span></label>
        {own ? null : <TestSearch id={`${id}-test`} label={t('review.unread.test')} value={query} options={listOptions(query)} error={words.test} none={<p role="status" className="note">{t('review.unread.noMatch')}</p>}
            onType={(q) => { setQuery(q); set({ markerCode: null }); }} onPick={(code) => { setQuery(markerName(code)); set({ markerCode: code }); }} />}
      </fieldset>
      <ReadingFields id={id} form={form} issues={issues} set={set} />
    </div>
  );
}
