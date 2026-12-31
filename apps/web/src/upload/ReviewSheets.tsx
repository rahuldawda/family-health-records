import { useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Sheet } from './Sheet.tsx';
import { ReportDate } from './ReportDate.tsx';
import { dateIssue, type DateText } from '@fhr/core';
import type { UploadPerson } from './UploadPerson.tsx';

/** The nine types, in the order of the core list (STORY-008 AC1). */
export type TypeKey = 'lab_report' | 'prescription' | 'imaging_report' | 'discharge_summary' | 'consultation_note' | 'vaccination' | 'bill' | 'insurance_policy' | 'other';

/** The word of a type. Written with literal keys so the key checker sees each one. */
export function useTypeWord() {
  const { t } = useTranslation();
  return (k: string | null): string => {
    switch (k) {
      case 'lab_report': return t('upload.type.lab_report');
      case 'prescription': return t('upload.type.prescription');
      case 'imaging_report': return t('upload.type.imaging_report');
      case 'discharge_summary': return t('upload.type.discharge_summary');
      case 'consultation_note': return t('upload.type.consultation_note');
      case 'vaccination': return t('upload.type.vaccination');
      case 'bill': return t('upload.type.bill');
      case 'insurance_policy': return t('upload.type.insurance_policy');
      case 'other': return t('upload.type.other');
      default: return t('upload.type.choose');
    }
  };
}

/** Rows are buttons with a checked state, not native radios: Enter, Space or a tap chooses and closes; an arrow key only moves focus. */
/** A small picture for each type, decorative (hidden from screen readers; the word stays). Literal keys for the key checker. */
export function useTypeIcon() {
  const { t } = useTranslation();
  return (k: string): string => {
    switch (k) {
      case 'lab_report': return t('upload.typeIcon.lab_report');
      case 'prescription': return t('upload.typeIcon.prescription');
      case 'imaging_report': return t('upload.typeIcon.imaging_report');
      case 'discharge_summary': return t('upload.typeIcon.discharge_summary');
      case 'consultation_note': return t('upload.typeIcon.consultation_note');
      case 'vaccination': return t('upload.typeIcon.vaccination');
      case 'bill': return t('upload.typeIcon.bill');
      case 'insurance_policy': return t('upload.typeIcon.insurance_policy');
      default: return t('upload.typeIcon.other');
    }
  };
}

export function TypeRows({ types, chosen, onPick, icons, off, describedBy }: { types: readonly string[]; chosen: string | null; onPick: (k: string) => void; /** Calm: each row shows its picture beside the word. */ icons?: boolean; /** Shown and focusable, but the choice cannot be changed. */ off?: boolean; describedBy?: string }) {
  const word = useTypeWord();
  const icon = useTypeIcon();
  const { t } = useTranslation();
  const move = (e: KeyboardEvent<HTMLButtonElement>, d: number) => {
    const rows = [...(e.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('button[role="radio"]') ?? [])];
    const i = rows.indexOf(e.currentTarget);
    rows[(i + d + rows.length) % rows.length]?.focus();
  };
  return (
    <div role="radiogroup" aria-label={t('upload.type.label')} className="upload-type-rows">
      {types.map((k) => (
        <button
          key={k} type="button" role="radio" aria-checked={chosen === k} tabIndex={chosen === k || (chosen === null && k === types[0]) ? 0 : -1} data-testid={`upload-type-option-${k}`} className={chosen === k ? 'upload-row upload-row--on' : 'upload-row'} aria-disabled={off || undefined} aria-describedby={describedBy} onClick={() => { if (!off) onPick(k); }}
          onKeyDown={(e) => { if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); move(e, 1); } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); move(e, -1); } }}
        >
          <span className={chosen === k ? 'upload-radio upload-radio--on' : 'upload-radio'} aria-hidden="true" />
          {icons ? <span className="upload-type-icon" aria-hidden="true">{icon(k)}</span> : null}
          <strong>{word(k)}</strong>
        </button>
      ))}
    </div>
  );
}

