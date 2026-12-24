import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { allowedUnits, cleanTyped, hasSign, signChoices, splitSign, ungrouped, parseUnit, validateChange, type ReviewState, type ReviewStore, type ReviewValue, type ValueSign } from '@fhr/core';
import { signId, signWord } from '../corrections/words.ts';
import { SaveNotices } from './Notices.tsx';
import { testName } from './words.ts';

/** VR-3 Change this value: type what is printed, choose the unit the dictionary allows for the test. Saved at once as `confirmed` (never held, no range fields). A modal dialog; the typed text is kept while offline or after a failed save. */
export function ChangeValue(p: { state: ReviewState; store: ReviewStore; value: ReviewValue; online: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const units = allowedUnits(p.value.markerCode);
  // the sign and the number are two fields (OD-037): the number field never holds the sign
  const stored = p.value.valueOriginal ?? '';
  const [value, setValue] = useState(() => splitSign(stored).number);
  const [sign, setSign] = useState<ValueSign>(() => splitSign(stored).sign);
  const [unit, setUnit] = useState((p.value.unitOriginal ? parseUnit(p.value.unitOriginal, p.value.markerCode ?? '') : null) ?? units[0] ?? '');
  const [error, setError] = useState<'number' | 'numberOnly' | 'unit' | null>(null);
  const name = testName(p.value);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (!d.open) d.showModal();
    input.current?.focus();
    return () => { if (d.open) d.close(); document.querySelector<HTMLElement>('[data-testid="review-no"]')?.focus({ preventScroll: true }); };
  }, []);
  const save = async () => {
    if (hasSign(value)) { setError('numberOnly'); return; }
    const check = validateChange({ markerCode: p.value.markerCode, value: ungrouped(value), unit });
    if (!check.ok) { setError(check.messageKey === 'review.change.number' ? 'number' : 'unit'); return; }
    setError(null);
    const ok = await p.store.change({ value, sign, unit: check.unit });
    if (ok) p.onClose();
  };
  // Tab stays inside the sheet: from the last control it goes to the first, and back
  const trap = (e: KeyboardEvent<HTMLDialogElement>) => {
    if (e.key !== 'Tab') return;
    const list = [...e.currentTarget.querySelectorAll<HTMLElement>('input, select, button')];
    const first = list[0]; const last = list[list.length - 1];
    if (!first || !last) return;
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };
  const fieldError = error === 'number' || error === 'numberOnly' || p.state.problem === 'field';
  return (
    <dialog ref={ref} className="dialog-native review-dialog" data-testid="review-change" aria-modal="true" aria-labelledby="review-change-title" onCancel={(e) => { e.preventDefault(); p.onClose(); }} onKeyDown={trap}>
      <h2 id="review-change-title" data-testid="review-change-title">{t('review.change.title')}</h2>
      <p data-testid="review-change-test">{name}</p>
      <label className="field-label" htmlFor="review-change-value">{t('review.change.value')}</label>
      <input ref={input} id="review-change-value" data-testid="review-change-value" className="field" type="text" inputMode="decimal" autoComplete="off" spellCheck={false} value={value}
        aria-describedby={fieldError ? 'review-change-hint review-change-value-error' : 'review-change-hint'} aria-invalid={fieldError || undefined}
        onChange={(e) => { setValue(cleanTyped(e.target.value)); setError(null); }} />
      <p className="note" id="review-change-hint" data-testid="review-change-hint">{t('review.change.hint')}</p>
      {fieldError ? <p className="error-text" role="alert" id="review-change-value-error" data-testid="review-change-value-error">{error === 'numberOnly' ? t('changes.numberOnly') : t('review.change.number')}</p> : null}
      <label className="field-label" htmlFor="review-change-sign">{t('changes.sign.label')}</label>
      <select id="review-change-sign" data-testid="review-change-sign" className="field" value={sign} onChange={(e) => { setSign(e.target.value as ValueSign); setError(null); }}>
        {signChoices(stored).map((s) => <option key={s} value={s} data-testid={`review-change-sign-${signId(s)}`}>{signWord(t, s)}</option>)}
      </select>
      <label className="field-label" htmlFor="review-change-unit">{t('review.change.unit')}</label>
      <select id="review-change-unit" data-testid="review-change-unit" className="field" value={unit} onChange={(e) => { setUnit(e.target.value); setError(null); }}>
        {units.map((u) => <option key={u} value={u} data-testid={`review-change-unit-${u}`}>{u}</option>)}
      </select>
      {error === 'unit' ? <p className="error-text" role="alert" data-testid="review-change-unit-error">{t('review.change.unitMismatch', { test: name })}</p> : null}
      <SaveNotices state={p.state} store={p.store} online={p.online} inDialog />
      <button type="button" className="btn btn-primary" data-testid="review-change-save" aria-disabled={!p.online || p.state.saving || undefined} onClick={() => { if (p.online && !p.state.saving) void save(); }}>{t('review.change.save')}</button>
      <button type="button" className="btn btn-text" data-testid="review-change-cancel" onClick={p.onClose}>{t('common.cancel')}</button>
    </dialog>
  );
}
