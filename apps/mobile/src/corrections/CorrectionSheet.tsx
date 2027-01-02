// STORY-114 (design contract CORRECTIONS.md, v1): one full-height sheet, "value -> correct -> why". What is drawn comes from core's store; what is typed is held in memory only and is gone with
// the sheet. The window is a Modal's own: it takes FLAG_SECURE from the screen under it (ReactModalHostView) and it is not resized for the keyboard, hence KeyboardSafe.
import { createContext, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentRef, type ReactNode, type RefObject } from 'react';
import { AccessibilityInfo, findNodeHandle, Modal, Pressable, ScrollView, View } from 'react-native';
import { Text, TextInput } from '../text.tsx';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { OWN_NAME_MAX, REASON_CODES, REASON_COUNT_FROM, REASON_MAX, afterCorrection, allowedUnits, createCorrection, isTextResult, markerName, reasonLength, testOptions, wordForm, type CorrectionState, type CorrectionStore, type CorrectionValue, type OwnTestFields, type ReasonCode } from '@fhr/core';
import { size, space, typeCalm, typeLook } from '@fhr/ui';
import { DisclaimerFooter } from '../DisclaimerFooter.tsx';
import { KeyboardSafe } from '../keyboard-safe.tsx';
import { BackButton, Banner, Body, Button, RadioRow, Title, useColors, useScale } from '../kit.tsx';
import { asText, useRegular, useRadius } from '../regular-sizes.tsx';
import { SignButton } from '../signs.tsx';
import { PageImage } from '../pages/PageImage.tsx';
import { HiddenLine } from '../review/HiddenLine.tsx';
import { RangeStatus, StatusChip } from '../RangeStatus.tsx';
import { reviewApi } from '../review/api.ts';
import { PaperField, ReadingFields } from '../review/check/PaperFields.tsx';
import { fieldWords } from '../review/check/words.ts';
import { ChoiceRow, ErrorLine, ReviewField } from '../review/fields.tsx';
import { CropPicture, useCrop, type CropState } from '../review/parts.tsx';
import { createPictures } from '../review/pictures.ts';
import { readLabel, readModel, reportTitle, testName } from '../review/words.ts';
import { focusNode } from '../upload/focus.ts';
import { FocusOnOpen } from '../focus-on-open.ts';
import { usePointWords } from '../trends/words.ts';
import { correctionsApi } from './api.ts';
import { saidValue, signId, signSpoken, signWord, tidy } from './words.ts';
import { stillPress } from '../still-press.ts';
import { ScrollOverField } from '../scroll-over-field.ts';
import { useStatusBarTop } from '../status-bar-top.ts';
import { useWordCut } from '../text-scale.tsx';
import { useUnsavedWork } from '../unsaved-work.ts';
import { fieldBox, fieldLabel, flatRow } from '../look-forms.ts';
import { LoadState } from '../LoadState.tsx';

export interface CorrectionSheetProps {
  valueId: string;
  personName: string;
  token: () => Promise<string | null>;
  online: boolean;
  /** The value was corrected before (the "Corrected" mark). */
  corrected: boolean;
  onClose: () => void;
  /** A change was found saved: the screens behind read again. */
  onSaved: () => void;
  /** The role changed: the "Correct" buttons go. */
  onRefused: () => void;
}

const INFO = '\u2139';

/** Room kept above the button that "Back" from the whole page returns to. */
const BUTTON_ROOM = 96;
type Target = { node: ComponentRef<typeof View>; above: number };
/** The sheet's side of "what was just said is on screen": it is told which view that is, and scrolls to it, again whenever what is drawn above it changes size. */
const Scroller = createContext<{ show: (t: Target) => void; drop: (node: unknown) => void; returning: boolean }>({ show: () => {}, drop: () => {}, returning: false });
function useScroller() {
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const content = useRef<ComponentRef<typeof View>>(null);
  const target = useRef<Target | null>(null);
  const api = useMemo(() => {
    const place = () => {
      const t = target.current; const within = content.current;
      if (!t || !within) return;
      t.node.measureLayout(within, (_x, y) => scroll.current?.scrollTo({ y: Math.max(0, y - t.above), animated: false }), () => {});
    };
    return {
      place,
      // after this pass, so the view has been laid out; the content's own onLayout covers what arrives later
      show: (t: Target) => { target.current = t; setTimeout(place, 0); },
      drop: (node: unknown) => { if (target.current?.node === node) target.current = null; },
      /** The person has scrolled: nothing pulls them back. */
      release: () => { target.current = null; },
    };
  }, []);
  return { scroll, content, api };
}

