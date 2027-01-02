import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import { useTranslation } from 'react-i18next';
import {
  OWN_NAME_MAX, REASON_CODES, REASON_COUNT_FROM, REASON_MAX, allowedUnits, cleanTyped, afterCorrection, createCorrection, isTextResult, keepSign, wordForm, markerName, shownStatus, reasonLength, testOptions,
  type CorrectionState, type CorrectionStore, type CorrectionValue, type FieldIssues, type OwnTestFields, type ValueSign,
} from '@fhr/core';
import { DisclaimerFooter } from '../DisclaimerFooter.tsx';
import { RadioRows } from '../RadioRows.tsx';
import { ReadingFields, TextField, useFieldWords } from '../review/PaperFields.tsx';
import { HIDDEN_ID, HiddenLine } from '../review/HiddenLine.tsx';
import { RangeStatus, StatusChip } from '../RangeStatus.tsx';
import { createPictures, type Pictures } from '../review/pictures.ts';
import { reviewApi } from '../review/api.ts';
import { correctionsApi } from './api.ts';
import { Picture } from './Picture.tsx';
import { RemoveLine } from './RemoveLine.tsx';
import { Spoken } from '../Spoken.tsx';
import { keepEscape, stayOpen } from '../stay-open.ts';
import { usePointWords } from '../trends/words.ts';
import { reasonWord, reportOf, saidValue, signId, signWord, testOf, tidy } from './words.ts';
import './corrections.css';

export interface ValueSheetProps {
  valueId: string;
  /** Whose value it is, for the report line. */
  personName: string;
  token: () => Promise<string | null>;
  online: boolean;
  calm: boolean;
  /** The "Corrected" mark is known for this value (from the screen behind). */
  corrected: boolean;
  /** "Back" on the value, Escape. The host takes the sheet away. */
  onClose: () => void;
  /** "Saving..." begins and ends: the host keeps the sheet while it lasts. */
  onSaving: (saving: boolean) => void;
  /** A change was found saved: the screens behind read again. */
  onSaved: (valueId: string) => void;
  /** The server says this account may not change this person's records any more. */
  onRefused: () => void;
}

interface StepProps { state: CorrectionState; store: CorrectionStore; value: CorrectionValue; online: boolean; calm: boolean; personName: string }

const rangeLine = (t: ReturnType<typeof useTranslation>['t'], v: CorrectionValue): string =>
  v.refLow !== null && v.refHigh !== null ? t('review.read.rangeBetween', { low: v.refLow, high: v.refHigh, unit: v.unitOriginal ?? '' }).trim()
    : v.refRangeText ? keepSign(t('review.read.rangeText', { text: v.refRangeText })) : t('status.noRange');

function Title({ id, children }: { id: string; children: string }) {
  return <h2 id="value-sheet-title" data-testid={id} tabIndex={-1} data-sheet-title>{children}</h2>;
}

/** Announced once, with the icon and words of an error or a plain line. Nothing here repeats a value that the screen does not already show. */
function Problem({ state, value }: { state: CorrectionState; value: CorrectionValue }) {
  const { t } = useTranslation();
  const v = saidValue(value.valueOriginal ?? '', value.unitOriginal ?? '', usePointWords());
  const now = { test: testOf(value), ...v.shown };
  const heard = { test: testOf(value), ...v.said };
  // on "Why?" focus stays on "Save" and the words are a live alert; where the step changes they take focus instead, which reads them once
  const props = { role: state.step === 'why' ? 'alert' : undefined, tabIndex: -1, 'data-sheet-message': true };
  switch (state.problem) {
    case 'failed': return <p {...props} className="error-text" data-testid="reason-failed">{t('changes.failed')}</p>;
    case 'unsure': return <p {...props} className="error-text" data-testid="reason-unsure">{t('changes.unsure')}</p>;
    case 'conflict': return <p {...props} className="error-text" data-testid="reason-conflict"><Spoken spoken={v.signed ? tidy(t('changes.conflict', heard)) : null}>{t('changes.conflict', now)}</Spoken></p>;
    case 'earlier': return <p {...props} data-testid="reason-earlier"><Spoken spoken={v.signed ? tidy(t('changes.earlier', heard)) : null}>{t('changes.earlier', now)}</Spoken></p>;
    case 'limit': return <p {...props} className="error-text" data-testid="reason-limit">{t('changes.limit')}</p>;
    case 'refused': return <p {...props} className="error-text" data-testid="reason-refused">{t('changes.refused')}</p>;
    default: return null;
  }
}

