import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { AccessibilityInfo, findNodeHandle, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { EMPTY_FORM, alreadyOnReport, boxFromStored, checkReading, knownTestsNamed, markerName, ownTestOptions, testOptions, type AddAnswer, type ChartRow, type FieldIssues, type NewReading, type PaperForm, type ReviewValue } from '@fhr/core';
import { space } from '@fhr/ui';
import { chartApi } from '../../trends/chart-api.ts';
import { DisclaimerFooter } from '../../DisclaimerFooter.tsx';
import { FullScreen } from '../../FullScreen.tsx';
import { newId } from '../../new-id.ts';
import { BackButton, Banner, Body, Button, Screen, Title, useColors, useScale } from '../../kit.tsx';
import { Text } from '../../text.tsx';
import { useUnsavedWork } from '../../unsaved-work.ts';
import { focusNode } from '../../upload/focus.ts';
import { reviewApi } from '../api.ts';
import type { Pictures } from '../pictures.ts';
import { testName } from '../words.ts';
import { PagePicture } from './PagePicture.tsx';
import { ReadingFields, TestSearch, type TestChoice } from './PaperFields.tsx';
import { fieldWords } from './words.ts';

type Refusal = Exclude<AddAnswer, { ok: true }>['kind'];
type Box = { x: number; y: number; w: number; h: number };
const OWN = 'own-';
const boxOf = (v: ReviewValue): Box | null => { const b = boxFromStored(v.bbox); return b ? { x: b[0], y: b[1], w: b[2] - b[0], h: b[3] - b[1] } : null; };

/**
 * "Add a missing value" (STORY-127 AC10): the page with a tick beside each row that is in the app, and the form of the row that is not. It saves at once, and the value is shown as "Typed by hand". The frame comes when
 * the person presses a row, and fills in nothing. What is typed is kept in memory only.
 */
export function MissingValue(p: {
  pictures: Pictures; documentId: string; pages: number | null; values: readonly ReviewValue[]; personId: string; token: () => Promise<string | null>; online: boolean;
  /** What stands beside Back: the page this was opened from. */ page: string; onBack: () => void; /** A value was added: what is behind reads the report again. */ onSaved: () => void;
}) {
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const [form, setForm] = useState<PaperForm>(EMPTY_FORM);
  const [issues, setIssues] = useState<FieldIssues>({});
  const [pageNo, setPageNo] = useState(1);
  const [row, setRow] = useState<Box | null>(null);
  const [twice, setTwice] = useState<{ reading: NewReading; same: ReviewValue } | null>(null);
  const [at, setAt] = useState<'form' | 'saving' | 'saved'>('form');
  const [refusal, setRefusal] = useState<Refusal | null>(null);
  useUnsavedWork(at === 'saving' || (at === 'form' && (Object.keys(EMPTY_FORM) as (keyof PaperForm)[]).some((k) => form[k] !== EMPTY_FORM[k])));
  // one id for each form: the same value sent again after a lost answer is not added twice
  const id = useRef('');
  const [own, setOwn] = useState<readonly ChartRow[]>([]);
  const { token, personId } = p;
  useEffect(() => {
    let live = true;
    void (async () => { const tk = await token(); const r = tk ? await chartApi.chartValues(tk, personId, null) : null; if (live && r?.ok) setOwn(r.rows.filter((x) => x.profile_id === personId && x.own_test_name)); })().catch(() => undefined);
    return () => { live = false; };
  }, [token, personId]);
  const words = fieldWords(t, form, issues);
  const ownNames = useMemo(() => [...new Map(ownTestOptions(own, form.name).map((o) => [o.name, o] as const)).values()].slice(0, 10), [own, form.name]);
  const options: TestChoice[] = form.name.trim() === '' ? [] : [...testOptions(form.name).slice(0, 12).map((o) => ({ key: o.code, name: o.name })), ...ownNames.map((o, i) => ({ key: `${OWN}${i}`, name: o.name, note: o.unit }))];
  const known = form.use === 'listed' || ownNames.some((o) => o.name === form.name) || knownTestsNamed(form.name).length > 0;
  const pick = (key: string) => {
    setIssues({});
    const mine = key.startsWith(OWN) ? ownNames[Number(key.slice(OWN.length))] : undefined;
    setForm((f) => (mine ? { ...f, use: 'own', markerCode: null, name: mine.name } : { ...f, use: 'listed', markerCode: key, name: markerName(key) }));
  };
  const message = useRef<ComponentRef<typeof Text>>(null);
  useEffect(() => { if (at === 'saved' || twice) setTimeout(() => focusNode({ handleOf: (n) => findNodeHandle(n as never) ?? null, setFocus: (h) => AccessibilityInfo.setAccessibilityFocus(h) }, message.current), 100); }, [at, twice]);

  const send = async (reading: NewReading) => {
    setTwice(null); setRefusal(null); setAt('saving');
    const tk = await token().catch(() => null);
    const add = async (): Promise<AddAnswer> => { id.current ||= newId(); return tk ? await reviewApi.addReading(tk, { valueId: id.current, documentId: p.documentId, pageNo }, reading) : { ok: false, kind: 'signed_out' }; };
    let r = await add();
    // the id belongs to a value that was sent before, whose answer was lost, and the person has changed the form since. That value is on the report: it is read again, so that the same test is not added twice unasked
    if (!r.ok && r.kind === 'gone' && tk) {
      id.current = '';
      const now = await reviewApi.ofReport(tk, p.documentId).catch(() => null);
      const same = now?.ok ? alreadyOnReport(now.values, reading)[0] : undefined;
      if (same) { setTwice({ reading, same }); setAt('form'); p.onSaved(); return; }
      r = now?.ok ? await add() : { ok: false, kind: 'failed' };
    }
    if (!r.ok) { setRefusal(r.kind); setAt('form'); return; }
    id.current = '';
    setAt('saved');
    p.onSaved();
  };
  const save = () => {
    if (!p.online || at === 'saving') return;
    const ok = checkReading(form);
    if (!ok.ok) { setIssues(ok.issues); return; }
    const same = alreadyOnReport(p.values, ok.reading)[0];
    if (same) { setTwice({ reading: ok.reading, same }); return; }
    void send(ok.reading);
  };
  const again = () => { setForm(EMPTY_FORM); setIssues({}); setRow(null); setAt('form'); };
  const inApp = p.values.filter((v) => v.pageNo === pageNo).map(boxOf).filter((b): b is Box => b !== null);
  const placed = p.values.some((v) => boxOf(v) !== null);
  const failed = refusal === null ? null : refusal === 'rate_limited' ? t('checkAll.tooMany') : refusal === 'not_allowed' ? t('review.refused') : t('review.saveFailed');
  const footer = at === 'saved' ? <Button kind="primary" testID="missing-another" label={t('checkAll.missing.another')} onPress={again} /> : twice ? (
    <>
      <Button kind="primary" testID="missing-save-both" label={t('checkAll.missing.both')} disabled={!p.online} onPress={() => void send(twice.reading)} />
      <Button kind="text" testID="missing-twice-cancel" label={t('common.cancel')} onPress={() => setTwice(null)} />
    </>
  ) : (
    <>
      {failed ? <Banner error testID="missing-failed">{failed}</Banner> : null}
      {p.online ? null : <Body testID="missing-offline" muted live>{t('review.offline')}</Body>}
      <Button kind="primary" testID="missing-save" label={at === 'saving' ? t('review.saving') : t('review.unread.save')} disabled={!p.online || at === 'saving'} onPress={save} />
    </>
  );
  return (
    <FullScreen onBack={p.onBack}>
      <Screen header={<BackButton testID="missing-back" onPress={p.onBack} page={p.page} />} footer={footer}>
        <Title testID="missing-title" focus>{t('checkAll.missing.add')}</Title>
        {at === 'saved' ? <Text ref={message} testID="missing-saved" accessibilityLiveRegion="polite" style={{ ...sc.body, color: c.ink, marginTop: space[3] }}>{t('checkAll.missing.saved')}</Text>
          : twice ? <Text ref={message} testID="missing-twice" accessibilityLiveRegion="assertive" style={{ ...sc.body, color: c.ink, marginTop: space[3] }}>{t('checkAll.missing.twice', { test: testName(twice.same), value: [twice.same.valueOriginal, twice.same.unitOriginal].filter(Boolean).join(' ') })}</Text> : (
            <View>
              <Body testID="missing-line" muted>{placed ? t('checkAll.missing.ticks') : t('checkAll.missing.noTicks')}</Body>
              <PagePicture id="missing-page" pictures={p.pictures} documentId={p.documentId} pageNo={pageNo} pages={p.pages} row={row} inApp={inApp} onRow={setRow} onPage={(n) => { setPageNo(n); setRow(null); }} />
              <TestSearch
                id="missing-test" label={t('review.unread.test')} value={form.name} options={options} picked={form.use === 'listed' || ownNames.some((o) => o.name === form.name)} error={words.name ?? words.test} {...(known ? {} : { line: t('checkAll.missing.notInList') })}
                onType={(name) => { setIssues({}); setForm((f) => ({ ...f, use: 'own', markerCode: null, name })); }} onPick={pick}
              />
              <ReadingFields id="missing" form={form} issues={issues} set={(x) => { setIssues({}); setForm((f) => ({ ...f, ...x })); }} />
              <Text style={{ ...sc.small, color: c.ink2, marginTop: space[2] }}>{t('review.change.hint')}</Text>
            </View>
          )}
        <DisclaimerFooter mode={sc.calm ? 'calm' : 'standard'} />
      </Screen>
    </FullScreen>
  );
}
