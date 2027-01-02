// UP-7 Check before saving (STORY-006 AC4, AC10, STORY-007 AC7; S5-A8 STORY-008 AC3, STORY-011 AC5 to AC7): the same ids and keys as the web. Save and Cancel are pinned after the scroll content. Save is disabled through accessibilityState
// (never the `disabled` prop), so it stays focusable and says why: offline, the sentence of the phone is read with it and shown directly above it; one more line names the first thing missing.
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { AccessibilityInfo, findNodeHandle, ScrollView, View, type LayoutChangeEvent } from 'react-native';
import { Text } from '../text.tsx';
import { useTranslation } from 'react-i18next';
import { parseTypedDate, type UploadPreview, type ValuesOutcome, contentAskOf, contentGate, contentWarning, type ContentAsk, type ContentCheck } from '@fhr/core';
import { space } from '@fhr/ui';
import { useRadius } from '../regular-sizes.tsx';
import { UploadFrame } from './frame.tsx';
import { focusNode } from './focus.ts';
import { sizePair, type SizeText } from './sizes.ts';
import { Banner, Body, Button, Chip, Heading, Title, useColors, useScale, type Scale } from '../kit.tsx';
import { ValueRow } from '../rows.tsx';
import { CalmDateSheet, dateWords, FText, PeopleSheet, ReviewField, TypeRows, TypeSheet, useDateError, useTypeWord } from './ReviewParts.tsx';
import { RepeatWarning, sentenceOf } from './RepeatWarning.tsx';
import { mayAddFor, pickWarning, warningView, type DuplicateCheck, bannerKept, bannerOpen, dateIssue, firstReason, initialForm, valuesOf, withDate, withDoctor, withLab, withPerson, withType, type ReviewForm, type ReviewValues, type SuggestionInput, readsValues } from '@fhr/core';
import type { UploadPerson } from './UploadPersonScreen.tsx';

export type UploadResult = Pick<UploadPreview, 'kind' | 'beforeBytes' | 'afterBytes' | 'keptPages' | 'removedPages'> & { hasText?: boolean; /** S5-A12: set once saved. */ values?: ValuesOutcome; /** S5-A12: lab values were read from the file. */ hasValues?: boolean };
export interface UploadReviewProps {
  person: string; result: UploadResult; online: boolean; saving: boolean; failed: boolean;
  /** The save got no answer: it may be saved. Stays set while it is asked about again. */
  unsure?: boolean; /** S5-A12: why, when the plain sentence is not the right thing to say. */ failure?: 'limit'; look?: Scale; onSave: (values?: ReviewValues) => void; onCancel: () => void;
  /** S5-A8: what the suggesters found. Without it the screen is the plain "Check before saving" of S5-A7. */
  suggestions?: SuggestionInput;
  /** The people the user may add for, the person chosen on UP-2, and the one a member is limited to (null for owner and caregiver). */
  people?: UploadPerson[]; personId?: string; onlyId?: string | null;
  /** The types in the order of the core list. */
  types?: readonly string[];
  /** Today as 'YYYY-MM-DD' in India. */
  today?: string;
  /** S5-A9: the same-file check made on UP-6, a re-check in progress, and "Skip". Without `duplicates` the screen has no warning. */
  duplicates?: DuplicateCheck; checking?: boolean; onSkip?: () => void;
  /** STORY-010: is a report with these fields and the same values already saved, and the answer made on UP-6. */
  sameContent?: (of: ContentAsk) => Promise<ContentCheck>; firstContent?: { of: ContentAsk; check: ContentCheck };
}

export function useSize() {
  const { t } = useTranslation();
  return (s: SizeText) => (s.unit === 'mb' ? t('upload.sizeMb', { n: s.n }) : t('upload.sizeKb', { n: s.n }));
}

const DEFAULT_TYPES = ['lab_report', 'prescription', 'imaging_report', 'discharge_summary', 'consultation_note', 'vaccination', 'bill', 'insurance_policy', 'other'] as const;
const rawOf = (d: ReviewForm['date']): string => (d.day === '' && d.month === '' && d.year === '' ? '' : `${d.day} ${d.month} ${d.year}`);

