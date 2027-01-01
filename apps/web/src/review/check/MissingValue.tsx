import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EMPTY_FORM, alreadyOnReport, checkReading, knownTestsNamed, markerName, ownTestOptions, testOptions, type AddAnswer, type ChartRow, type FieldIssues, type NewReading, type PaperForm, type ReviewValue } from '@fhr/core';
import { PageTitle } from '../../Heading.tsx';
import { chartApi } from '../../chart-api.ts';
import { reviewApi } from '../api.ts';
import { ReadingFields, TestSearch, useFieldWords, type TestChoice } from '../PaperFields.tsx';
import type { Pictures } from '../pictures.ts';
import { testName } from '../words.ts';
import { PagePicture } from './PagePicture.tsx';
import { Step, boxOf } from './RowForm.tsx';

type Refusal = Exclude<AddAnswer, { ok: true }>['kind'];
const OWN = 'own-';

/**
 * "Add a missing value" (design section 6): the page with a tick beside each row that is in the app, and the form of the row that is not. It saves at once, and the value is shown as "Typed by hand". The frame comes when the
 * person presses a row, and fills in nothing. What is typed is kept in memory only.
 */
export function MissingValue(p: {
  pictures: Pictures; documentId: string; pages: number | null; values: readonly ReviewValue[]; personId: string; token: () => Promise<string | null>; online: boolean;
  back: string; onBack: () => void; /** A value was added: what is behind reads the report again. */ onSaved: () => void;
}) {
  const { t } = useTranslation();
  const [form, setForm] = useState<PaperForm>(EMPTY_FORM);
  const [issues, setIssues] = useState<FieldIssues>({});
  const [pageNo, setPageNo] = useState(1);
  const [row, setRow] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [twice, setTwice] = useState<{ reading: NewReading; same: ReviewValue } | null>(null);
  const [at, setAt] = useState<'form' | 'saving' | 'saved'>('form');
  const [refusal, setRefusal] = useState<Refusal | null>(null);
  // one id for each form: the same value sent again after a lost answer is not added twice
  const id = useRef('');
  const [own, setOwn] = useState<readonly ChartRow[]>([]);
  const { token, personId } = p;
  useEffect(() => {
    let live = true;
    void (async () => { const tk = await token(); const r = tk ? await chartApi.chartValues(tk, personId, null) : null; if (live && r?.ok) setOwn(r.rows.filter((x) => x.profile_id === personId && x.own_test_name)); })().catch(() => undefined);
    return () => { live = false; };
  }, [token, personId]);
  const words = useFieldWords(form, issues);
  const ownNames = useMemo(() => [...new Map(ownTestOptions(own, form.name).map((o) => [o.name, o] as const)).values()].slice(0, 10), [own, form.name]);
  const options: TestChoice[] = form.name.trim() === '' ? [] : [...testOptions(form.name).map((o) => ({ key: o.code, name: o.name })), ...ownNames.map((o, i) => ({ key: `${OWN}${i}`, name: o.name, note: o.unit }))];
  const known = form.use === 'listed' || ownNames.some((o) => o.name === form.name) || knownTestsNamed(form.name).length > 0;
  const pick = (key: string) => {
    setIssues({});
    const mine = key.startsWith(OWN) ? ownNames[Number(key.slice(OWN.length))] : undefined;
    setForm((f) => (mine ? { ...f, use: 'own', markerCode: null, name: mine.name } : { ...f, use: 'listed', markerCode: key, name: markerName(key) }));
  };
  const block = useRef<HTMLDivElement>(null);
  useEffect(() => { if (Object.keys(issues).length > 0) block.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(); }, [issues]);
  const message = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (at === 'saved' || twice) message.current?.focus(); }, [at, twice]);

  const send = async (reading: NewReading) => {
    setTwice(null); setRefusal(null); setAt('saving');
    const tk = await token().catch(() => null);
    const add = (): Promise<AddAnswer> => { id.current ||= crypto.randomUUID(); return tk ? reviewApi.addReading(tk, { valueId: id.current, documentId: p.documentId, pageNo }, reading) : Promise.resolve({ ok: false, kind: 'signed_out' }); };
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
    const c = checkReading(form);
    if (!c.ok) { setIssues(c.issues); return; }
    const same = alreadyOnReport(p.values, c.reading)[0];
    if (same) { setTwice({ reading: c.reading, same }); return; }
    void send(c.reading);
  };
  const again = () => { setForm(EMPTY_FORM); setIssues({}); setRow(null); setAt('form'); setTimeout(() => document.getElementById('missing-test')?.focus(), 0); };
  const inApp = p.values.filter((v) => v.pageNo === pageNo).map(boxOf).filter((b): b is NonNullable<typeof b> => b !== null);
  const placed = p.values.some((v) => boxOf(v) !== null);
  const failed = refusal === null ? null : refusal === 'rate_limited' ? t('checkAll.tooMany') : refusal === 'not_allowed' ? t('review.refused') : t('review.saveFailed');
  return (
    <Step id="missing" heading={<PageTitle testId="missing-title">{t('checkAll.missing.add')}</PageTitle>} back={p.back} onBack={p.onBack} line={placed ? t('checkAll.missing.ticks') : t('checkAll.missing.noTicks')}
      picture={<PagePicture id="missing-page" pictures={p.pictures} documentId={p.documentId} pageNo={pageNo} pages={p.pages} alt={t('review.page.altUndated', { n: pageNo })} row={row} inApp={inApp} onRow={setRow} onPage={(n) => { setPageNo(n); setRow(null); }} />}>
      {at === 'saved' ? (
        <div className="check-saved">
          <p role="status" tabIndex={-1} ref={message} data-testid="missing-saved"><strong>{t('checkAll.missing.saved')}</strong></p>
          <button type="button" className="btn btn-primary" data-testid="missing-another" onClick={again}>{t('checkAll.missing.another')}</button>
        </div>
      ) : (
        <div ref={block} className="paper-form">
          <TestSearch id="missing-test" label={t('review.unread.test')} value={form.name} options={options} error={words.name ?? words.test} {...(known ? {} : { line: t('checkAll.missing.notInList') })}
            onType={(name) => { setIssues({}); setForm((f) => ({ ...f, use: 'own', markerCode: null, name })); }} onPick={pick} />
          <ReadingFields id="missing" form={form} issues={issues} set={(x) => { setIssues({}); setForm((f) => ({ ...f, ...x })); }} />
          <p className="note">{t('review.change.hint')}</p>
          {failed ? <p role="alert" className="error-text" data-testid="missing-failed">{failed}</p> : null}
          {p.online ? null : <p className="note" data-testid="missing-offline">{t('review.offline')}</p>}
          {twice ? (
            <div data-testid="missing-twice">
              <p tabIndex={-1} ref={message} role="alert">{t('checkAll.missing.twice', { test: testName(twice.same), value: [twice.same.valueOriginal, twice.same.unitOriginal].filter(Boolean).join(' ') })}</p>
              <div className="check-form-buttons">
                <button type="button" className="btn btn-primary" data-testid="missing-save-both" onClick={() => { if (p.online) void send(twice.reading); }}>{t('checkAll.missing.both')}</button>
                <button type="button" className="btn btn-outlined" data-testid="missing-twice-cancel" onClick={() => setTwice(null)}>{t('common.cancel')}</button>
              </div>
            </div>
          ) : (
            <div className="check-form-buttons">
              <button type="button" className="btn btn-primary" data-testid="missing-save" aria-disabled={!p.online || at === 'saving' || undefined} onClick={save}>{at === 'saving' ? t('review.saving') : t('review.unread.save')}</button>
              <button type="button" className="btn btn-outlined" data-testid="missing-cancel" onClick={p.onBack}>{t('common.cancel')}</button>
            </div>
          )}
        </div>
      )}
    </Step>
  );
}