/**
 * Words that answer a Save or a Next: scrolled to and given TalkBack focus, once for each new `seq`. Its children are quiet (no live region), so they are spoken once.
 * With `from`, the sheet scrolls to the top of that view instead: a field's error keeps the field and its label in view, however tall the text makes them.
 * Not on the way back from the whole page: they were said before, and that step returns to the button that opened the page.
 */
function Shown({ children, seq, from }: { children: ReactNode; seq: number; from?: RefObject<ComponentRef<typeof View> | null> }) {
  const { show, drop, returning } = useContext(Scroller);
  const ref = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => {
    const node = ref.current;
    if (!node || returning) return;
    const top = from?.current ?? node;
    show({ node: top, above: 0 });
    focusNode({ handleOf: (n) => findNodeHandle(n as never) ?? null, setFocus: (h) => AccessibilityInfo.setAccessibilityFocus(h) }, node);
    return () => drop(top);
  }, [seq]); // eslint-disable-line react-hooks/exhaustive-deps
  return <View ref={ref} collapsable={false} accessible>{children}</View>;
}

export function CorrectionSheet(p: CorrectionSheetProps) {
  useUnsavedWork(true); // open over a report or a trend: a test, a value or a reason may be typed
  const c = useColors();
  const insets = useSafeAreaInsets();
  const barTop = useStatusBarTop();
  const store = useMemo(() => createCorrection({ api: correctionsApi, token: p.token }), [p.token]);
  const pictures = useMemo(() => createPictures(reviewApi, p.token), [p.token]);
  const st = useSyncExternalStore(store.subscribe, store.state, store.state);
  const [whole, setWhole] = useState(false);
  const [retry, setRetry] = useState(0);
  // kept here: the store forgets the problem when the person steps back
  const [refused, setRefused] = useState(false);
  useEffect(() => { void store.open(p.valueId); }, [store, p.valueId]);
  useEffect(() => () => { store.dispose(); void pictures.dispose(); }, [store, pictures]);
  const { scroll, content, api } = useScroller();
  // "Back" from the whole page goes to the button that opened it
  const [returning, setReturning] = useState(false);
  const crop = useCrop(pictures, st.value && !st.value.noReport ? st.value : null, retry);
  const told = useRef(0);
  useEffect(() => { if (st.saved > told.current) { told.current = st.saved; p.onSaved(); } }, [st.saved]); // eslint-disable-line react-hooks/exhaustive-deps
  if (st.problem === 'refused' && !refused) setRefused(true);
  useEffect(() => { if (st.problem === 'refused') p.onRefused(); }, [st.problem]); // eslint-disable-line react-hooks/exhaustive-deps
  // one step back inside the sheet, then closed (NAVIGATION: a sheet is not a level)
  const back = () => { if (whole) { setReturning(true); setWhole(false); return; } if (!store.back()) p.onClose(); };
  return (
    <Modal transparent animationType="slide" visible onRequestClose={back}>
      <KeyboardSafe style={{ backgroundColor: c.surface }}>
        <View testID="value-sheet" accessibilityViewIsModal style={{ flex: 1, paddingTop: insets.top + barTop + space[2], paddingLeft: insets.left, paddingRight: insets.right }}>
          <View style={{ paddingHorizontal: space[4] }}>
            <BackButton testID={whole ? 'value-page-back' : 'value-back'} onPress={back} disabled={st.saving} />
          </View>
          {/* a new scroll area for each step, so each opens at its top */}
          <ScrollView ref={scroll} key={whole ? 'page' : st.step} testID="value-scroll" keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: space[4], paddingBottom: insets.bottom + space[5] }} onLayout={api.place} onScrollBeginDrag={api.release}>
            <View ref={content} testID="value-content" collapsable={false} onLayout={api.place}>
              <Scroller.Provider value={{ ...api, returning }}>
                {whole ? <WholePage crop={crop} value={st.value} /> : <Steps {...p} refused={refused} returning={returning} onReturned={() => setReturning(false)} st={st} store={store} crop={crop} onRetryCrop={() => setRetry((n) => n + 1)} onWhole={() => setWhole(true)} />}
              </Scroller.Provider>
            </View>
          </ScrollView>
        </View>
      </KeyboardSafe>
    </Modal>
  );
}

