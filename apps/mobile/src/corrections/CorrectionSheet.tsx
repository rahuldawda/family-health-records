// STORY-114 (design contract CORRECTIONS.md, v1): one full-height sheet, "value -> correct -> why". What is drawn comes from core's store; what is typed is held in memory only and is gone with
// the sheet. The window is a Modal's own: it takes FLAG_SECURE from the screen under it (ReactModalHostView) and it is not resized for the keyboard, hence KeyboardSafe.
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentRef, type ReactNode } from 'react';
import { AccessibilityInfo, findNodeHandle, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { REASON_CODES, REASON_COUNT_FROM, REASON_MAX, allowedUnits, correctedValue, createCorrection, markerName, reasonLength, testOptions, type CorrectionState, type CorrectionStore, type CorrectionValue, type ReasonCode } from '@fhr/core';
import { radius, size, space } from '@fhr/ui';
import { DisclaimerFooter } from '../DisclaimerFooter.tsx';
import { KeyboardSafe } from '../keyboard-safe.tsx';
import { BackButton, Banner, Body, Button, RadioRow, Title, useColors, useScale } from '../kit.tsx';
import { PageImage } from '../pages/PageImage.tsx';
import { RangeStatus, StatusChip } from '../RangeStatus.tsx';
import { reviewApi } from '../review/api.ts';
import { ChoiceRow, ErrorLine, ReviewField } from '../review/fields.tsx';
import { CropPicture, useCrop, type CropState } from '../review/parts.tsx';
import { createPictures } from '../review/pictures.ts';
import { readModel, reportTitle, testName } from '../review/words.ts';
import { focusNode } from '../upload/focus.ts';
import { usePointWords } from '../trends/words.ts';
import { correctionsApi } from './api.ts';
import { saidValue, signId, signSpoken, signWord, tidy } from './words.ts';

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

export function CorrectionSheet(p: CorrectionSheetProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const store = useMemo(() => createCorrection({ api: correctionsApi, token: p.token }), [p.token]);
  const pictures = useMemo(() => createPictures(reviewApi, p.token), [p.token]);
  const st = useSyncExternalStore(store.subscribe, store.state, store.state);
  const [whole, setWhole] = useState(false);
  const [retry, setRetry] = useState(0);
  // kept here: the store forgets the problem when the person steps back
  const [refused, setRefused] = useState(false);
  useEffect(() => { void store.open(p.valueId); }, [store, p.valueId]);
  useEffect(() => () => { store.dispose(); void pictures.dispose(); }, [store, pictures]);
  const crop = useCrop(pictures, st.value && !st.value.noReport ? st.value : null, retry);
  const told = useRef(0);
  useEffect(() => { if (st.saved > told.current) { told.current = st.saved; p.onSaved(); } }, [st.saved]); // eslint-disable-line react-hooks/exhaustive-deps
  if (st.problem === 'refused' && !refused) setRefused(true);
  useEffect(() => { if (st.problem === 'refused') p.onRefused(); }, [st.problem]); // eslint-disable-line react-hooks/exhaustive-deps
  // one step back inside the sheet, then closed (NAVIGATION: a sheet is not a level)
  const back = () => { if (whole) { setWhole(false); return; } if (!store.back()) p.onClose(); };
  return (
    <Modal transparent animationType="slide" visible onRequestClose={back}>
      <KeyboardSafe style={{ backgroundColor: c.surface }}>
        <View testID="value-sheet" accessibilityViewIsModal style={{ flex: 1, paddingTop: insets.top + space[2], paddingLeft: insets.left, paddingRight: insets.right }}>
          <View style={{ paddingHorizontal: space[4] }}>
            <BackButton testID={whole ? 'value-page-back' : 'value-back'} onPress={back} />
          </View>
          {/* a new scroll area for each step, so each opens at its top */}
          <ScrollView key={whole ? 'page' : st.step} testID="value-scroll" keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: space[4], paddingBottom: insets.bottom + space[5] }}>
            {whole ? <WholePage crop={crop} value={st.value} /> : <Steps {...p} refused={refused} st={st} store={store} crop={crop} onRetryCrop={() => setRetry((n) => n + 1)} onWhole={() => setWhole(true)} />}
          </ScrollView>
        </View>
      </KeyboardSafe>
    </Modal>
  );
}

type StepProps = CorrectionSheetProps & { st: CorrectionState; store: CorrectionStore; crop: CropState; onRetryCrop: () => void; onWhole: () => void; refused: boolean };