export function TypeSheet({ types, chosen, onPick, onClose }: { types: readonly string[]; chosen: string | null; onPick: (k: string) => void; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <Sheet testId="upload-type-sheet" labelledBy="upload-type-sheet-title" onClose={onClose} returnTo="upload-type-change" firstFocus={chosen ? `upload-type-option-${chosen}` : undefined}>
      <h2 id="upload-type-sheet-title">{t('upload.type.sheetTitle')}</h2>
      <TypeRows types={types} chosen={chosen} onPick={onPick} />
      <button type="button" className="btn btn-text upload-text-button" data-testid="upload-type-close" onClick={onClose}>{t('upload.type.close')}</button>
    </Sheet>
  );
}

/** "Who is this for?" in a sheet: the UP-2 list (`upload-person-<id>`) and `upload-continue`. Only the people the user may add for are choosable; the others are listed disabled. */
export function PeopleSheet({ people, onlyId, current, onPick, onClose, skipReturn, returnTo }: { people: UploadPerson[]; onlyId: string | null; current: string; onPick: (id: string) => void; onClose: () => void; skipReturn: () => boolean; returnTo: string }) {
  const { t } = useTranslation();
  const [sel, setSel] = useState<string>(current);
  const limited = onlyId !== null;
  return (
    <Sheet testId="upload-person-sheet" labelledBy="upload-person-sheet-title" onClose={onClose} returnTo={returnTo} skipReturn={skipReturn}>
      <h2 id="upload-person-sheet-title">{t('upload.personTitle')}</h2>
      <div className="upload-people" role="radiogroup" aria-labelledby="upload-person-sheet-title">
        {people.map((x) => {
          const off = x.waiting === true || (limited && x.id !== onlyId);
          return (
            <div key={x.id}>
              <label className="upload-person">
                <input type="radio" name="upload-person-sheet" data-testid={`upload-person-${x.id}`} checked={sel === x.id} disabled={off} aria-disabled={off ? true : undefined} onChange={() => setSel(x.id)} />
                <span className="upload-person-text"><strong>{x.name}{x.isYou ? <> {t('family.list.you')}</> : null}</strong>{x.waiting ? <span className="note">{t('upload.personNeedsConsent')}</span> : null}</span>
              </label>
            </div>
          );
        })}
      </div>
      {limited ? <p className="note">{t('upload.personOnlyYou')}</p> : null}
      <button type="button" className="btn btn-primary upload-save" data-testid="upload-continue" onClick={() => onPick(sel)}>{t('upload.personContinue')}</button>
      <button type="button" className="btn btn-text upload-text-button" data-testid="upload-people-close" onClick={onClose}>{t('upload.cancel')}</button>
    </Sheet>
  );
}

/** Calm: the three-box date in a dialog titled "Date of report", with Done and Cancel; Escape closes it. Done with a bad date keeps it open and says why. */
export function CalmDateSheet({ from, value, today, onDone, onClose }: { from: string; value: DateText; today: string; onDone: (v: DateText) => void; onClose: () => void }) {
  const { t } = useTranslation();
  const [v, setV] = useState<DateText>(value);
  const [tried, setTried] = useState(false);
  const issue = dateIssue(v, today);
  return (
    <Sheet testId="upload-date-sheet" labelledBy="upload-date-sheet-title" onClose={onClose} returnTo={from} firstFocus="upload-date-day">
      <h2 id="upload-date-sheet-title">{t('upload.date.legend')}</h2>
      <ReportDate hideLegend value={v} onChange={setV} issue={issue} showError={tried} onBlur={() => setTried(true)} />
      <button type="button" className="btn btn-primary upload-save upload-save--calm" data-testid="upload-date-save" onClick={() => { if (issue) { setTried(true); return; } onDone(v); }}>{t('upload.date.done')}</button>
      <button type="button" className="btn btn-text upload-text-button upload-text-button--calm" data-testid="upload-date-cancel" onClick={onClose}>{t('upload.date.cancel')}</button>
    </Sheet>
  );
}