type StepProps = CorrectionSheetProps & { st: CorrectionState; store: CorrectionStore; crop: CropState; onRetryCrop: () => void; onWhole: () => void; refused: boolean; returning: boolean; onReturned: () => void };

function Steps(p: StepProps) {
  const { t } = useTranslation();
  const { st, store } = p;
  if (st.status === 'loading') return <Body testID="value-loading" live>{t('changes.loading')}</Body>;
  if (st.status === 'gone') return <Body testID="value-gone" live>{t('changes.gone')}</Body>;
  if (st.status !== 'ready' || !st.value) {
    return (
      <LoadState offline={st.status === 'offline'} words={st.status === 'offline' ? t('changes.offline') : undefined} wordsTestID={st.status === 'offline' ? 'value-offline' : 'value-error'} retryTestID="value-retry" onRetry={() => void store.retry()}>
        <Banner error testID={st.status === 'offline' ? 'value-offline' : 'value-error'}>{st.status === 'offline' ? t('changes.offline') : t('common.loadFailed')}</Banner>
        <Button kind="primary" testID="value-retry" label={t('common.tryAgain')} onPress={() => void store.retry()} />
      </LoadState>
    );
  }
  const v = st.value;
  if (st.step === 'edit') return st.own ? <OwnEdit {...p} v={v} own={st.own} /> : <Edit {...p} v={v} />;
  if (st.step === 'test') return <Tests store={store} />;
  if (st.step === 'why') return <Why {...p} v={v} />;
  return <Value {...p} v={v} />;
}

/** The test, value and unit as they are stored: as written, and as said. */
function useNow(v: CorrectionValue) {
  const s = saidValue(v.valueOriginal ?? '', v.unitOriginal ?? '', usePointWords());
  return { signed: s.signed, shown: { test: testName(v), ...s.shown }, said: { test: testName(v), ...s.said } };
}
const useReportLine = (v: CorrectionValue) => { const { t } = useTranslation(); return reportTitle(t, v.docDate); };

function Picture(p: StepProps & { v: CorrectionValue; testID: string; onHidden?: (hidden: boolean) => void }) {
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const button = useRef<unknown>(null);
  const { show } = useContext(Scroller);
  useEffect(() => {
    if (p.v.noReport || p.crop.k !== 'ready' || !p.returning) return;
    p.onReturned();
    if (button.current) show({ node: button.current as ComponentRef<typeof View>, above: BUTTON_ROOM });
    focusNode({ handleOf: (n) => findNodeHandle(n as never) ?? null, setFocus: (h) => AccessibilityInfo.setAccessibilityFocus(h) }, button.current);
  }, [p.crop.k]); // eslint-disable-line react-hooks/exhaustive-deps
  if (p.v.noReport) return <Text testID="value-no-picture" style={[sc.body, { color: c.onSurface, marginBottom: space[3] }]}>{t('changes.noPicture')}</Text>;
  return (
    <View testID={p.testID}>
      <CropPicture state={p.crop} alt={t('review.crop.alt', { text: p.v.rawText })} onRetry={p.onRetryCrop} onHidden={p.onHidden}
        extra={<Button kind="text" testID={`${p.testID}-whole`} label={t('changes.wholePage')} focusRef={(node) => { button.current = node; }} onPress={p.onWhole} />} />
    </View>
  );
}

