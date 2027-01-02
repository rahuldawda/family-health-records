import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { createCheckAll, log, reportScreenData, type FamilyApi, type RowForm as Form } from '@fhr/core';
import { BackButton, Banner, Body, Button, Heading, Screen, Sheet, Title, useScale } from '../../kit.tsx';
import { useReportScreen } from '../../reports/hooks.ts';
import { SeeOnReport } from '../../reports/SeeOnReport.tsx';
import { useUnsavedWork } from '../../unsaved-work.ts';
import { countAnswered, mayAnswer, useReviewAccess } from '../access.ts';
import { reviewApi } from '../api.ts';
import type { Pictures } from '../pictures.ts';
import { reportTitle } from '../words.ts';
import { CheckPage } from './CheckPage.tsx';
import { dropHeld, hold, takeHeld } from './held.ts';
import { useCheckLayout } from './layout.ts';
import { MissingValue } from './MissingValue.tsx';
import { RowForm } from './RowForm.tsx';
import { LoadState } from '../../LoadState.tsx';

export interface CheckHostProps {
  documentId: string; pictures: Pictures; token: () => Promise<string | null>; online: boolean; family: FamilyApi; footer: ReactNode;
  onClose: () => void; /** "Check one at a time": the screens of STORY-014 for this report. */ onOneByOne: () => void; /** "See the report". */ onReport: () => void;
  /** The system Back asks this first: true when the page took the press. */
  backRef: { current: (() => boolean) | null };
}
type Over = { k: 'form'; id: string } | { k: 'missing' };

