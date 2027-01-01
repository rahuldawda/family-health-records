import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatDate } from '@fhr/i18n';
import { PageTitle } from '../Heading.tsx';
import { sizePair, type SizeText } from './sizes.ts';
import { PageTop } from '../look/PageTop.tsx';
import { FilePaper } from './FilePaper.tsx';
import { ReportDate } from './ReportDate.tsx';
import { CalmDateSheet, PeopleSheet, TypeRows, TypeSheet, useTypeWord } from './ReviewSheets.tsx';
import { stay, take } from './press.ts';
import { RepeatWarning, sentenceOf } from './RepeatWarning.tsx';
import { mayAddFor, pickWarning, warningView, type DuplicateCheck, bannerKept, bannerOpen, dateIssue, firstReason, initialForm, valuesOf, withDate, withDoctor, withLab, withPerson, withType, type ReviewForm, type ReviewValues, type SuggestionInput, type ValuesOutcome, readsValues, contentAskOf, contentGate, contentWarning, type ContentAsk, type ContentCheck } from '@fhr/core';
import type { UploadPerson } from './UploadPerson.tsx';

export interface UploadResult { kind: 'made_smaller' | 'same_size' | 'not_optimised' | 'photo'; beforeBytes: number; afterBytes: number; keptPages: number; removedPages: number; /** S5-A12: set once saved. */ values?: ValuesOutcome; /** S5-A12: lab values were read from the file. */ hasValues?: boolean; /** False when no text was read (a photo, a scanned PDF). Missing is read as true. */ hasText?: boolean }
export interface UploadReviewProps {
  /** On a laptop (STORY-133) the fields stand in one column with the file beside them. */
  laptop?: boolean | undefined; paper?: Uint8Array | null;
  person: string; result: UploadResult; online: boolean; saving: boolean; failed: boolean;
  /** The save got no answer: it may be saved. Stays set while it is asked about again. */
  unsure?: boolean; /** S5-A12: why, when the plain sentence is not the right thing to say. */ failure?: 'limit'; look?: 'standard' | 'calm'; onSave: (values?: ReviewValues) => void; onCancel: () => void;
  /** S5-A8: what the suggesters found. Without it the screen is the plain "Check before saving" of S5-A6. */
  suggestions?: SuggestionInput;
  /** The people the user may add for, the person chosen on UP-2, and the one a member is limited to (null for owner and caregiver). */
  people?: UploadPerson[]; personId?: string; onlyId?: string | null;
  /** The types in the order of the core list. */
  types?: readonly string[];
  /** Today as 'YYYY-MM-DD' in India. */
  today?: string;
  /** S5-A9: the same-file check made on UP-6, a re-check in progress, and the two buttons of the warning. Without `duplicates` the screen has no warning. */
  duplicates?: DuplicateCheck; checking?: boolean; onSkip?: () => void;
  /** STORY-010: is a report with these fields and the same values already saved, and the answer made on UP-6. */
  sameContent?: (of: ContentAsk) => Promise<ContentCheck>; firstContent?: { of: ContentAsk; check: ContentCheck };
}

export function useSize() {
  const { t } = useTranslation();
  return (s: SizeText) => (s.unit === 'mb' ? t('upload.sizeMb', { n: s.n }) : t('upload.sizeKb', { n: s.n }));
}

const DEFAULT_TYPES = ['lab_report', 'prescription', 'imaging_report', 'discharge_summary', 'consultation_note', 'vaccination', 'bill', 'insurance_policy', 'other'] as const;