function Value(p: StepProps & { v: CorrectionValue }) {
  const radius = useRadius();
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const reg = useRegular(sc.calm);
  const value = sc.calm ? typeCalm.value : reg.type.value;
  const { v, st } = p;
  const m = readModel(t, v);
  const word = m.state === null ? null : m.state === 'high' ? t('status.high') : m.state === 'low' ? t('status.low') : m.state === 'in_range' ? t('status.inRange') : m.state === 'unclear' ? t('status.unclear') : t('status.noRange');
  const unverified = v.status === 'auto_accepted';
  const corrected = st.done || p.corrected;
  const chipSize = sc.calm ? 'calm' : 'standard';
  const report = useReportLine(v);
  // a test name the phone had to cut inside a word (large text, narrow screen) is drawn again smaller (design, section 152)
  const { cut, onTextLayout } = useWordCut(m.name);
  const may = !p.refused && st.problem !== 'refused';
  const name = process.env.EXPO_PUBLIC_PRIVACY_CONTACT_NAME?.trim();
  const stored = useNow(v);
  const [rowHidden, setRowHidden] = useState(false);
  // the title takes focus when the step opens, unless something else is to be spoken
  const [titled] = useState(() => !st.problem && !p.returning);
  const spoken = [readLabel(t, m, word, unverified), v.origin === 'manual' ? t('checkAll.typed') : null, corrected ? t('changes.corrected') : null].filter(Boolean).join(', ');
  return (
    <View>
      <Title testID="value-title" focus={titled && !st.done} tight={cut} onTextLayout={onTextLayout}>{m.name}</Title>
      {st.done ? <Shown seq={st.focusSeq}><Banner quiet testID="changes-done">{t('changes.done')}</Banner></Shown> : null}
      <Body testID="value-report">{t('changes.report', { report, name: p.personName })}</Body>
      <Picture {...p} testID="value-crop" onHidden={setRowHidden} />
      <View testID="value-read" accessible accessibilityLabel={spoken} style={{ marginVertical: space[3], padding: sc.look ? 0 : space[4], borderRadius: radius.md, backgroundColor: sc.look ? 'transparent' : c.surfaceContainer }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline' }}>
          <Text testID="value-read-value" style={{ ...asText(sc.look ? typeLook.hero : value), fontWeight: sc.look ? '400' : '700', color: c.onSurface }}>{stored.shown.value}</Text>
          <Text testID="value-read-unit" style={[sc.body, { marginLeft: space[2], color: c.onSurface }]}>{m.unit}</Text>
        </View>
        {stored.signed ? <Text testID="value-nochart" style={[sc.body, { color: c.onSurfaceVariant }]}>{t('trends.table.notDrawn')}</Text> : null}
        {m.range ? <Text testID="value-read-range" style={[sc.body, { color: c.onSurfaceVariant }]}>{m.range}</Text> : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[3], marginTop: space[2] }}>
          {m.state ? <RangeStatus hollow={unverified} state={m.state} testId="value-read-status" size={chipSize} /> : null}
          {unverified ? <StatusChip kind="unverified" testId="value-read-unverified" size={chipSize} /> : null}
          {v.origin === 'manual' ? <StatusChip kind="typed" testId="value-read" size={chipSize} /> : null}
          {corrected ? <StatusChip kind="corrected" testId={`value-read-corrected-${v.id}`} size={chipSize} /> : null}
        </View>
      </View>
      <HiddenLine hidden={rowHidden} />
      {may ? (
        <>
          <Button kind="primary" testID="value-correct" label={t('changes.correctThis')} disabled={!p.online} onPress={() => p.store.edit()} />
          {!p.online ? <Body muted testID="value-correct-offline">{t('changes.offline')}</Body> : null}
          <View testID="value-remove-ask" style={{ flexDirection: 'row', gap: space[2], marginTop: space[5] }}>
            <Text importantForAccessibility="no" accessibilityElementsHidden style={[sc.body, { color: c.onSurface }]}>{INFO}</Text>
            <Text style={[sc.body, { flex: 1, color: c.onSurface }]}>{name ? t('changes.removeAskNamed', { name }) : t('changes.removeAsk')}</Text>
          </View>
        </>
      ) : <Shown seq={st.focusSeq}><Banner quiet error testID="reason-refused">{t('changes.refused')}</Banner></Shown>}
      <DisclaimerFooter mode={sc.calm ? 'calm' : 'standard'} />
    </View>
  );
}