export function ValueStep({ state, store, value, online, calm, corrected, personName, picture, rowHidden = false }: StepProps & { corrected: boolean; picture: React.ReactNode; rowHidden?: boolean }) {
  const { t } = useTranslation();
  const size = calm ? 'calm' : 'standard';
  const status = shownStatus({ flag: value.flag, valueOriginal: value.valueOriginal, refLow: value.refLow, refHigh: value.refHigh, refText: value.refRangeText, unit: value.unitOriginal });
  const v = saidValue(value.valueOriginal ?? '', value.unitOriginal ?? '', usePointWords());
  const refused = state.problem === 'refused';
  // Standard keeps the room of the line above the button. In Calm the line takes two lines and the button would leave the screen: there it comes under the button, where only text moves (design-manager, 2 January 2027)
  const line = <HiddenLine id={HIDDEN_ID} hidden={rowHidden} keep={!calm && !value.noReport} />;
  return (
    <>
      <Title id="value-title">{testOf(value)}</Title>
      <p className="note" data-testid="value-report">{t('changes.report', { report: reportOf(t, value), name: personName })}</p>
      {picture}
      <div className="value-read" data-testid="value-read">
        <p><Spoken spoken={v.signed ? v.said.value : null}><span className={calm ? 'review-read-value review-read-value--calm' : 'review-read-value'}>{v.shown.value}</span><span className="review-read-unit">{value.unitOriginal}</span></Spoken></p>
        {v.signed ? <p className="note" data-testid="value-nochart">{t('trends.table.notDrawn')}</p> : null}
        <p>{rangeLine(t, value)}</p>
        <p className="value-chips">
          {status ? <RangeStatus state={status} size={size} testId="value-status" /> : null}
          {value.status === 'auto_accepted' ? <StatusChip kind="unverified" size={size} testId="value-chip" /> : null}
          {value.origin === 'manual' ? <StatusChip kind="typed" size={size} testId="value-chip" /> : null}
          {corrected || state.saved > 0 ? <StatusChip kind="corrected" size={size} testId="value-chip" /> : null}
          {value.noReport ? <StatusChip kind="sourceDeleted" size={size} testId="value-chip" /> : null}
        </p>
      </div>
      {calm && !refused ? null : line}
      <p role="status" className="value-done" data-testid="changes-done" tabIndex={-1} data-sheet-message={state.done || undefined}>{state.done ? t('changes.done') : ''}</p>
      <Problem state={state} value={value} />
      {refused ? null : (
        <>
          <button type="button" className="btn btn-primary" data-testid="value-correct" aria-disabled={online ? undefined : 'true'} onClick={() => { if (online) store.edit(); }}>{t('changes.correctThis')}</button>
          {calm ? line : null}
          {online ? null : <p className="note">{t('changes.offline')}</p>}
          <RemoveLine />
        </>
      )}
    </>
  );
}