/** UP-7 Check before saving (STORY-006 AC5, AC10, STORY-007 AC7; S5-A8 STORY-008 AC3, STORY-011 AC5 to AC7): who it is for, the suggested type, date, lab and doctor, the name question, the pages, and Save. Save is `aria-disabled`, never `disabled`, so it stays reachable and says why. */
export function UploadReview(p: UploadReviewProps) {
  const { t } = useTranslation();
  const size = useSize();
  const calm = p.look === 'calm';
  const off = !p.online || p.saving;
  const [before, after] = sizePair(p.result.beforeBytes, p.result.afterBytes);
  const readsSame = before.unit === after.unit && before.n === after.n; // "Made smaller: 4 KB to 4 KB" says nothing: the same-size line then
  const suggest = p.suggestions !== undefined && p.people !== undefined && p.personId !== undefined;
  const today = p.today ?? '9999-12-31';
  const [form, setForm] = useState<ReviewForm | null>(() => (suggest ? initialForm(p.personId!, p.suggestions!, today, p.people!.filter((x) => mayAddFor(x, p.onlyId)).map((x) => x.id)) : null));
  const [sheet, setSheet] = useState<null | { k: 'type' } | { k: 'people'; from: string } | { k: 'date'; from: string }>(null);
  const [touched, setTouched] = useState(false);
  const [pressed, setPressed] = useState<'report' | 'anyway'>('report');
  const [announce, setAnnounce] = useState(false);
  const focusNext = useRef<string | null>(null);
  const skipReturn = useRef(false);
  const word = useTypeWord();

  useEffect(() => {
    const id = focusNext.current; if (!id) return;
    focusNext.current = null;
    requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)?.focus());
  });

  const [, setContentTurn] = useState(0);
  const [gate] = useState(() => contentGate(p.sameContent, () => setContentTurn((n) => n + 1), p.firstContent));
  // asked when a field is left or chosen, never per key; true while the answer is awaited
  const askContent = (f: ReviewForm | null): boolean => (f && !p.saving && !p.unsure ? gate.ask(contentAskOf(f, today)) : false);
  const wasOnline = useRef(p.online);
  useEffect(() => { const came = p.online && !wasOnline.current; wasOnline.current = p.online; if (came) gate.retry(); }, [p.online, gate]);
  const reason = form ? firstReason(form, today) : null;
  const personName = (id: string) => p.people?.find((x) => x.id === id)?.name ?? '';
  const who = form ? personName(form.personId) : p.person;
  // S5-A9: the warning is for the person chosen now (they can change on this screen); while it is unanswered Save report waits (TL decision, 22 Dec 2026)
  const chosenId = form?.personId ?? p.personId ?? '';
  // after no answer the report sent may itself be the match, and "Skip" would say nothing was added: the warning is not asked again
  const fileView = p.duplicates?.ok && !p.unsure ? warningView(pickWarning(p.duplicates.matches, { chosenProfileId: chosenId, knownProfileIds: (p.people ?? []).map((x) => x.id) }), { chosenProfileId: chosenId, nameOf: personName, today }) : null;
  // STORY-010: one warning at a time, the same file before the same content
  const content = gate.answer();
  const sameAs = content?.ok ? content.match : null;
  const view = fileView ?? (sameAs && !p.unsure ? contentWarning(sameAs.lab, sameAs.date) : null);
  const checkFailed = view === null && !p.unsure && (p.duplicates?.ok === false || content?.ok === false);
  const checking = !p.unsure && (p.checking === true || (fileView === null && gate.running()));
  const unsureShown = p.unsure === true && !p.saving;
  const blocked = reason !== null || view !== null || checking;
  // while the sentence shows, it is also the description of every control that is off, so a screen reader says why
  const why = unsureShown ? 'upload-save-unsure' : undefined;
  const described = (id?: string) => [id, why].filter(Boolean).join(' ') || undefined;
  // while a save runs or got no answer, what was sent stays as it is shown: a change made now would be on screen and not in the record
  const locked = p.saving || p.unsure === true;
  const fixed = locked || undefined;
  const update = (f: ReviewForm) => { if (locked) return; if (f !== form) gate.drop(); setForm(f); };
  const values = () => (form ? valuesOf(form, today, !calm) : undefined);
  // only the warning is in the way: the pinned Save report takes the person to it (it may be far above), with the focus on "Skip"
  const toWarning = () => { const b = document.querySelector<HTMLElement>('[data-testid="upload-repeat-skip"]'); if (b) { b.scrollIntoView({ block: 'center' }); b.focus(); } };
  const toNote = () => document.querySelector<HTMLElement>('[data-testid="upload-repeat"]')?.scrollIntoView?.({ block: 'center' });
  // one press is enough: a press that finds the check unfinished is kept, and acted on when it ends; a field changed or Cancel drops it
  const kept = gate.kept();
  const send = () => p.onSave(values());
  // what a kept press was made against: the warning on screen then, and which check it waits for
  const pressedAt = useRef({ warning: '', content: false, file: false });
  const act = (by: 'report' | 'anyway') => {
    if (off || kept !== null) return;
    setPressed(by);
    // a field typed in and not yet left is checked first, for both buttons
    askContent(form);
    if (reason !== null) { setTouched(true); return; }
    const answered = gate.answer();
    if (by === 'report' && fileView !== null) { toWarning(); return; }
    if (p.checking === true || (fileView === null && gate.running())) {
      pressedAt.current = { warning: JSON.stringify([chosenId, view]), content: gate.running(), file: p.checking === true };
      gate.keep(by); return;
    }
    if (by === 'report' && answered?.ok && answered.match !== null) { toWarning(); return; }
    send();
  };
  const click = () => act('report');
  // the second button saves at once; it waits only for a check that has not ended
  const clickAnyway = () => act('anyway');
  useEffect(() => {
    if (kept === null || checking) return;
    gate.drop();
    if (off || reason !== null) return;
    // never saved on a check that failed: the note is shown, and the next press saves
    const at = pressedAt.current;
    if ((at.content && fileView === null && content?.ok === false) || (at.file && p.duplicates?.ok === false)) { toNote(); return; }
    // "Save anyway" counts only for the warning it was pressed on
    if (view !== null && (kept === 'report' || JSON.stringify([chosenId, view]) !== at.warning)) { toWarning(); return; }
    send();
  });
  const reasonText = reason === 'type' ? t('upload.type.reason') : reason === 'date' ? t('upload.date.reason') : reason === 'name' ? t('upload.nameAnswer') : view !== null && !checking ? t('upload.repeat.reason') : null;
  const describedBy = [!p.online ? 'upload-offline-reason' : null, reasonText ? 'upload-save-reason' : null, checking ? 'upload-repeat-checking' : null].filter(Boolean).join(' ') || undefined;

  // a warning that appears after a re-check is not on screen when the page opens, so it is said once in the status region (contract section 6)
  const wasChecking = useRef(false);
  const [repeatNote, setRepeatNote] = useState('');
  const sentence = view ? sentenceOf(t, view) : '';
  // a check that failed after the page opened is said too
  const said = sentence || (checkFailed ? t('upload.repeat.failed') : '');
  useEffect(() => {
    if (wasChecking.current && !checking) setRepeatNote(said);
    wasChecking.current = checking;
  }, [checking, said]);

  const pickPerson = (id: string) => {
    if (!form || locked) return;
    skipReturn.current = true;
    const next = withPerson(form, id);
    const changed = id !== form.personId;
    update(changed ? next : form);
    askContent(next);
    setAnnounce(changed && bannerOpen(next));
    focusNext.current = bannerOpen(next) && changed ? 'upload-name-banner' : 'upload-person-line';
    setSheet(null);
  };

  const open = (s: NonNullable<typeof sheet>) => { if (locked) return; skipReturn.current = false; setSheet(s); };
  const people = p.people ?? [];
  const types = p.types ?? DEFAULT_TYPES;
  const issue = form ? dateIssue(form.date, today) : null;
  // S5-A12: the date cannot be added later, so say what a missing one costs while it can still be typed
  const dateEmpty = form !== null && form.date.day === '' && form.date.month === '' && form.date.year === '';
  const dateHelp = dateEmpty && p.result.hasValues === true && readsValues(form.typeKey ?? '') ? <p id="upload-values-date-help" className="note" data-testid="upload-values-date-help">{t('upload.values.dateHelp')}</p> : null;

  const suggestedWord = (id: string) => <span id={id} className="chip upload-suggested" data-testid={id}>{t('upload.suggested')}</span>;

  const banner = form && bannerOpen(form) ? (
    <section className="banner upload-name-banner" data-testid="upload-name-banner" tabIndex={-1} aria-labelledby="upload-name-text">
      <p id="upload-name-text"><span aria-hidden="true">{t('common.iconInfo')}</span> {t('upload.nameMismatch', { named: personName(form.namedId!), chosen: who })}</p>
      <button type="button" className={calm ? 'btn btn-outlined upload-save upload-save--calm' : 'btn btn-outlined upload-save'} data-testid="upload-name-keep" aria-disabled={fixed} aria-describedby={why} onClick={() => { if (locked) return; update({ ...form, keptNamed: true }); setAnnounce(false); focusNext.current = 'upload-name-kept'; }}>{t('upload.nameKeep', { chosen: who })}</button>
      <button type="button" className={calm ? 'btn btn-outlined upload-save upload-save--calm' : 'btn btn-outlined upload-save'} data-testid="upload-name-change" aria-disabled={fixed} aria-describedby={why} onClick={() => open({ k: 'people', from: 'upload-name-change' })}>{t('upload.nameChange')}</button>
    </section>
  ) : form && bannerKept(form) ? (
    <p className="upload-line" tabIndex={-1} data-testid="upload-name-kept">{t('upload.nameKept', { chosen: who })}</p>
  ) : null;

  const lines = (
    <>
      {p.result.kind === 'made_smaller' && !readsSame ? <p className="upload-line" data-testid="upload-made-smaller">{t('upload.madeSmaller', { before: size(before), after: size(after) })}</p> : null}
      {p.result.kind === 'same_size' || (p.result.kind === 'made_smaller' && readsSame) ? <p className="upload-line" data-testid="upload-same-size">{t('upload.sameSize', { size: size(after) })}</p> : null}
      {p.result.kind === 'not_optimised' ? <p className="upload-line"><span aria-hidden="true">{t('common.iconInfo')}</span> <span data-testid="upload-not-optimised">{t('upload.notOptimised')}</span></p> : null}
      {p.result.kind === 'photo' ? <><p className="upload-line" data-testid="upload-photos-as-is">{t('upload.photosAsIs')}</p><p className="note" data-testid="upload-no-ocr">{t('upload.noOcrYet')}</p></> : null}
      {p.result.removedPages > 0 ? <p className="upload-line" data-testid="upload-removed-pages">{t('upload.removedPages', { count: p.result.removedPages })}</p> : null}
      {p.result.kind !== 'photo' ? <p className="upload-line" data-testid="upload-kept-pages">{t('upload.readyPages', { count: p.result.keptPages })}</p> : null}
    </>
  );

  const calmDate = form ? (
    <div className="upload-date-calm">
      {form.date.day === '' && form.date.month === '' && form.date.year === ''
        ? <><p className="upload-line" data-testid="upload-date-line">{t('upload.date.notFound')}</p><button type="button" className="btn btn-outlined upload-text-button upload-text-button--calm" data-testid="upload-date-choose" aria-disabled={fixed} aria-describedby={[why, dateHelp ? 'upload-values-date-help' : undefined].filter(Boolean).join(' ') || undefined} onClick={() => open({ k: 'date', from: 'upload-date-choose' })}>{t('upload.date.choose')}</button>{dateHelp}</>
        : <><p className="upload-line" data-testid="upload-date-line" aria-describedby={form.dateSuggested ? 'upload-date-suggested' : undefined}>{t('upload.date.calmLine', { date: calmDateText(form, today) })}</p>{form.dateSuggested ? suggestedWord('upload-date-suggested') : null}<button type="button" className="btn btn-outlined upload-text-button upload-text-button--calm" data-testid="upload-date-change" aria-disabled={fixed} aria-describedby={why} onClick={() => open({ k: 'date', from: 'upload-date-change' })}>{t('upload.date.change')}</button></>}
    </div>
  ) : null;

  const personRow = (
    <div className="upload-person-row">
      <p data-testid="upload-person-line" tabIndex={-1}>{t('upload.personLine', { name: who })}</p>
      {form ? <button type="button" className={calm ? 'btn btn-outlined upload-text-button upload-text-button--calm' : 'btn btn-outlined upload-text-button'} data-testid="upload-person-change" aria-disabled={fixed} aria-describedby={why} aria-label={t('upload.personChangeLabel')} onClick={() => open({ k: 'people', from: 'upload-person-change' })}>{t('upload.personChange')}</button> : null}
    </div>
  );

  const whole = (
    <>
      {personRow}
      {form && !calm ? (
        <>
          <div role="group" aria-labelledby="upload-type-label" className="upload-type">
            <span id="upload-type-label" className="field-label">{t('upload.type.label')}</span>
            <span className="upload-type-chip" data-testid="upload-type-chip" aria-describedby={form.typeSuggested ? 'upload-type-help' : undefined}>{word(form.typeKey)}</span>
            {form.typeSuggested ? <>{suggestedWord('upload-type-suggested')}<p id="upload-type-help" className="note" data-testid="upload-type-help">{t('upload.suggestedHelp')}</p></> : null}
            <button type="button" className="btn btn-outlined upload-text-button" data-testid="upload-type-change" aria-disabled={fixed} aria-describedby={why} onClick={() => open({ k: 'type' })}>{t('upload.type.change')}</button>
          </div>
          <section aria-labelledby="upload-suggest-title" data-testid="upload-suggest" className="upload-suggest">
            <h2 id="upload-suggest-title" className="visually-hidden">{t('upload.suggestTitle')}</h2>
            <ReportDate describedBy={why} readOnly={locked} value={form.date} onChange={(d) => update(withDate(form, d))} onBlur={() => { setTouched(true); askContent(form); }} issue={issue} showError={touched} suggestedId={form.dateSuggested ? 'upload-date-suggested' : undefined} suggested={form.dateSuggested ? suggestedWord('upload-date-suggested') : null} helpId={dateHelp ? 'upload-values-date-help' : undefined} />
            {dateHelp}
            <label className="field-label" htmlFor="upload-lab">{t('upload.lab')}</label>
            {form.labSuggested ? suggestedWord('upload-lab-suggested') : null}
            <input id="upload-lab" data-testid="upload-lab" className="field" type="text" readOnly={locked} maxLength={200} autoComplete="off" value={form.lab} aria-describedby={described(form.labSuggested ? 'upload-lab-suggested' : undefined)} onChange={(e) => update(withLab(form, e.target.value))} onBlur={() => askContent(form)} />
            <label className="field-label" htmlFor="upload-doctor">{t('upload.doctor')}</label>
            {form.doctorSuggested ? suggestedWord('upload-doctor-suggested') : null}
            <input id="upload-doctor" data-testid="upload-doctor" className="field" type="text" readOnly={locked} maxLength={200} autoComplete="off" value={form.doctor} aria-describedby={described(form.doctorSuggested ? 'upload-doctor-suggested' : undefined)} onChange={(e) => update(withDoctor(form, e.target.value))} />
          </section>
          {banner}
          {lines}
        </>
      ) : null}
      {form && calm ? (
        <>
          {banner}
          {form.askType ? (
            <section className="upload-type-question" data-testid="upload-type-question" aria-labelledby="upload-type-question-title">
              <h2 id="upload-type-question-title">{t('upload.type.question')}</h2>
              <TypeRows icons describedBy={why} off={locked} types={types} chosen={form.typeKey} onPick={(k) => { update(withType(form, k)); askContent(withType(form, k)); }} />
              {form.typeSuggested ? suggestedWord('upload-type-suggested') : null}
            </section>
          ) : null}
          {calmDate}
          {lines}
        </>
      ) : null}
      {!form ? lines : null}
      <RepeatWarning view={view} failed={checkFailed && p.checking !== true} checking={p.checking === true && !p.unsure} who={who} saving={p.saving} pressed={pressed} blocked={reason !== null || p.checking === true || !p.online} describedBy={[!p.online ? 'upload-offline-reason' : null, reason !== null ? 'upload-save-reason' : null].filter(Boolean).join(' ') || undefined} look={p.look} onSkip={() => p.onSkip?.()} onSaveAnyway={clickAnyway} />
      <div role="status" aria-live="polite" className="visually-hidden">{(said !== '' && repeatNote) || (form && announce && bannerOpen(form) ? t('upload.nameMismatch', { named: personName(form.namedId!), chosen: who }) : '')}</div>
      {p.failed ? <p className="banner banner-error" role="alert" data-testid="upload-save-failed">{p.failure === 'limit' ? t('upload.saveLimit') : t('upload.saveFailed')}</p> : null}
      {unsureShown ? <p id="upload-save-unsure" className="banner" role="status" data-testid="upload-save-unsure">{t('upload.saveUnsure')}</p> : null}
      {/* not with the sentence above: choosing the file again could then make a second copy */}
      {!p.online && !p.unsure ? <p id="upload-offline-reason" className="note" data-testid="upload-offline-reason">{t('upload.offlineSave')}</p> : null}
      {reasonText ? <p id="upload-save-reason" className="note" data-testid="upload-save-reason">{reasonText}</p> : null}
      {/* the line's room is always there, so no button moves under a press when the check starts */}
      {p.sameContent ? (
        <div className="upload-check-room" data-testid="upload-check-room">
          <p className="note upload-check-size" aria-hidden="true">{t('upload.repeat.checking')}</p>
          <p role="status" className="note">{checking && p.checking !== true ? <span id="upload-repeat-checking" data-testid="upload-repeat-checking">{t('upload.repeat.checking')}</span> : null}</p>
        </div>
      ) : null}
      <button type="button" className={calm ? 'btn btn-primary upload-save upload-save--calm' : 'btn btn-primary upload-save'} data-testid="upload-save" aria-disabled={off || blocked ? true : undefined} aria-busy={p.saving || kept !== null ? true : undefined} onMouseDown={stay} aria-describedby={unsureShown ? 'upload-save-unsure' : describedBy} onClick={(e) => { take(e); click(); }}>
        {p.saving ? t('upload.saving') : t('upload.saveReport')}
      </button>
      <button type="button" className={calm ? 'btn btn-text upload-text-button upload-text-button--calm' : 'btn btn-text upload-text-button'} data-testid="upload-cancel" onMouseDown={stay} onClick={(e) => { take(e); p.onCancel(); }}>{t('upload.cancel')}</button>
      {form && sheet?.k === 'type' ? <TypeSheet types={types} chosen={form.typeKey} onClose={() => setSheet(null)} onPick={(k) => { update(withType(form, k)); askContent(withType(form, k)); setSheet(null); }} /> : null}
      {form && sheet?.k === 'people' ? <PeopleSheet people={people} onlyId={p.onlyId ?? null} current={form.personId} returnTo={sheet.from} skipReturn={() => skipReturn.current} onClose={() => { skipReturn.current = false; setSheet(null); }} onPick={pickPerson} /> : null}
      {form && sheet?.k === 'date' ? <CalmDateSheet from={sheet.from} value={form.date} today={today} onClose={() => setSheet(null)} onDone={(d) => { update(withDate(form, d)); askContent(withDate(form, d)); setSheet(null); }} /> : null}
    </>
  );
  if (!p.laptop) return <main className="page upload-page"><PageTitle testId="upload-review-title">{t('upload.readyTitle')}</PageTitle>{whole}</main>;
  return (
    <>
      <PageTop heading={<PageTitle testId="upload-review-title" className="look-top__title">{t('upload.readyTitle')}</PageTitle>} />
      <main className="look-page look-check">
        <div className="upload-page look-check__fields">{whole}</div>
        {p.paper ? <div className="look-check__paper"><FilePaper bytes={p.paper} pages={p.result.kind === 'photo' ? 1 : p.result.keptPages} /></div> : null}
      </main>
    </>
  );
}

/** "14 Jun 2026" from the three boxes (the catalogue's date format; no Date object, no time zone). */
function calmDateText(f: ReviewForm, today: string): string {
  const iso = valuesOf(f, today).docDate;
  return iso ? formatDate(iso) : '';
}
