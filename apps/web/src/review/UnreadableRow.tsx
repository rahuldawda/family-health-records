import { useMemo, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { allowedUnits, cleanTyped, hasSign, signChoices, splitSign, ungrouped, markerDictionary, validateChange, type ReviewState, type ReviewStore, type ReviewValue, type ValueSign } from '@fhr/core';
import { dropFormDraft, useFormDraft } from '../form-drafts.ts';
import { signId, signWord } from '../corrections/words.ts';
import { ValueFrame } from './Frame.tsx';
import { SaveNotices, Snack } from './Notices.tsx';
import { MoreMenu } from './parts.tsx';
import type { Pictures } from './pictures.ts';

interface Option { code: string; name: string; hay: string }
const OPTIONS: Option[] = markerDictionary.entries.map((e) => {
  const syn = [...((e as { synonyms?: string[] }).synonyms ?? []), ...((e as { abbreviations?: string[] }).abbreviations ?? [])];
  return { code: e.code, name: e.name, hay: [e.name, ...syn].join(' ').toLowerCase() };
});

/** VR-4 Unreadable row: the person types the test, value and unit from the picture; saved `confirmed` with the chosen test. Same states as VR-2; "Not a test result" is in More. */
export function UnreadableRow(p: {
  state: ReviewState; store: ReviewStore; pictures: Pictures; value: ReviewValue; docDate: string | null; personName: string | null; forName: string;
  canAnswer: boolean; online: boolean; wide: boolean; calm: boolean; footer: ReactNode; onBack: () => void;
}) {
  const { t } = useTranslation();
  const [, setPic] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  // the sign and the number are two fields (OD-037): the number field never holds the sign
  const stored = p.value.valueOriginal ?? '';
  // kept while another page is open, until it is saved or is no test result (form-drafts.ts)
  const draft = `unreadable:${p.value.id}`;
  const [{ query, chosen, value, sign, unit }, set] = useFormDraft<{ query: string; chosen: Option | null; value: string; sign: ValueSign; unit: string }>(draft, () => ({ query: '', chosen: null, value: splitSign(stored).number, sign: splitSign(stored).sign, unit: '' }));
  const [error, setError] = useState<'number' | 'numberOnly' | 'unit' | 'test' | null>(null);
  const q = query.trim().toLowerCase();
  const matches = useMemo(() => (q === '' ? [] : OPTIONS.filter((o) => o.hay.includes(q)).slice(0, 30)), [q]);
  const units = allowedUnits(chosen?.code);
  const refused = p.state.problem === 'refused';
  const may = p.canAnswer && !refused;
  const blocked = !p.online || p.state.saving;
  const choose = (o: Option) => { set({ chosen: o, query: o.name, unit: allowedUnits(o.code)[0] ?? '' }); setOpen(false); setError(null); };
  const key = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((i) => Math.min(matches.length - 1, i + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(0, i - 1)); }
    else if (e.key === 'Enter' && open && matches[active]) { e.preventDefault(); choose(matches[active]); }
    else if (e.key === 'Escape' && open) { e.preventDefault(); e.stopPropagation(); setOpen(false); }
  };
  const save = async () => {
    if (hasSign(value)) { setError('numberOnly'); return; }
    const check = validateChange({ markerCode: chosen?.code ?? null, value: ungrouped(value), unit });
    if (!check.ok) { setError(check.messageKey === 'review.change.number' ? 'number' : check.messageKey === 'review.change.test' ? 'test' : 'unit'); return; }
    setError(null);
    if (await p.store.change({ value, sign, unit: check.unit, markerCode: chosen?.code })) dropFormDraft(draft);
  };
  const fieldError = error === 'number' || error === 'numberOnly' || p.state.problem === 'field';
  return (
    <>
      <ValueFrame {...p} titleKey="unreadable" title={t('review.unread.title')} backId="review-check-back" titleId="unreadable-title" onPicture={setPic}>
        <p data-testid="unreadable-line">{t('review.unread.line')}</p>
        <Snack state={p.state} store={p.store} reserve />
        {may ? (
          <>
            <label className="field-label" htmlFor="unreadable-test">{t('review.unread.test')}</label>
            <input id="unreadable-test" data-testid="unreadable-test" className="field" type="text" role="combobox" aria-expanded={open && matches.length > 0} aria-controls="unreadable-test-list" aria-autocomplete="list" aria-activedescendant={open && matches[active] ? `unreadable-test-option-${matches[active].code}` : undefined}
              autoComplete="off" spellCheck={false} value={query} onKeyDown={key} aria-invalid={error === 'test' || undefined}
              onChange={(e) => { set({ query: cleanTyped(e.target.value), chosen: null }); setOpen(true); setActive(0); setError(null); }} />
            {open && q !== '' ? (
              <ul id="unreadable-test-list" role="listbox" className="review-listbox" aria-label={t('review.unread.test')}>
                {matches.length === 0 ? <li role="presentation" className="note">{t('review.unread.noMatch')}</li> : matches.map((o, i) => (
                  <li key={o.code} id={`unreadable-test-option-${o.code}`} role="option" aria-selected={i === active} data-testid={`unreadable-test-option-${o.code}`} className={i === active ? 'review-option review-option--on' : 'review-option'} onMouseDown={(e) => { e.preventDefault(); choose(o); }}>{o.name}</li>
                ))}
              </ul>
            ) : null}
            {error === 'test' ? <p className="error-text" role="alert">{t('review.change.test')}</p> : null}
            <label className="field-label" htmlFor="unreadable-value">{t('review.change.value')}</label>
            <input id="unreadable-value" data-testid="unreadable-value" className="field" type="text" inputMode="decimal" autoComplete="off" spellCheck={false} value={value} aria-invalid={fieldError || undefined}
              onChange={(e) => { set({ value: cleanTyped(e.target.value) }); setError(null); }} />
            {fieldError ? <p className="error-text" role="alert" data-testid="unreadable-value-error">{error === 'numberOnly' ? t('changes.numberOnly') : t('review.change.number')}</p> : null}
            <label className="field-label" htmlFor="unreadable-sign">{t('changes.sign.label')}</label>
      <select id="unreadable-sign" data-testid="unreadable-sign" className="field" value={sign} onChange={(e) => { set({ sign: e.target.value as ValueSign }); setError(null); }}>
        {signChoices(stored).map((s) => <option key={s} value={s} data-testid={`unreadable-sign-${signId(s)}`}>{signWord(t, s)}</option>)}
      </select>
      <label className="field-label" htmlFor="unreadable-unit">{t('review.change.unit')}</label>
            <select id="unreadable-unit" data-testid="unreadable-unit" className="field" value={unit} onChange={(e) => { set({ unit: e.target.value }); setError(null); }}>
              {units.map((u) => <option key={u} value={u}>{u}</option>)}
            </select>
            {error === 'unit' ? <p className="error-text" role="alert" data-testid="unreadable-unit-error">{t('review.change.unitMismatch', { test: chosen?.name ?? '' })}</p> : null}
            <button type="button" className="btn btn-primary" data-testid="unreadable-save" aria-disabled={blocked || undefined} onClick={() => { if (!blocked) void save(); }}>{t('review.unread.save')}</button>
          </>
        ) : <div className="review-readonly-row"><span aria-hidden="true">{t('common.iconInfo')}</span><p className="note review-readonly" data-testid="review-readonly">{t('review.onlyThese', { name: p.forName })}</p></div>}
        {/* straight under "Save", before "Skip" and "More" (design section 159) */}
        <SaveNotices state={p.state} store={p.store} online={p.online || !may} />
        {may ? (
            <div className="review-actions">
              <button type="button" className="btn btn-outlined" data-testid="unreadable-skip" onClick={() => p.store.skip()}>{t('review.unread.skip')}</button>
              <MoreMenu buttonId="unreadable-more" disabled={blocked} onNotResult={() => { dropFormDraft(draft); p.store.answer('notResult'); }} />
            </div>
        ) : null}
      </ValueFrame>
    </>
  );
}