/** What became of the last save, on the step the person is on. */
function Problem({ st, v }: { st: CorrectionState; v: CorrectionValue }) {
  const { t } = useTranslation();
  const n = useNow(v);
  const words = () => {
    switch (st.problem) {
      case 'conflict': return <Banner quiet error testID="reason-conflict" spoken={n.signed ? tidy(t('changes.conflict', n.said)) : undefined}>{t('changes.conflict', n.shown)}</Banner>;
      case 'earlier': return <Banner quiet testID="reason-earlier" spoken={n.signed ? tidy(t('changes.earlier', n.said)) : undefined}>{t('changes.earlier', n.shown)}</Banner>;
      case 'failed': return <Banner quiet error testID="reason-failed">{t('changes.failed')}</Banner>;
      case 'unsure': return <Banner quiet error testID="reason-unsure">{t('changes.unsure')}</Banner>;
      case 'limit': return <Banner quiet error testID="reason-limit">{t('changes.limit')}</Banner>;
      case 'refused': return <Banner quiet error testID="reason-refused">{t('changes.refused')}</Banner>;
      default: return null;
    }
  };
  return st.problem ? <Shown seq={st.focusSeq}>{words()}</Shown> : null;
}

function Edit(p: StepProps & { v: CorrectionValue }) {
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const { v, st, store } = p;
  const report = useReportLine(v);
  const m = readModel(t, v);
  const [titled] = useState(() => !st.problem && !st.fieldIssue);
  const field = useRef<ComponentRef<typeof View>>(null);
  const units = allowedUnits(st.fields.markerCode ?? undefined);
  // a stored word opens letters; a stored number opens the number pad until a word is asked for
  const letters = isTextResult(v.valueOriginal ?? '') || !!st.fields.words;
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const asked = useRef(false);
  useEffect(() => {
    const node = input.current;
    if (!asked.current || !node) return;
    asked.current = false;
    // left and taken again, so that the keyboard opens with letters also when the field still has the focus
    node.blur();
    node.focus();
    focusNode({ handleOf: (n) => findNodeHandle(n as never) ?? null, setFocus: (h) => AccessibilityInfo.setAccessibilityFocus(h) }, node);
  }, [st.fields.words]);
  const test = st.fields.markerCode ? markerName(st.fields.markerCode) : testName(v);
  const label = sc.look ? fieldLabel(c) : ({ color: c.onSurface, marginTop: space[3], fontWeight: '700' } as const);
  const stored = useNow(v);
  // while words are typed ("Nil"): no sign, and a unit only where one is printed
  const inWords = wordForm({ markerCode: v.markerCode, value: v.valueOriginal ?? '', unit: v.unitOriginal ?? '' }, st.fields.value);
  const range = m.range ?? t('status.noRange');
  const appHas = [t('changes.appHas', stored.shown), range].join('\n');
  const error = st.fieldIssue === 'number' ? t('review.change.number') : st.fieldIssue === 'numberOnly' ? t('changes.numberOnly') : st.fieldIssue === 'nothing' ? t('changes.nothingChanged') : st.fieldIssue === 'test' ? t('review.change.test') : st.fieldIssue === 'word' ? t('changes.wordOnly') : st.fieldIssue === 'unit' ? t('review.change.unitMismatch', { test }) : null;
  return (
    <View>
      <Title testID="correct-title" focus={titled}>{t('changes.correctThis')}</Title>
      <Problem st={st} v={v} />
      <Body testID="correct-about">{t('changes.about', { test: testName(v), report, name: p.personName })}</Body>
      {v.noReport ? null : <Picture {...p} testID="correct-crop" />}
      <Body testID="correct-now" spoken={stored.signed ? [tidy(t('changes.appHas', stored.said)), range].join('\n') : undefined}>{appHas}</Body>
      {/* no autoFocus: the keyboard would cover the picture (contract section 3) */}
      <View ref={field} testID="correct-field-group" collapsable={false}>
        <ReviewField label={t('changes.field')} value={st.fields.value} testID="correct-field" inputRef={input} numeric={!letters} invalid={st.fieldIssue === 'number' || st.fieldIssue === 'numberOnly' || st.fieldIssue === 'word'} onChangeText={(x) => store.setValue(x)} />
        {error ? <Shown seq={st.focusSeq} from={field}><ErrorLine quiet testID="correct-field-error">{error}</ErrorLine></Shown> : null}
      </View>
      {letters ? null : <Button kind="text" compact testID="correct-word" label={t('changes.typeWord')} onPress={() => { asked.current = true; store.typeWords(); }} />}
      {inWords ? null : (
        <>
          <Text style={[sc.body, label]}>{t('changes.sign.label')}</Text>
          <View testID="correct-sign" accessibilityRole="radiogroup" accessibilityLabel={t('changes.sign.label')}>
            {st.signs.map((s) => <ChoiceRow key={s} label={signWord(t, s)} spoken={signSpoken(t, s)} selected={s === (st.fields.sign ?? '')} testID={`correct-sign-${signId(s)}`} onPress={() => store.setSign(s)} />)}
          </View>
        </>
      )}
      {inWords && !v.unitOriginal ? null : (
        <>
          <Text style={[sc.body, label]}>{t('changes.unit')}</Text>
          <View testID="correct-unit" accessibilityRole="radiogroup" accessibilityLabel={t('changes.unit')}>
            {st.fields.unit === null && units.length > 0 ? <Body muted testID="correct-unit-choose">{t('changes.chooseUnit')}</Body> : null}
            {units.map((u) => <ChoiceRow key={u} label={u} selected={u === st.fields.unit} testID={`correct-unit-${u}`} onPress={() => store.setUnit(u)} />)}
          </View>
        </>
      )}
      <Text style={[sc.body, label]}>{t('changes.test')}</Text>
      <Button kind="outlined" testID="correct-test" label={test} hint={t('changes.test')} onPress={() => store.openTests()} />
      <Body muted testID="correct-range-note">{t('changes.rangeNote')}</Body>
      <Button kind="primary" testID="correct-next" label={t('changes.next')} onPress={() => { store.next(); }} />
      <Button kind="text" testID="correct-cancel" label={t('common.cancel')} onPress={() => { store.back(); }} />
    </View>
  );
}