/** The page of one report's waiting values (STORY-127, STORY-134): who may open it, what was ticked, the forms, and the question before leaving. */
export function CheckHost(p: CheckHostProps) {
  const { t } = useTranslation();
  const sc = useScale();
  const layout = useCheckLayout(sc.calm);
  const report = useReportScreen(p.family, p.token);
  const head = useSyncExternalStore(report.subscribe, report.state, report.state);
  const role = useReviewAccess(p.family, p.token);
  const { documentId, token } = p;
  const store = useMemo(() => {
    const was = takeHeld(documentId);
    if (was) return was;
    const made = createCheckAll({
      api: reviewApi, token, onAccepted: (personId, answer) => countAnswered(personId, answer),
      onCode: (code) => { if (code === 'review_load_failed') log('review_load_failed'); else log('review_save_failed'); },
    });
    hold(documentId, made);
    return made;
  }, [documentId, token]);
  const state = useSyncExternalStore(store.subscribe, store.state, store.state);
  useEffect(() => { void report.load(documentId); }, [report, documentId]);
  const view = head.view;
  const person = view?.report.profileId ?? null;
  const live = head.status === 'ready' && view !== null && view.trashDays === null && !view.report.unknownVersion;
  const may = live && role !== 'loading' && role !== null && person !== null && mayAnswer(person);
  // after a lock the ticks are there: the report is read again behind them, and a row that is not what it was loses its tick
  useEffect(() => { if (may) void (store.state().status === 'ready' ? store.refresh() : store.open(documentId)); }, [may, store, documentId]);
  const wasOnline = useRef(p.online);
  useEffect(() => {
    const returned = p.online && !wasOnline.current;
    wasOnline.current = p.online;
    if (!returned) return;
    if (head.status === 'offline') void report.load(documentId); else if (state.status === 'offline') void store.retry();
  }, [p.online, head.status, state.status, report, store, documentId]);

  const [over, setOver] = useState<Over | null>(null);
  /** The page of a row lies over the list, or over the form of that row. */
  const [pageOf, setPageOf] = useState<string | null>(null);
  const [ask, setAsk] = useState<(() => void) | null>(null);
  const ticked = state.ticked.size;
  useUnsavedWork(ticked > 0);
  const go = (then: () => void) => { setAsk(null); dropHeld(); then(); };
  /** Every way off the page asks first while there is something to lose. */
  const leave = (then: () => void) => { if (store.state().ticked.size > 0) setAsk(() => then); else go(then); };
  const { backRef, onClose } = p;
  const back = useRef<() => void>(() => {});
  useEffect(() => { back.current = () => leave(onClose); });
  useEffect(() => { backRef.current = () => { back.current(); return true; }; return () => { backRef.current = null; }; }, [backRef]);

  const onFix = useCallback((id: string) => setOver({ k: 'form', id }), []);
  const onPage = useCallback((id: string) => setPageOf(id), []);
  const retry = () => { if (head.status !== 'ready') void report.load(documentId); else void store.retry(); };
  const around = (children: ReactNode) => <Screen header={<BackButton testID="check-back" onPress={() => go(onClose)} />}><Title testID="check-title" focus>{t('reports.report.checkValues')}</Title>{children}{p.footer}</Screen>;
  if (head.status === 'gone' || (head.status === 'ready' && view && !live)) return around(<Body testID="check-gone" live>{t('reports.report.gone')}</Body>);
  if (live && role !== 'loading' && !may) return around(<Body testID="check-not-allowed" live>{t('review.onlyThese', { name: reportScreenData(view).personName })}</Body>);
  const data = view ? reportScreenData(view) : null;
  if (!data || !may) {
    return head.status === 'error' || head.status === 'offline'
      ? around(<LoadState words={t('checkAll.loadFailed')} wordsTestID="check-error" retryTestID="check-retry" onRetry={retry}><Banner error testID="check-error">{t('checkAll.loadFailed')}</Banner><Button kind="outlined" testID="check-retry" label={t('common.tryAgain')} onPress={retry} /></LoadState>)
      : around(<Body testID="check-loading" live>{t('checkAll.loading')}</Body>);
  }
  const title = reportTitle(t, data.documentDate);
  const value = over?.k === 'form' ? state.values.find((v) => v.id === over.id) ?? null : null;
  const paged = pageOf ? state.values.find((v) => v.id === pageOf) ?? null : null;
  const close = () => setOver(null);
  return (
    <>
      <CheckPage
        state={state} store={store} pictures={p.pictures} documentId={documentId} report={title} about={sc.look ? t('review.person', { name: data.personName }) : t('checkAll.about', { report: title, name: data.personName })} online={p.online} layout={layout} footer={p.footer}
        onBack={() => leave(onClose)} onFix={onFix} onPage={onPage} onMissing={() => setOver({ k: 'missing' })} onRetry={retry} onOneByOne={() => leave(p.onOneByOne)} onReport={() => go(p.onReport)}
      />
      {over?.k === 'form' && value ? <RowForm key={value.id} value={value} made={state.forms.get(value.id)} pictures={p.pictures} documentId={documentId} all={state.values} layout={layout} footer={p.footer} personName={data.personName} onPage={onPage} onDone={(form: Form) => { store.fill(value.id, form); close(); }} onCancel={close} /> : null}
      {over?.k === 'missing' && person ? <MissingValue pictures={p.pictures} documentId={documentId} pages={data.pages} values={state.values} personId={person} token={token} online={p.online} page={t('reports.report.checkValues')} onBack={close} onSaved={() => void store.refresh()} /> : null}
      {paged && paged.pageNo !== null ? <SeeOnReport documentId={documentId} pageNo={paged.pageNo} valueId={paged.id} api={p.family} token={token} pictures={p.pictures} online={p.online} onClose={() => setPageOf(null)} /> : null}
      {ask ? (
        <Sheet onClose={() => setAsk(null)}>
          <Heading testID="check-leave-title" focus>{t('checkAll.leaveTitle', { count: ticked })}</Heading>
          {p.online ? null : <Body live>{t('checkAll.offline')}</Body>}
          <Button kind="primary" testID="check-leave-save" label={state.saving > 0 ? t('checkAll.saving', { count: state.saving }) : t('checkAll.save', { count: ticked })} disabled={!p.online || state.saving > 0} onPress={() => { const then = ask; void store.save().then((ok) => { if (ok) go(then); else setAsk(null); }); }} />
          <Button kind="outlined" testID="check-leave-go" label={t('checkAll.leaveGo')} onPress={() => go(ask)} />
          <Button kind="text" testID="check-leave-stay" label={t('checkAll.stay')} onPress={() => setAsk(null)} />
        </Sheet>
      ) : null}
    </>
  );
}