export function EditStep({ state, store, value, personName, online, picture }: StepProps & { picture: React.ReactNode }) {
  const { t } = useTranslation();
  const f = state.fields;
  const units = allowedUnits(f.markerCode);
  const test = f.markerCode ? markerName(f.markerCode) : testOf(value);
  const issue = state.fieldIssue;
  const input = useRef<HTMLInputElement>(null);
  // a stored word opens letters; a stored number opens the number pad until a word is asked for
  const storedWord = isTextResult(value.valueOriginal ?? '');
  // while words are typed ("Nil"): no sign, and a unit only where one is printed
  const inWords = wordForm({ markerCode: value.markerCode, value: value.valueOriginal ?? '', unit: value.unitOriginal ?? '' }, f.value);
  const now = saidValue(value.valueOriginal ?? '', value.unitOriginal ?? '', usePointWords());
  const words = issue === 'number' ? t('review.change.number') : issue === 'numberOnly' ? t('changes.numberOnly') : issue === 'nothing' ? t('changes.nothingChanged') : issue === 'test' ? t('review.change.test') : issue === 'word' ? t('changes.wordOnly') : null;
  return (
    <>
      <Title id="correct-title">{t('changes.correctThis')}</Title>
      <p className="note" data-testid="correct-about">{t('changes.about', { test: testOf(value), report: reportOf(t, value), name: personName })}</p>
      {value.noReport ? null : picture}
      <p data-testid="correct-now"><Spoken spoken={now.signed ? tidy(t('changes.appHas', now.said)) : null}>{t('changes.appHas', now.shown)}</Spoken><br />{rangeLine(t, value)}</p>
      <Problem state={state} value={value} />
      <label className="field-label" htmlFor="correct-field">{t('changes.field')}</label>
      <input id="correct-field" data-testid="correct-field" className="field" type="text" ref={input} inputMode={storedWord || f.words ? 'text' : 'decimal'} autoComplete="off" spellCheck={false} value={f.value}
        aria-invalid={words ? true : undefined} aria-describedby={words ? 'correct-field-error' : undefined} onChange={(e) => store.setValue(cleanTyped(e.target.value))} />
      {words ? <p role="alert" id="correct-field-error" data-sheet-message className="error-text" data-testid="correct-field-error">{words}</p> : null}
      {storedWord || f.words ? null : (
        // drawn with the new keyboard before the field takes the focus again, within the press, so that the keyboard opens
        <button type="button" className="btn btn-text correct-word" data-testid="correct-word" onClick={() => { flushSync(() => store.typeWords()); input.current?.focus(); }}>{t('changes.typeWord')}</button>
      )}
      {inWords ? null : (
        <>
          <label className="field-label" htmlFor="correct-sign">{t('changes.sign.label')}</label>
          <select id="correct-sign" data-testid="correct-sign" className="field" value={f.sign ?? ''} onChange={(e) => store.setSign(e.target.value as ValueSign)}>
            {state.signs.map((s) => <option key={s} value={s} data-testid={`correct-sign-${signId(s)}`}>{signWord(t, s)}</option>)}
          </select>
        </>
      )}
      {inWords && !value.unitOriginal ? null : (
        <>
          <label className="field-label" htmlFor="correct-unit">{t('changes.unit')}</label>
      <select id="correct-unit" data-testid="correct-unit" className="field" value={f.unit ?? '\u0000'} aria-invalid={issue === 'unit' ? true : undefined} aria-describedby={issue === 'unit' ? 'correct-unit-error' : undefined}
        onChange={(e) => store.setUnit(e.target.value)}>
        {f.unit === null ? <option value={'\u0000'} disabled>{t('changes.chooseUnit')}</option> : null}
        {units.map((u) => <option key={u} value={u}>{u}</option>)}
      </select>
      {issue === 'unit' ? <p role="alert" id="correct-unit-error" className="error-text" data-testid="correct-unit-error">{t('review.change.unitMismatch', { test })}</p> : null}
        </>
      )}
      <span className="field-label" id="correct-test-label">{t('changes.test')}</span>
      <button type="button" className="btn btn-outlined" data-testid="correct-test" aria-describedby="correct-test-label" onClick={() => store.openTests()}>{test}</button>
      <p className="note" data-testid="correct-range-note">{t('changes.rangeNote')}</p>
      <button type="button" className="btn btn-primary" data-testid="correct-next" aria-disabled={online ? undefined : 'true'} onClick={() => { if (online) store.next(); }}>{t('changes.next')}</button>
      {online ? null : <p className="note">{t('changes.offline')}</p>}
      <button type="button" className="btn btn-text" data-testid="correct-cancel" onClick={() => store.back()}>{t('common.cancel')}</button>
    </>
  );
}

const NO_ISSUES: FieldIssues = {};
/** STORY-127: the same step for a test that is not in the list: its name, value, unit and range as the paper prints them. */
export function OwnEditStep({ state, store, value, personName, online, picture, own }: StepProps & { picture: React.ReactNode; own: OwnTestFields }) {
  const { t } = useTranslation();
  const { nothing, ...issues } = state.ownIssues ?? {};
  const form = { use: 'own' as const, markerCode: null, ...own };
  const words = useFieldWords(form, Object.keys(issues).length > 0 ? issues : NO_ISSUES);
  const now = saidValue(value.valueOriginal ?? '', value.unitOriginal ?? '', usePointWords());
  return (
    <>
      <Title id="correct-title">{t('changes.correctThis')}</Title>
      <p className="note" data-testid="correct-about">{t('changes.about', { test: testOf(value), report: reportOf(t, value), name: personName })}</p>
      {value.noReport ? null : picture}
      <p data-testid="correct-now"><Spoken spoken={now.signed ? tidy(t('changes.appHas', now.said)) : null}>{t('changes.appHas', now.shown)}</Spoken><br />{rangeLine(t, value)}</p>
      <Problem state={state} value={value} />
      {nothing ? <p role="alert" data-sheet-message className="error-text" data-testid="correct-own-nothing">{t('changes.nothingChanged')}</p> : null}
      <TextField id="correct-own-name" label={t('checkAll.form.name')} value={own.name} max={OWN_NAME_MAX} error={words.name} onChange={(name) => store.setOwn({ name })} />
      <ReadingFields id="correct-own" form={form} issues={issues} set={({ value: typed, unit, range }) => store.setOwn({ ...(typed === undefined ? {} : { value: typed }), ...(unit === undefined ? {} : { unit }), ...(range === undefined ? {} : { range }) })} />
      <button type="button" className="btn btn-outlined" data-testid="correct-test" onClick={() => store.openTests()}>{t('checkAll.form.choose')}</button>
      <button type="button" className="btn btn-primary" data-testid="correct-next" aria-disabled={online ? undefined : 'true'} onClick={() => { if (online) store.next(); }}>{t('changes.next')}</button>
      {online ? null : <p className="note">{t('changes.offline')}</p>}
      <button type="button" className="btn btn-text" data-testid="correct-cancel" onClick={() => store.back()}>{t('common.cancel')}</button>
    </>
  );
}