export function UploadReview(p: UploadReviewProps) {
  const radius = useRadius();
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const size = useSize();
  const word = useTypeWord();
  const dateMessage = useDateError();
  const calm = p.look === 'calm';
  const off = !p.online || p.saving;
  const [before, after] = sizePair(p.result.beforeBytes, p.result.afterBytes);
  const readsSame = before.unit === after.unit && before.n === after.n; // "Made smaller: 4 KB to 4 KB" says nothing, so the line is left out
  const r = p.result;
  const suggest = p.suggestions !== undefined && p.people !== undefined && p.personId !== undefined;
  const today = p.today ?? '9999-12-31';
  const [form, setForm] = useState<ReviewForm | null>(() => (suggest ? initialForm(p.personId!, p.suggestions!, today, p.people!.filter((x) => mayAddFor(x, p.onlyId)).map((x) => x.id)) : null));
  const [raw, setRaw] = useState(() => (form ? rawOf(form.date) : ''));
  const [sheet, setSheet] = useState<null | 'type' | 'people' | 'date'>(null);
  const [touched, setTouched] = useState(false);
  const [pressed, setPressed] = useState<'report' | 'anyway'>('report');
  const refs = useRef<Record<string, unknown>>({});
  const next = useRef<string | null>(null);
  const [announce, setAnnounce] = useState('');
  const opener = useRef('person');
  /** A sheet opens from a control; when it closes, TalkBack focus goes back to that control. */
  // while a save runs or got no answer, what was sent stays as it is shown: a change made now would be on screen and not in the record
  const locked = p.saving || p.unsure === true;
  const openSheet = (k: 'type' | 'people' | 'date', from: string) => { if (locked) return; opener.current = from; setSheet(k); };
  const closeSheet = () => { next.current = opener.current; setSheet(null); };

  useEffect(() => {
    const id = next.current; if (!id) return;
    next.current = null;
    focusNode({ handleOf: (n) => findNodeHandle(n as never) ?? null, setFocus: (h) => AccessibilityInfo.setAccessibilityFocus(h) }, refs.current[id]);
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
  // while the sentence shows, TalkBack reads it with every control that is off, so it says why
  const why = unsureShown ? t('upload.saveUnsure') : undefined;
  const reasonText = reason === 'type' ? t('upload.type.reason') : reason === 'date' ? t('upload.date.reason') : reason === 'name' ? t('upload.nameAnswer') : view !== null && !checking ? t('upload.repeat.reason') : checking ? t('upload.repeat.checking') : null;
  const values = () => (form ? valuesOf(form, today, !calm) : undefined);
  // only the warning is in the way: the pinned Save report takes the person to it (it is usually off screen), with TalkBack focus on "Skip"
  const toWarning = () => {
    scroller.current?.scrollTo({ y: Math.max(0, warningY.current - space[4]), animated: true });
    focusNode({ handleOf: (n) => findNodeHandle(n as never) ?? null, setFocus: (h) => AccessibilityInfo.setAccessibilityFocus(h) }, refs.current['repeat-skip']);
  };
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const warningY = useRef(0);
  const onWarningLayout = (e: LayoutChangeEvent) => { warningY.current = e.nativeEvent.layout.y; };
  const toNote = () => scroller.current?.scrollTo?.({ y: Math.max(0, warningY.current - space[4]), animated: true });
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
      gate.keep(by); AccessibilityInfo.announceForAccessibility(t('upload.repeat.checking')); return;
    }
    if (by === 'report' && answered?.ok && answered.match !== null) { toWarning(); return; }
    send();
  };
  const press = () => act('report');
  // the second button saves at once; it waits only for a check that has not ended
  const pressAnyway = () => act('anyway');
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
  const anywayHint = [!p.online ? t('upload.offlineSavePhone') : null, reason !== null || checking ? reasonText : null].filter(Boolean).join('. ') || undefined;
  const issueOf = (text: string) => dateIssue(parseTypedDate(text), today);
  const issue = form ? dateIssue(form.date, today) : null;
  const edit = (f: ReviewForm) => { if (locked) return; if (f !== form) gate.drop(); setForm(f); };

  // a warning that appears after a re-check is not on screen when the page opens, so it is said once (contract section 6)
  const wasChecking = useRef(false);
  const sentence = view ? sentenceOf(t, view) : '';
  // a check that failed after the page opened is said too
  const said = sentence || (checkFailed ? t('upload.repeat.failed') : '');
  useEffect(() => {
    if (wasChecking.current && !checking && said !== '') void AccessibilityInfo.announceForAccessibility(said);
    wasChecking.current = checking;
  }, [checking, said]);

  const pickPerson = (id: string) => {
    if (!form || locked) return;
    const nextForm = withPerson(form, id);
    const changed = id !== form.personId;
    if (changed) edit(nextForm);
    askContent(nextForm);
    const opens = changed && bannerOpen(nextForm);
    setAnnounce(opens ? t('upload.nameMismatch', { named: personName(nextForm.namedId!), chosen: personName(id) }) : '');
    next.current = opens ? 'banner' : 'person';
    setSheet(null);
  };
  const typeWord = (k: string | null) => word(k);
  const plain = sc.look && !calm;
  const suggested = t('upload.suggested');

  const banner = form && bannerOpen(form) ? (
    <View testID="upload-name-banner" style={{ backgroundColor: c.primaryContainer, borderRadius: radius.md, padding: space[4], marginBottom: space[4] }}>
      <View style={{ flexDirection: 'row' }}>
        <Text importantForAccessibility="no" accessibilityElementsHidden style={[sc.body, { color: c.onPrimaryContainer, marginRight: space[2] }]}>{t('common.iconInfo')}</Text>
        <Text ref={(n) => { refs.current.banner = n; }} accessible testID="upload-name-text" style={[sc.body, { flex: 1, color: c.onPrimaryContainer }]}>{t('upload.nameMismatch', { named: personName(form.namedId!), chosen: who })}</Text>
      </View>
      <Button kind="outlined" testID="upload-name-keep" disabled={locked} hint={why} label={t('upload.nameKeep', { chosen: who })} onPress={() => { edit({ ...form, keptNamed: true }); setAnnounce(''); next.current = 'kept'; }} />
      <Button kind="outlined" testID="upload-name-change" disabled={locked} hint={why} label={t('upload.nameChange')} focusRef={(n) => { refs.current['name-change'] = n; }} onPress={() => openSheet('people', 'name-change')} />
    </View>
  ) : form && bannerKept(form) ? (
    <FText testID="upload-name-kept" focusRef={(n) => { refs.current.kept = n; }}>{t('upload.nameKept', { chosen: who })}</FText>
  ) : null;

  const dateBlank = form !== null && rawOf(form.date) === '';
  // S5-A12: the date cannot be added later, so say what a missing one costs while it can still be typed
  const dateHelp = dateBlank && r.hasValues === true && readsValues(form.typeKey ?? '') ? t('upload.values.dateHelp') : null;
  const dateHelpLine = dateHelp ? <Body testID="upload-values-date-help" muted>{dateHelp}</Body> : null;
  const calmDate = form ? (
    <View>
      {dateBlank
        ? <><Body testID="upload-date-line">{t('upload.date.notFound')}</Body><Button kind="outlined" testID="upload-date-choose" disabled={locked} hint={why} label={t('upload.date.choose')} focusRef={(n) => { refs.current['date-choose'] = n; }} onPress={() => openSheet('date', 'date-choose')} />{dateHelpLine}</>
        : <><Body testID="upload-date-line">{t('upload.date.calmLine', { date: dateWords(valuesOf(form, today).docDate) })}</Body>{form.dateSuggested ? <Chip testID="upload-date-suggested">{suggested}</Chip> : null}<Button kind="outlined" testID="upload-date-change" disabled={locked} hint={why} label={t('upload.date.change')} focusRef={(n) => { refs.current['date-change'] = n; }} onPress={() => openSheet('date', 'date-change')} /></>}
    </View>
  ) : null;

  const lines = (
    <>
      {r.kind === 'made_smaller' && !readsSame ? <Body testID="upload-made-smaller">{t('upload.madeSmaller', { before: size(before), after: size(after) })}</Body> : null}
      {r.kind === 'not_optimised' ? <View style={{ flexDirection: 'row' }}><Text importantForAccessibility="no" accessibilityElementsHidden style={{ marginRight: space[2] }}>{t('common.iconInfo')}</Text><View style={{ flex: 1 }}><Body testID="upload-not-optimised">{t('upload.notOptimised')}</Body></View></View> : null}
      {r.kind === 'photo' ? <Body testID="upload-no-ocr" muted>{t('upload.noOcrYet')}</Body> : null}
      {r.kind !== 'photo' ? <Body testID="upload-kept-pages">{r.removedPages > 0 ? t('upload.pagesKeptRemoved', { count: r.keptPages, removed: t('upload.blankRemoved', { count: r.removedPages }) }) : t('upload.readyPages', { count: r.keptPages })}</Body> : null}
    </>
  );

  // "Checking for repeats..." stands once: on the button while a press is kept, or in the repeat section while the same-file check runs again
  const checkingSaidElsewhere = reason === null && view === null && checking && (kept !== null || p.checking === true);
  const describedBy = [!p.online ? t('upload.offlineSavePhone') : null, checkingSaidElsewhere && kept !== null ? null : reasonText].filter(Boolean).join('. ') || undefined;
  return (
    <UploadFrame
      onBack={p.onCancel} look={p.look} scrollRef={scroller}
      footer={<>
        {p.failed ? <Banner error testID="upload-save-failed">{p.failure === 'limit' ? t('upload.saveLimit') : t('upload.saveFailed')}</Banner> : null}
        {unsureShown ? <Banner testID="upload-save-unsure">{t('upload.saveUnsure')}</Banner> : null}
        <Button kind="primary" testID="upload-save" label={p.saving ? t('upload.saving') : kept !== null ? t('upload.repeat.checking') : t('upload.saveReport')} disabled={off || blocked} hint={unsureShown ? t('upload.saveUnsure') : describedBy} pressWhenDisabled onPress={press} />
        <Button kind="text" testID="upload-cancel" label={t('upload.cancel')} onPress={p.onCancel} />
      </>}
    >
      <Title focus testID="upload-review-title">{t('upload.readyTitle')}</Title>
      {plain && form ? (
        <>
          {lines}
          {/* who it is for and what it is, each a row that opens its sheet (docs/design/look: "Check before saving") */}
          <ValueRow testID="upload-person-change" valueTestID="upload-person-line" value={t('upload.personLine', { name: who })} hint={[t('upload.personChangeLabel'), why].filter(Boolean).join('. ')} disabled={locked} nodeRef={(n: unknown) => { refs.current.person = n as never; refs.current['person-change'] = n as never; }} onPress={() => openSheet('people', 'person-change')} />
          <ValueRow testID="upload-type-change" valueTestID="upload-type-chip" label={t('upload.type.label')} value={typeWord(form.typeKey)} right={form.typeSuggested ? suggested : undefined} rightTestID="upload-type-suggested" hint={[t('upload.type.change'), why].filter(Boolean).join('. ')} disabled={locked} nodeRef={(n: unknown) => { refs.current['type-change'] = n as never; }} onPress={() => openSheet('type', 'type-change')} />
        </>
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' }}>
          <Text ref={(n) => { refs.current.person = n; }} accessible testID="upload-person-line" style={[sc.body, { color: c.onSurface, marginRight: space[3] }]}>{t('upload.personLine', { name: who })}</Text>
          {form ? <Button kind="outlined" testID="upload-person-change" disabled={locked} label={t('upload.personChange')} spoken={t('upload.personChangeLabel')} hint={why} focusRef={(n) => { refs.current['person-change'] = n; }} onPress={() => openSheet('people', 'person-change')} /> : null}
        </View>
      )}
      {form && !calm ? (
        <>
          {plain ? null : (
            <View>
              <Body>{t('upload.type.label')}</Body>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' }}>
                <Text testID="upload-type-chip" accessibilityHint={form.typeSuggested ? suggested : undefined} style={[sc.body, { color: c.onSurface, fontWeight: '700', marginRight: space[2] }]}>{typeWord(form.typeKey)}</Text>
                {form.typeSuggested ? <Chip testID="upload-type-suggested">{suggested}</Chip> : null}
              </View>
              <Button kind="outlined" testID="upload-type-change" disabled={locked} label={t('upload.personChange')} spoken={t('upload.type.change')} hint={why} focusRef={(n) => { refs.current['type-change'] = n; }} onPress={() => openSheet('type', 'type-change')} />
            </View>
          )}
          <View testID="upload-suggest">
            {plain ? null : <Heading>{t('upload.suggestTitle')}</Heading>}
            <ReviewField label={t('upload.date.legend')} hintText={t('upload.date.hintPhone')} error={touched && issue ? dateMessage(issue) : undefined} hintNeeded={raw.trim() === '' || issue !== null} value={raw} testID="upload-date" locked={locked} describedBy={[why, dateHelp].filter(Boolean).join(' ') || undefined} suggestedId="upload-date-suggested" suggestedWord={form.dateSuggested ? suggested : null} keyboardType="numeric" invalid={touched && issue !== null}
              onChangeText={(v) => { if (locked) return; setRaw(v); edit(withDate(form, parseTypedDate(v))); }} onBlur={() => { setTouched(true); askContent(form); }} />
            {touched && issue ? <Body testID="upload-date-error" live>{dateMessage(issue)}</Body> : null}
            {dateHelpLine}
            <ReviewField label={t('upload.lab')} value={form.lab} testID="upload-lab" locked={locked} describedBy={why} suggestedId="upload-lab-suggested" suggestedWord={form.labSuggested ? suggested : null} maxLength={200} onChangeText={(v) => edit(withLab(form, v))} onBlur={() => askContent(form)} />
            <ReviewField label={t('upload.doctor')} value={form.doctor} testID="upload-doctor" locked={locked} describedBy={why} suggestedId="upload-doctor-suggested" suggestedWord={form.doctorSuggested ? suggested : null} maxLength={200} onChangeText={(v) => edit(withDoctor(form, v))} />
          </View>
          {banner}
          {plain ? null : lines}
        </>
      ) : null}
      {form && calm ? (
        <>
          {banner}
          {form.askType ? (
            <View testID="upload-type-question" accessibilityRole="radiogroup">
              <Heading>{t('upload.type.question')}</Heading>
              <TypeRows icons hint={why} off={locked} types={p.types ?? DEFAULT_TYPES} chosen={form.typeKey} onPick={(k) => { edit(withType(form, k)); askContent(withType(form, k)); }} />
              {form.typeSuggested ? <Chip testID="upload-type-suggested">{suggested}</Chip> : null}
            </View>
          ) : null}
          {calmDate}
          {lines}
        </>
      ) : null}
      {!form ? lines : null}
      <View onLayout={onWarningLayout}><RepeatWarning calm={calm} skipRef={(n) => { refs.current['repeat-skip'] = n; }} view={view} failed={checkFailed && p.checking !== true} checking={p.checking === true && !p.unsure} who={who} saving={p.saving} pressed={pressed} blocked={reason !== null || p.checking === true || !p.online} hint={anywayHint} onSkip={() => p.onSkip?.()} onSaveAnyway={pressAnyway} /></View>
      <View accessibilityLiveRegion="polite" importantForAccessibility="yes"><Text style={{ height: 0, opacity: 0 }}>{announce}</Text></View>
      {/* not with the unsure sentence: choosing the file again could then make a second copy */}
      {!p.online && !p.unsure ? <Body testID="upload-offline-reason" muted>{t('upload.offlineSavePhone')}</Body> : null}
      {reasonText && !checkingSaidElsewhere ? <Body testID="upload-save-reason" muted>{reasonText}</Body> : null}
      {form && sheet === 'type' ? <TypeSheet types={p.types ?? DEFAULT_TYPES} chosen={form.typeKey} onClose={closeSheet} onPick={(k) => { edit(withType(form, k)); askContent(withType(form, k)); closeSheet(); }} /> : null}
      {form && sheet === 'people' ? <PeopleSheet people={p.people ?? []} onlyId={p.onlyId ?? null} current={form.personId} onClose={closeSheet} onPick={pickPerson} /> : null}
      {form && sheet === 'date' ? <CalmDateSheet raw={raw} issueOf={issueOf} onClose={closeSheet} onDone={(v) => { setRaw(v); edit(withDate(form, parseTypedDate(v))); askContent(withDate(form, parseTypedDate(v))); closeSheet(); }} /> : null}
    </UploadFrame>
  );
}