/** STORY-134 (STORY-127): the same step for a test that is not in the list: its name, value, unit and range as the paper prints them. */
function OwnEdit(p: StepProps & { v: CorrectionValue; own: OwnTestFields }) {
  const { t } = useTranslation();
  const { v, st, store, own } = p;
  const report = useReportLine(v);
  const m = readModel(t, v);
  const stored = useNow(v);
  const { nothing, ...issues } = st.ownIssues ?? {};
  const wrong = Object.keys(issues).length > 0;
  const [titled] = useState(() => !st.problem && !wrong);
  const fields = useRef<ComponentRef<typeof View>>(null);
  const form = { use: 'own' as const, markerCode: null, ...own };
  const words = fieldWords(t, form, issues);
  // each field says what is wrong itself (an alert); the fields are brought on screen, as "Next" is under them
  const { show } = useContext(Scroller);
  useEffect(() => { if (wrong && fields.current) show({ node: fields.current, above: 0 }); }, [st.focusSeq, wrong, show]);
  const range = m.range ?? t('status.noRange');
  return (
    <View>
      <Title testID="correct-title" focus={titled}>{t('changes.correctThis')}</Title>
      <Problem st={st} v={v} />
      <Body testID="correct-about">{t('changes.about', { test: testName(v), report, name: p.personName })}</Body>
      {v.noReport ? null : <Picture {...p} testID="correct-crop" />}
      <Body testID="correct-now" spoken={stored.signed ? [tidy(t('changes.appHas', stored.said)), range].join('\n') : undefined}>{[t('changes.appHas', stored.shown), range].join('\n')}</Body>
      <View ref={fields} collapsable={false}>
        {nothing ? <Shown seq={st.focusSeq} from={fields}><ErrorLine quiet testID="correct-own-nothing">{t('changes.nothingChanged')}</ErrorLine></Shown> : null}
        <PaperField id="correct-own-name" label={t('checkAll.form.name')} value={own.name} max={OWN_NAME_MAX} error={words.name} onChange={(name) => store.setOwn({ name })} />
        <ReadingFields id="correct-own" form={form} issues={issues} set={({ value, unit, range: printed }) => store.setOwn({ ...(value === undefined ? {} : { value }), ...(unit === undefined ? {} : { unit }), ...(printed === undefined ? {} : { range: printed }) })} />
      </View>
      <Button kind="outlined" testID="correct-test" label={t('checkAll.form.choose')} onPress={() => store.openTests()} />
      <Button kind="primary" testID="correct-next" label={t('changes.next')} onPress={() => { store.next(); }} />
      <Button kind="text" testID="correct-cancel" label={t('common.cancel')} onPress={() => { store.back(); }} />
    </View>
  );
}