function Steps(p: StepProps) {
  const { t } = useTranslation();
  const { st, store } = p;
  if (st.status === 'loading') return <Body testID="value-loading" live>{t('changes.loading')}</Body>;
  if (st.status === 'gone') return <Body testID="value-gone" live>{t('changes.gone')}</Body>;
  if (st.status !== 'ready' || !st.value) {
    return (
      <View>
        <Banner error testID={st.status === 'offline' ? 'value-offline' : 'value-error'}>{st.status === 'offline' ? t('changes.offline') : t('common.loadFailed')}</Banner>
        <Button kind="primary" testID="value-retry" label={t('common.tryAgain')} onPress={() => void store.retry()} />
      </View>
    );
  }
  const v = st.value;
  if (st.step === 'edit') return <Edit {...p} v={v} />;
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

function Picture(p: StepProps & { v: CorrectionValue; testID: string }) {
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  if (p.v.noReport) return <Text testID="value-no-picture" style={[sc.body, { color: c.onSurface, marginBottom: space[3] }]}>{t('changes.noPicture')}</Text>;
  return (
    <View testID={p.testID}>
      <CropPicture state={p.crop} alt={t('review.crop.alt', { text: p.v.rawText })} onRetry={p.onRetryCrop} />
      {p.crop.k === 'ready' ? <Button kind="text" testID={`${p.testID}-whole`} label={t('changes.wholePage')} onPress={p.onWhole} /> : null}
    </View>
  );
}

function Value(p: StepProps & { v: CorrectionValue }) {
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const { v, st } = p;
  const m = readModel(t, v);
  const word = m.state === 'high' ? t('status.high') : m.state === 'low' ? t('status.low') : m.state === 'in_range' ? t('status.inRange') : t('status.noRange');
  const unverified = v.status === 'auto_accepted';
  const corrected = st.done || p.corrected;
  const chipSize = sc.calm ? 'calm' : 'standard';
  const report = useReportLine(v);
  const may = !p.refused && st.problem !== 'refused';
  const name = process.env.EXPO_PUBLIC_PRIVACY_CONTACT_NAME?.trim();
  const done = t('changes.done');
  useEffect(() => { if (st.done) AccessibilityInfo.announceForAccessibility(done); }, [st.done, done]);
  const stored = useNow(v);
  const spoken = [`${stored.said.value} ${stored.said.unit}`.trim(), word, m.range, unverified ? t('status.unverified') : null, corrected ? t('changes.corrected') : null].filter(Boolean).join(', ');
  return (
    <View>
      <Title testID="value-title" focus>{m.name}</Title>
      {st.done ? <View accessibilityLiveRegion="polite"><Banner testID="changes-done">{done}</Banner></View> : null}
      <Body testID="value-report">{t('changes.report', { report, name: p.personName })}</Body>
      <Picture {...p} testID="value-crop" />
      <View testID="value-read" accessible accessibilityLabel={spoken} style={{ marginVertical: space[3], padding: space[4], borderRadius: radius.md, backgroundColor: c.surfaceContainer }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline' }}>
          <Text testID="value-read-value" style={{ fontSize: sc.calm ? 44 : 36, lineHeight: sc.calm ? 52 : 44, fontWeight: '700', color: c.onSurface }}>{stored.shown.value}</Text>
          <Text testID="value-read-unit" style={[sc.body, { marginLeft: space[2], color: c.onSurface }]}>{m.unit}</Text>
        </View>
        {stored.signed ? <Text testID="value-nochart" style={[sc.body, { color: c.onSurfaceVariant }]}>{t('trends.table.notDrawn')}</Text> : null}
        {m.range ? <Text testID="value-read-range" style={[sc.body, { color: c.onSurfaceVariant }]}>{m.range}</Text> : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[3], marginTop: space[2] }}>
          <RangeStatus state={m.state} testId="value-read-status" size={chipSize} />
          {unverified ? <StatusChip kind="unverified" testId="value-read-unverified" size={chipSize} /> : null}
          {corrected ? <StatusChip kind="corrected" testId={`value-read-corrected-${v.id}`} size={chipSize} /> : null}
        </View>
      </View>
      {may ? (
        <>
          <Button kind="primary" testID="value-correct" label={t('changes.correctThis')} disabled={!p.online} onPress={() => p.store.edit()} />
          {!p.online ? <Body muted testID="value-correct-offline">{t('changes.offline')}</Body> : null}
          <View testID="value-remove-ask" style={{ flexDirection: 'row', gap: space[2], marginTop: space[5] }}>
            <Text importantForAccessibility="no" accessibilityElementsHidden style={[sc.body, { color: c.onSurface }]}>{INFO}</Text>
            <Text style={[sc.body, { flex: 1, color: c.onSurface }]}>{name ? t('changes.removeAskNamed', { name }) : t('changes.removeAsk')}</Text>
          </View>
        </>
      ) : <Banner error testID="reason-refused">{t('changes.refused')}</Banner>}
      <DisclaimerFooter mode={sc.calm ? 'calm' : 'standard'} />
    </View>
  );
}

/** What became of the last save, on the step the person is on. */
function Problem({ st, v }: { st: CorrectionState; v: CorrectionValue }) {
  const { t } = useTranslation();
  const n = useNow(v);
  switch (st.problem) {
    case 'conflict': return <Banner error testID="reason-conflict" spoken={n.signed ? tidy(t('changes.conflict', n.said)) : undefined}>{t('changes.conflict', n.shown)}</Banner>;
    case 'earlier': return <Banner testID="reason-earlier" spoken={n.signed ? tidy(t('changes.earlier', n.said)) : undefined}>{t('changes.earlier', n.shown)}</Banner>;
    case 'failed': return <Banner error testID="reason-failed">{t('changes.failed')}</Banner>;
    case 'unsure': return <Banner error testID="reason-unsure">{t('changes.unsure')}</Banner>;
    case 'limit': return <Banner error testID="reason-limit">{t('changes.limit')}</Banner>;
    case 'refused': return <Banner error testID="reason-refused">{t('changes.refused')}</Banner>;
    default: return null;
  }
}

function Edit(p: StepProps & { v: CorrectionValue }) {
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const { v, st, store } = p;
  const report = useReportLine(v);
  const m = readModel(t, v);
  const units = allowedUnits(st.fields.markerCode ?? undefined);
  const test = st.fields.markerCode ? markerName(st.fields.markerCode) : testName(v);
  const label = { color: c.onSurface, marginTop: space[3], fontWeight: '600' } as const;
  const stored = useNow(v);
  const range = m.range ?? t('status.noRange');
  const appHas = [t('changes.appHas', stored.shown), range].join('\n');
  const error = st.fieldIssue === 'number' ? t('review.change.number') : st.fieldIssue === 'numberOnly' ? t('changes.numberOnly') : st.fieldIssue === 'nothing' ? t('changes.nothingChanged') : st.fieldIssue === 'test' ? t('review.change.test') : st.fieldIssue === 'unit' ? t('review.change.unitMismatch', { test }) : null;
  return (
    <View>
      <Title testID="correct-title" focus>{t('changes.correctThis')}</Title>
      <Problem st={st} v={v} />
      <Body testID="correct-about">{t('changes.about', { test: testName(v), report, name: p.personName })}</Body>
      {v.noReport ? null : <Picture {...p} testID="correct-crop" />}
      <Body testID="correct-now" spoken={stored.signed ? [tidy(t('changes.appHas', stored.said)), range].join('\n') : undefined}>{appHas}</Body>
      {/* no autoFocus: the keyboard would cover the picture (contract section 3) */}
      <ReviewField label={t('changes.field')} value={st.fields.value} testID="correct-field" numeric invalid={st.fieldIssue === 'number' || st.fieldIssue === 'numberOnly'} onChangeText={(x) => store.setValue(x)} />
      {error ? <FocusedError testID="correct-field-error" seq={st.focusSeq}>{error}</FocusedError> : null}
      <Text style={[sc.body, label]}>{t('changes.sign.label')}</Text>
      <View testID="correct-sign" accessibilityRole="radiogroup" accessibilityLabel={t('changes.sign.label')}>
        {st.signs.map((s) => <ChoiceRow key={s} label={signWord(t, s)} spoken={signSpoken(t, s)} selected={s === (st.fields.sign ?? '')} testID={`correct-sign-${signId(s)}`} onPress={() => store.setSign(s)} />)}
      </View>
      <Text style={[sc.body, label]}>{t('changes.unit')}</Text>
      <View testID="correct-unit" accessibilityRole="radiogroup" accessibilityLabel={t('changes.unit')}>
        {st.fields.unit === null && units.length > 0 ? <Body muted testID="correct-unit-choose">{t('changes.chooseUnit')}</Body> : null}
        {units.map((u) => <ChoiceRow key={u} label={u} selected={u === st.fields.unit} testID={`correct-unit-${u}`} onPress={() => store.setUnit(u)} />)}
      </View>
      <Text style={[sc.body, label]}>{t('changes.test')}</Text>
      <Button kind="outlined" testID="correct-test" label={test} hint={t('changes.test')} onPress={() => store.openTests()} />
      <Body muted testID="correct-range-note">{t('changes.rangeNote')}</Body>
      <Button kind="primary" testID="correct-next" label={t('changes.next')} onPress={() => { store.next(); }} />
      <Button kind="text" testID="correct-cancel" label={t('common.cancel')} onPress={() => { store.back(); }} />
    </View>
  );
}

/** An error next to its field; TalkBack focus goes to it each time it is found again. */
function FocusedError({ children, testID, seq }: { children: ReactNode; testID: string; seq: number }) {
  const ref = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => { focusNode({ handleOf: (n) => findNodeHandle(n as never) ?? null, setFocus: (h) => AccessibilityInfo.setAccessibilityFocus(h) }, ref.current); }, [seq]);
  return <View ref={ref} collapsable={false}><ErrorLine testID={testID}>{children}</ErrorLine></View>;
}