function TestStep({ store }: { store: CorrectionStore }) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const list = testOptions(query);
  return (
    <>
      <Title id="correct-test-title">{t('changes.test')}</Title>
      <label className="field-label" htmlFor="correct-test-search">{t('changes.testSearch')}</label>
      <input id="correct-test-search" data-testid="correct-test-search" className="field" type="search" autoComplete="off" spellCheck={false} value={query} onChange={(e) => setQuery(cleanTyped(e.target.value))} />
      {query.trim() !== '' && list.length === 0 ? <p role="status" className="note">{t('review.unread.noMatch')}</p> : null}
      <ul className="value-tests">
        {list.map((o) => <li key={o.code}><button type="button" className="btn btn-outlined" data-testid={`correct-test-option-${o.code}`} onClick={() => store.chooseTest(o.code)}>{o.name}</button></li>)}
      </ul>
      <button type="button" className="btn btn-outlined" data-testid="correct-test-keep" onClick={() => store.editOwn()}>{t('checkAll.form.keep')}</button>
      <button type="button" className="btn btn-text" data-testid="correct-test-back" onClick={() => store.back()}>{t('common.back')}</button>
    </>
  );
}

export function WhyStep({ state, store, value, personName, online }: StepProps) {
  const { t } = useTranslation();
  const f = state.fields;
  const point = usePointWords();
  const was = saidValue(value.valueOriginal ?? '', value.unitOriginal ?? '', point);
  const own = state.own ?? null;
  const after = own ? { value: own.value.trim(), unit: own.unit.trim() } : afterCorrection({ markerCode: value.markerCode, value: value.valueOriginal ?? '', unit: value.unitOriginal ?? '' }, f);
  const next = saidValue(after.value, after.unit, point);
  const line = (x: { value: string; unit: string }) => [x.value, x.unit].filter(Boolean).join(' ');
  const from = line(was.shown);
  const to = line(next.shown);
  const what = { test: testOf(value), report: reportOf(t, value), name: personName };
  const n = reasonLength(state.reasonText);
  const issue = state.reasonIssue;
  const textError = issue?.kind === 'short' ? t('changes.reasonShort') : issue?.kind === 'long' ? t('changes.reasonLong', { count: issue.over }) : n > REASON_MAX ? t('changes.reasonLong', { count: n - REASON_MAX }) : null;
  const left = Math.max(0, REASON_MAX - n);
  const rows = REASON_CODES.map((code) => ({ id: code, testId: `reason-option-${code}`, checked: state.reasonCode === code, children: reasonWord(t, code) }));
  const busy = state.saving;
  const toOwnWords = (from: EventTarget) => { if (from instanceof Element && from.closest('[data-testid="reason-option-other"]')) setTimeout(() => document.getElementById('reason-text')?.focus(), 0); };
  return (
    <>
      <Title id="reason-title">{t('changes.why')}</Title>
      <p className="note" data-testid="reason-what"><Spoken spoken={was.signed ? tidy(t('changes.what', { ...what, ...was.said })) : null}>{tidy(t('changes.what', { ...what, ...was.shown }))}</Spoken></p>
      <div data-testid="reason-effect">
        {from !== to ? <p><Spoken spoken={was.signed || next.signed ? t('changes.fromTo', { from: line(was.said), to: line(next.said) }) : null}>{t('changes.fromTo', { from, to })}</Spoken></p> : null}
        {own ? (own.name.trim() !== testOf(value) ? <p>{t('changes.fromToTest', { from: testOf(value), to: own.name.trim() })}</p> : null)
          : f.markerCode && f.markerCode !== value.markerCode ? <p>{t('changes.fromToTest', { from: testOf(value), to: markerName(f.markerCode) })}</p> : null}
        <p data-testid="reason-kept">{t('changes.keptNote')}</p>
      </div>
      {issue?.kind === 'missing' ? <p role="alert" className="error-text" data-testid="reason-error" data-sheet-message>{t('changes.reasonMissing')}</p> : null}
      <div onClick={(e) => toOwnWords(e.target)} onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') toOwnWords(e.target); }}>
        <RadioRows label={t('changes.why')} rows={rows} onPick={(id) => store.setReason(id as (typeof REASON_CODES)[number])} />
      </div>
      {state.reasonCode === 'other' ? (
        <>
          <label className="field-label" htmlFor="reason-text">{t('changes.reasonText')}</label>
          <textarea id="reason-text" data-testid="reason-text" className="field" rows={3} autoComplete="off" spellCheck={false} value={state.reasonText} aria-invalid={textError ? true : undefined}
            aria-describedby={textError ? 'reason-text-note reason-text-error' : 'reason-text-note'} onChange={(e) => store.setReasonText(cleanTyped(e.target.value))} />
          <p className="note" id="reason-text-note" data-testid="reason-text-note">{t('changes.reasonNote')}</p>
          {n >= REASON_COUNT_FROM && n <= REASON_MAX ? <p className="note" data-testid="reason-text-left">{t('changes.left', { count: left })}</p> : null}
          {/* said only at 20 and at none, so that typing is not talked over */}
          <p role="status" className="visually-hidden">{n >= REASON_COUNT_FROM && (left === 20 || left === 0) ? t('changes.left', { count: left }) : ''}</p>
          {textError ? <p role="alert" id="reason-text-error" className="error-text" data-testid="reason-text-error" data-sheet-message>{textError}</p> : null}
        </>
      ) : null}
      <Problem state={state} value={value} />
      <button type="button" className="btn btn-primary" data-testid="reason-save" aria-disabled={!online || busy ? 'true' : undefined} onClick={() => { if (online && !busy) void store.save(); }}>{busy ? t('changes.saving') : t('changes.save')}</button>
      {online ? null : <p className="note">{t('changes.offline')}</p>}
      <button type="button" className="btn btn-text" data-testid="reason-cancel" aria-disabled={busy || undefined} onClick={() => { if (!busy) store.back(); }}>{t('common.cancel')}</button>
    </>
  );
}