function Tests({ store }: { store: CorrectionStore }) {
  const radius = useRadius();
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const [query, setQuery] = useState('');
  return (
    <View>
      <Title testID="correct-test-title" focus>{t('changes.test')}</Title>
      <ReviewField label={t('changes.testSearch')} value={query} testID="correct-test-search" onChangeText={setQuery} />
      {query.trim() !== '' && testOptions(query).length === 0 ? <Body muted testID="correct-test-none">{t('review.unread.noMatch')}</Body> : null}
      {testOptions(query).map((o) => (
        <Pressable key={o.code} accessibilityRole="button" accessibilityLabel={o.name} testID={`correct-test-option-${o.code}`} {...stillPress(() => store.chooseTest(o.code))}
          style={{ minHeight: sc.calm ? size.targetCalm : size.target, justifyContent: 'center', paddingHorizontal: space[3], marginTop: space[1], borderRadius: radius.md, backgroundColor: c.surfaceContainer, ...(sc.look ? { ...flatRow, marginTop: 0 } : null) }}>
          <Text style={[sc.body, { color: c.onSurface }]}>{o.name}</Text>
        </Pressable>
      ))}
      <Button kind="outlined" testID="correct-test-keep" label={t('checkAll.form.keep')} onPress={() => store.editOwn()} />
    </View>
  );
}

function Why(p: StepProps & { v: CorrectionValue }) {
  const radius = useRadius();
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const { v, st, store } = p;
  const report = useReportLine(v);
  const n = useNow(v);
  const point = usePointWords();
  const [titled] = useState(() => !st.problem && !st.reasonIssue);
  const reasonField = useRef<ComponentRef<typeof View>>(null);
  const words: Record<ReasonCode, string> = { read_wrong: t('changes.reason.read_wrong'), typed_wrong: t('changes.reason.typed_wrong'), lab_corrected: t('changes.reason.lab_corrected'), other: t('changes.reason.other') };
  const own = st.own ?? null;
  const after = own ? { value: own.value.trim(), unit: own.unit.trim() } : afterCorrection({ markerCode: v.markerCode, value: v.valueOriginal ?? '', unit: v.unitOriginal ?? '' }, st.fields);
  const next = saidValue(after.value, after.unit, point);
  const line = (x: { value: string; unit: string }) => `${x.value} ${x.unit}`.trim();
  const from = line(n.shown);
  const to = line(next.shown);
  const what = { report, name: p.personName };
  const issue = st.reasonIssue;
  const error = !issue ? null : issue.kind === 'missing' ? t('changes.reasonMissing') : issue.kind === 'short' ? t('changes.reasonShort') : t('changes.reasonLong', { count: issue.over });
  const length = reasonLength(st.reasonText);
  const left = Math.max(0, REASON_MAX - length);
  const leftWords = t('changes.left', { count: left });
  const counting = st.reasonCode === 'other' && length >= REASON_COUNT_FROM;
  useEffect(() => { if (counting && (left === 20 || left === 0)) AccessibilityInfo.announceForAccessibility(leftWords); }, [counting, left, leftWords]);
  const blocked = !p.online || st.saving;
  return (
    <View>
      <Title testID="reason-title" focus={titled}>{t('changes.why')}</Title>
      <Problem st={st} v={v} />
      <Body testID="reason-what" spoken={n.signed ? tidy(t('changes.what', { ...n.said, ...what })) : undefined}>{tidy(t('changes.what', { ...n.shown, ...what }))}</Body>
      <View testID="reason-effect" accessibilityLiveRegion="polite">
        {from !== to ? <Body spoken={n.signed || next.signed ? t('changes.fromTo', { from: line(n.said), to: line(next.said) }) : undefined}>{t('changes.fromTo', { from, to })}</Body> : null}
        {own ? (own.name.trim() !== n.shown.test ? <Body>{t('changes.fromToTest', { from: n.shown.test, to: own.name.trim() })}</Body> : null)
          : st.fields.markerCode && st.fields.markerCode !== v.markerCode ? <Body>{t('changes.fromToTest', { from: n.shown.test, to: markerName(st.fields.markerCode) })}</Body> : null}
        <Body testID="reason-kept">{t('changes.keptNote')}</Body>
      </View>
      {error && issue?.kind === 'missing' ? <Shown seq={st.focusSeq}><ErrorLine quiet testID="reason-error">{error}</ErrorLine></Shown> : null}
      <View accessibilityRole="radiogroup" accessibilityLabel={t('changes.why')}>
        {REASON_CODES.map((code) => <RadioRow key={code} title={words[code]} checked={st.reasonCode === code} testID={`reason-option-${code}`} onPress={() => { if (!st.saving) store.setReason(code); }} />)}
      </View>
      {st.reasonCode === 'other' ? (
        <View ref={reasonField} testID="reason-text-group" collapsable={false}>
          <Text style={[sc.body, { color: c.onSurface, marginTop: space[3], marginBottom: space[1], fontWeight: '700' }, sc.look ? { ...fieldLabel(c), fontWeight: '400' } : null]}>{t('changes.reasonText')}</Text>
          <ScrollOverField>
            <FocusOnOpen open>
              <TextInput
                testID="reason-text" accessibilityLabel={t('changes.reasonText')} value={st.reasonText} onChangeText={(x) => store.setReasonText(x)} multiline editable={!st.saving} autoComplete="off" importantForAutofill="no"
                style={{ minHeight: sc.buttonMin, maxHeight: 4 * sc.body.lineHeight, fontSize: sc.body.fontSize, color: c.onSurface, borderRadius: radius.sm, borderWidth: 2, borderColor: issue && issue.kind !== 'missing' ? c.error : c.outline, ...(sc.look ? fieldBox(c, !!issue && issue.kind !== 'missing') : null), paddingHorizontal: space[3], textAlignVertical: 'top' }}
              />
            </FocusOnOpen>
          </ScrollOverField>
          <Text testID="reason-text-note" style={[sc.body, { color: c.onSurfaceVariant, marginTop: space[1] }]}>{t('changes.reasonNote')}</Text>
          {counting ? <Text testID="reason-text-left" style={[sc.body, { color: c.onSurfaceVariant }]}>{leftWords}</Text> : null}
          {error && issue?.kind !== 'missing' ? <Shown seq={st.focusSeq} from={reasonField}><ErrorLine quiet testID="reason-text-error">{error}</ErrorLine></Shown> : null}
        </View>
      ) : null}
      <Button kind="primary" testID="reason-save" label={st.saving ? t('changes.saving') : t('changes.save')} disabled={blocked} onPress={() => { if (!blocked) void store.save(); }} />
      {!p.online ? <Body muted testID="reason-offline">{t('changes.offline')}</Body> : null}
      <Button kind="text" testID="reason-cancel" label={t('common.cancel')} disabled={st.saving} onPress={() => { store.back(); }} />
    </View>
  );
}