function Tests({ store }: { store: CorrectionStore }) {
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
        <Pressable key={o.code} accessibilityRole="button" accessibilityLabel={o.name} testID={`correct-test-option-${o.code}`} onPress={() => store.chooseTest(o.code)}
          style={{ minHeight: sc.calm ? size.targetCalm : size.target, justifyContent: 'center', paddingHorizontal: space[3], marginTop: space[1], borderRadius: radius.md, backgroundColor: c.surfaceContainer }}>
          <Text style={[sc.body, { color: c.onSurface }]}>{o.name}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function Why(p: StepProps & { v: CorrectionValue }) {
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const { v, st, store } = p;
  const report = useReportLine(v);
  const n = useNow(v);
  const point = usePointWords();
  const words: Record<ReasonCode, string> = { read_wrong: t('changes.reason.read_wrong'), typed_wrong: t('changes.reason.typed_wrong'), lab_corrected: t('changes.reason.lab_corrected'), other: t('changes.reason.other') };
  const next = saidValue(correctedValue(v.valueOriginal ?? '', st.fields), st.fields.unit ?? '', point);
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
      <Title testID="reason-title" focus>{t('changes.why')}</Title>
      <Problem st={st} v={v} />
      <Body testID="reason-what" spoken={n.signed ? tidy(t('changes.what', { ...n.said, ...what })) : undefined}>{t('changes.what', { ...n.shown, ...what })}</Body>
      <View testID="reason-effect" accessibilityLiveRegion="polite">
        {from !== to ? <Body spoken={n.signed || next.signed ? t('changes.fromTo', { from: line(n.said), to: line(next.said) }) : undefined}>{t('changes.fromTo', { from, to })}</Body> : null}
        {st.fields.markerCode && st.fields.markerCode !== v.markerCode ? <Body>{t('changes.fromToTest', { from: n.shown.test, to: markerName(st.fields.markerCode) })}</Body> : null}
        <Body testID="reason-kept">{t('changes.keptNote')}</Body>
      </View>
      {error && issue?.kind === 'missing' ? <FocusedError testID="reason-error" seq={st.focusSeq}>{error}</FocusedError> : null}
      <View accessibilityRole="radiogroup" accessibilityLabel={t('changes.why')}>
        {REASON_CODES.map((code) => <RadioRow key={code} title={words[code]} checked={st.reasonCode === code} testID={`reason-option-${code}`} onPress={() => { if (!st.saving) store.setReason(code); }} />)}
      </View>
      {st.reasonCode === 'other' ? (
        <View>
          <Text style={[sc.body, { color: c.onSurface, marginTop: space[3], marginBottom: space[1], fontWeight: '600' }]}>{t('changes.reasonText')}</Text>
          <TextInput
            testID="reason-text" accessibilityLabel={t('changes.reasonText')} value={st.reasonText} onChangeText={(x) => store.setReasonText(x)} autoFocus multiline editable={!st.saving} autoComplete="off" importantForAutofill="no"
            style={{ minHeight: sc.calm ? size.targetCalm : size.targetMain, maxHeight: 4 * sc.body.lineHeight, fontSize: sc.body.fontSize, color: c.onSurface, borderRadius: radius.sm, borderWidth: 2, borderColor: issue && issue.kind !== 'missing' ? c.error : c.outline, paddingHorizontal: space[3], textAlignVertical: 'top' }}
          />
          <Text testID="reason-text-note" style={[sc.body, { color: c.onSurfaceVariant, marginTop: space[1] }]}>{t('changes.reasonNote')}</Text>
          {counting ? <Text testID="reason-text-left" style={[sc.body, { color: c.onSurfaceVariant }]}>{leftWords}</Text> : null}
          {error && issue?.kind !== 'missing' ? <FocusedError testID="reason-text-error" seq={st.focusSeq}>{error}</FocusedError> : null}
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
        <Button kind="outlined" testID="value-page-bigger" label={t('review.crop.bigger')} disabled={step >= ZOOMS.length - 1} onPress={() => setStep((s) => Math.min(ZOOMS.length - 1, s + 1))} />
        <Button kind="outlined" testID="value-page-smaller" label={t('review.crop.smaller')} disabled={step <= 0} onPress={() => setStep((s) => Math.max(0, s - 1))} />
      </View>
      {w > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={step > 0}>
          <View style={{ width: w * (ZOOMS[step] ?? 1) }}><PageImage uri={pic.uri} privateDir={pic.privateDir} alt={t('review.crop.alt', { text: value.rawText })} highlight={pic.row} /></View>
        </ScrollView>
      ) : null}
    </View>
  );
}