/** STORY-114: one value, then "Correct this value", then "Why?", in one dialog. It has no address of its own; nothing typed or read is kept after it closes. */
export function ValueSheet(p: ValueSheetProps) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  const { token } = p;
  const store = useMemo(() => createCorrection({ api: correctionsApi, token }), [token]);
  const state = useSyncExternalStore(store.subscribe, store.state, store.state);
  const [pictures, setPictures] = useState<Pictures | null>(null);
  const [whole, setWhole] = useState(false);
  // said under the value on the first step; on "Correct this value" under the picture's buttons
  const [rowHidden, setRowHidden] = useState(false);
  useEffect(() => {
    const made = createPictures(reviewApi, token);
    setPictures(made); // eslint-disable-line react-hooks/set-state-in-effect
    return () => made.dispose();
  }, [token]);
  useEffect(() => { void store.open(p.valueId); return () => store.dispose(); }, [store, p.valueId]);
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); return () => { if (d?.open) d.close(); }; }, []);
  // a new step starts at its title, or at what is wrong; after "Save" what happened is on the screen, and the title is not jumped to
  const wasSaving = useRef(false);
  // the words that were brought on screen: the report picture may arrive afterwards and push them down, so they are placed again until the person does something
  const placed = useRef<HTMLElement | null>(null);
  const content = useRef<HTMLDivElement>(null);
  const place = useCallback((m: HTMLElement | null) => {
    const d = ref.current;
    placed.current = m;
    if (d && m) m.scrollIntoView({ block: m.offsetHeight < d.clientHeight ? 'center' : 'start' });
  }, []);
  const release = () => { placed.current = null; };
  useEffect(() => {
    if (!content.current || typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(() => { if (placed.current?.isConnected) place(placed.current); });
    watch.observe(content.current);
    return () => watch.disconnect();
  }, [place]);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (state.saving) { wasSaving.current = true; return; }
    const afterSave = wasSaving.current;
    wasSaving.current = false;
    placed.current = null;
    const first = () => d.querySelector<HTMLElement>('[data-sheet-message]');
    const bad = d.querySelector<HTMLElement>('[aria-invalid="true"]') ?? (state.reasonIssue ? d.querySelector<HTMLElement>('[role="radio"][tabindex="0"]') : null);
    if (bad) {
      bad.focus();
      // what is wrong with this field, not the words of an earlier save that are still shown above it
      const own = bad.getAttribute('aria-describedby')?.split(' ').map((id) => document.getElementById(id)).find((e) => e?.hasAttribute('data-sheet-message'));
      place(own ?? d.querySelector<HTMLElement>('[data-testid="reason-error"]') ?? first());
      return;
    }
    if (afterSave && (state.problem || state.done)) {
      const m = first();
      place(m);
      if (state.step !== 'why' || !d.contains(document.activeElement)) m?.focus({ preventScroll: true });
      return;
    }
    d.querySelector<HTMLElement>('[data-sheet-title]')?.focus();
    d.scrollTop = 0;
  }, [state.focusSeq, state.status, state.saving]); // eslint-disable-line react-hooks/exhaustive-deps
  const saved = useRef(state.saved);
  const { onSaved, onRefused, onSaving, valueId } = p;
  useEffect(() => { if (!state.saving) return; onSaving(true); return () => onSaving(false); }, [state.saving, onSaving]);
  useEffect(() => { if (state.saved !== saved.current) { saved.current = state.saved; onSaved(valueId); } }, [state.saved, onSaved, valueId]);
  useEffect(() => { if (state.problem === 'refused') onRefused(); }, [state.problem, onRefused]);
  const fromPage = useRef(false);
  const showWhole = useCallback((open: boolean) => { fromPage.current = !open; setWhole(open); }, []);
  const takeReturn = useCallback(() => { const due = fromPage.current; fromPage.current = false; return due; }, []);
  const goBack = () => {
    if (whole) { showWhole(false); return; }
    if (!store.back()) p.onClose();
  };
  const v = state.value;
  const props = v ? { state, store, value: v, online: p.online, calm: p.calm, personName: p.personName } : null;
  const picture = v && pictures ? <Picture pictures={pictures} value={v} calm={p.calm} whole={whole} onWhole={showWhole} takeReturn={takeReturn} onHidden={state.step === 'value' ? setRowHidden : undefined} /> : null;
  return (
    <dialog ref={ref} className="value-sheet" data-testid="value-sheet" aria-labelledby="value-sheet-title" onCancel={(e) => { e.preventDefault(); goBack(); }} onClose={stayOpen}
      onPointerDownCapture={release} onWheelCapture={release} onTouchStartCapture={release} onKeyDownCapture={(e) => { release(); if (state.saving) keepEscape(e); }}>
      <div ref={content}>
      {whole ? <><h2 id="value-sheet-title" className="visually-hidden">{v ? testOf(v) : ''}</h2>{picture}</> : (
        <>
          <button type="button" className="btn btn-text btn-back" data-testid="value-back" aria-disabled={state.saving || undefined} onClick={() => { if (!state.saving) goBack(); }}>{t('common.back')}</button>
          {state.status === 'loading' ? <><h2 id="value-sheet-title" tabIndex={-1} data-sheet-title role="status" data-testid="value-loading">{t('changes.loading')}</h2></> : null}
          {state.status === 'gone' ? <h2 id="value-sheet-title" tabIndex={-1} data-sheet-title data-testid="value-gone">{t('changes.gone')}</h2> : null}
          {state.status === 'error' || state.status === 'offline' ? (
            <>
              <h2 id="value-sheet-title" tabIndex={-1} data-sheet-title data-testid="value-error">{state.status === 'offline' ? t('changes.offline') : t('common.loadFailed')}</h2>
              <button type="button" className="btn btn-primary" data-testid="value-retry" onClick={() => void store.retry()}>{t('common.tryAgain')}</button>
            </>
          ) : null}
          {state.status === 'ready' && props ? (
            state.step === 'value' ? <ValueStep {...props} corrected={p.corrected} picture={picture} rowHidden={rowHidden} />
              : state.step === 'edit' ? (state.own ? <OwnEditStep {...props} own={state.own} picture={picture} /> : <EditStep {...props} picture={picture} />)
                : state.step === 'test' ? <TestStep store={store} />
                  : <WhyStep {...props} />
          ) : null}
          <DisclaimerFooter mode={p.calm ? 'calm' : 'standard'} />
        </>
      )}
      </div>
    </dialog>
  );
}