const ZOOMS = [1, 2, 3] as const;
/** "Open full page": the whole stored page with the row marked, over the sheet; Back returns to it. */
function WholePage({ crop, value }: { crop: CropState; value: CorrectionValue | null }) {
  const { t } = useTranslation();
  const [step, setStep] = useState(0);
  const [w, setW] = useState(0);
  if (crop.k !== 'ready' || !value) return <Body testID="value-page-failed" live>{t('review.crop.failed')}</Body>;
  const { pic } = crop;
  return (
    <View testID="value-page" onLayout={(e) => setW(Math.floor(e.nativeEvent.layout.width))}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[3], marginBottom: space[2] }}>
        <SignButton sign="bigger" name={t('review.crop.bigger')} testID="value-page-bigger" disabled={step >= ZOOMS.length - 1} onPress={() => setStep((s) => Math.min(ZOOMS.length - 1, s + 1))} />
        <SignButton sign="smaller" name={t('review.crop.smaller')} testID="value-page-smaller" disabled={step <= 0} onPress={() => setStep((s) => Math.max(0, s - 1))} />
      </View>
      {w > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={step > 0}>
          <View style={{ width: w * (ZOOMS[step] ?? 1) }}><PageImage uri={pic.uri} privateDir={pic.privateDir} alt={t('review.crop.alt', { text: value.rawText })} highlight={pic.row} /></View>
        </ScrollView>
      ) : null}
    </View>
  );
}
