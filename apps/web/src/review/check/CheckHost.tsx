import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { createCheckAll, log, reportScreenData, type FamilyApi, type RowForm as Form } from '@fhr/core';
import { ModalDialog } from '../../ModalDialog.tsx';
import { NotAllowedNotice } from '../../NotAllowedNotice.tsx';
import { PageTitle } from '../../Heading.tsx';
import { PageHead } from '../../look/PageTop.tsx';
import { navigate } from '../../router.ts';
import { useReportScreen } from '../../reports/hooks.ts';
import { countAnswered, mayAnswer, useReviewAccess } from '../access.ts';
import { reviewApi } from '../api.ts';
import type { Pictures } from '../pictures.ts';
import { reportTitle } from '../words.ts';
import { CheckPage } from './CheckPage.tsx';
import { checkClass, useCheckLayout } from './layout.ts';
import { useLeaveGuard } from './leave.ts';
import { MissingValue } from './MissingValue.tsx';
import { PagePicture } from './PagePicture.tsx';
import { RowForm, Step, boxOf } from './RowForm.tsx';
import '../check-all.css';

export type StepAt = { k: 'form' | 'page'; id: string } | { k: 'missing' };
/**
 * A screen in the place of the list, with a history entry of its own (the same address, nothing about it is in there), so that the browser's Back leads to the list. The list stays as it was: its place on the screen and the
 * control that was pressed come back.
 */
export function useSteps(): { step: StepAt | null; open: (to: StepAt) => void; close: () => void } {
  const [step, setStep] = useState<StepAt | null>(null);
  const from = useRef<{ y: number; focus: HTMLElement | null; id: string }>({ y: 0, focus: null, id: '' });
  const open = useCallback((to: StepAt) => {
    from.current = { y: window.scrollY, focus: document.activeElement instanceof HTMLElement ? document.activeElement : null, id: to.k === 'missing' ? '' : to.id };
    history.pushState(null, '');
    setStep(to);
  }, []);
  const close = useCallback(() => history.back(), []);
  useEffect(() => {
    const on = () => setStep(null);
    window.addEventListener('popstate', on);
    return () => window.removeEventListener('popstate', on);
  }, []);
  const was = useRef(false);
  useEffect(() => {
    if (step) { was.current = true; window.scrollTo?.(0, 0); return; }
    if (!was.current) return;
    was.current = false;
    window.scrollTo?.(0, from.current.y);
    // a row that was marked as no test result has "Undo" in the place of the button that was pressed
    const { focus, id } = from.current;
    (focus?.isConnected ? focus : document.querySelector<HTMLElement>(`[data-testid="check-undo-${id}"]`))?.focus({ preventScroll: true });
  }, [step]);
  return { step, open, close };
}

export interface CheckHostProps {
  documentId: string; pictures: Pictures; token: () => Promise<string | null>; online: boolean; family: FamilyApi; look: 'standard' | 'calm'; footer: ReactNode;
  onClose: () => void;
}
/** The page of one report's waiting values (STORY-127): who may open it, what was ticked, the forms, and the question before leaving. The address holds the report's id only. */
export function CheckHost(p: CheckHostProps) {
  const { t } = useTranslation();
  const layout = useCheckLayout(p.look === 'calm');
  const report = useReportScreen(p.family, p.token);
  const head = useSyncExternalStore(report.subscribe, report.state, report.state);
  const role = useReviewAccess(p.family, p.token);
  const store = useMemo(() => createCheckAll({
    api: reviewApi, token: p.token, onAccepted: (personId, answer) => countAnswered(personId, answer),
    onCode: (c) => { if (c === 'review_load_failed') log('review_load_failed'); else log('review_save_failed'); },
  }), [p.token]);
  const state = useSyncExternalStore(store.subscribe, store.state, store.state);
  const { documentId } = p;
  useEffect(() => { void report.load(documentId); }, [report, documentId]);
  const view = head.view;
  const person = view?.report.profileId ?? null;
  const live = head.status === 'ready' && view !== null && view.trashDays === null && !view.report.unknownVersion;
  const may = live && role !== 'loading' && role !== null && person !== null && mayAnswer(person);
  useEffect(() => { if (!may) return; void store.open(documentId); return () => store.clear(); }, [may, store, documentId]);
  const wasOnline = useRef(p.online);
  useEffect(() => {
    const returned = p.online && !wasOnline.current;
    wasOnline.current = p.online;
    if (!returned) return;
    if (head.status === 'offline') void report.load(documentId); else if (state.status === 'offline') void store.retry();
  }, [p.online, head.status, state.status, report, store, documentId]);
  // every screen here opens at its top; the browser's own restoring would put the list part-way down while it is still short
  useEffect(() => { history.scrollRestoration = 'manual'; window.scrollTo?.(0, 0); return () => { history.scrollRestoration = 'auto'; }; }, []);

  const guard = useLeaveGuard(state.ticked.size > 0);
  const { step, open, close } = useSteps();
  const onFix = useCallback((id: string) => open({ k: 'form', id }), [open]);
  const onPage = useCallback((id: string) => open({ k: 'page', id }), [open]);
  const retryHead = () => { if (head.status !== 'ready') void report.load(documentId); else void store.retry(); };
  const frame = (children: ReactNode) => <main className="review-main" tabIndex={-1}><div className={checkClass(layout)} data-testid="check">{children}</div></main>;
  if (head.status === 'gone' || (head.status === 'ready' && view && !live)) return frame(<><PageHead onBack={p.onClose} backTestId="check-back">{null}</PageHead><p role="alert" data-testid="check-gone">{t('reports.report.gone')}</p>{p.footer}</>);
  if (live && role !== 'loading' && !may) return <NotAllowedNotice onBack={p.onClose} />;
  const data = view ? reportScreenData(view) : null;
  if (!data || !may) {
    const failed = head.status === 'error' || head.status === 'offline';
    return frame(<><PageHead onBack={p.onClose} backTestId="check-back"><PageTitle testId="check-title">{t('reports.report.checkValues')}</PageTitle></PageHead>{failed ? <div role="alert" data-testid="check-error"><p>{t('checkAll.loadFailed')}</p><button type="button" className="btn btn-outlined check-btn" data-testid="check-retry" onClick={retryHead}>{t('common.tryAgain')}</button></div> : <p role="status" data-testid="check-loading">{t('checkAll.loading')}</p>}{p.footer}</>);
  }
  const value = step && step.k !== 'missing' ? state.values.find((v) => v.id === step.id) ?? null : null;
  const done = (form: Form) => { if (value) store.fill(value.id, form); close(); };
  const first = [...state.rows.closely, ...state.rows.newTests, ...state.rows.clear].map((r) => r.value).sort((a, b) => (a.pageNo ?? 0) - (b.pageNo ?? 0) || (a.bbox?.[1] ?? 0) - (b.bbox?.[1] ?? 0))[0];
  const ticked = state.ticked.size;
  return frame(
    <>
      {/* hidden, not taken away: the ticks, the place and the pictures of the list stay */}
      <div hidden={step !== null}>
        <CheckPage shown={step === null} state={state} store={store} pictures={p.pictures} documentId={documentId} about={t('checkAll.about', { report: reportTitle(t, data.documentDate), name: data.personName })} online={p.online} layout={layout} footer={p.footer}
          onBack={() => guard.leave(p.onClose)} onFix={onFix} onPage={onPage} onMissing={() => open({ k: 'missing' })} onRetry={retryHead}
          onOneByOne={() => { if (first) navigate(`/values-to-check/${first.id}`); }} onReport={() => navigate(`/reports/${documentId}`)} />
      </div>
      {step?.k === 'form' && value ? <RowForm key={value.id} value={value} made={state.forms.get(value.id)} pictures={p.pictures} documentId={documentId} pages={data.pages} personName={data.personName} onDone={done} onCancel={close} /> : null}
      {step?.k === 'page' && value && value.pageNo !== null ? (
        <Step id="row-view" heading={<PageTitle testId="row-view-title" docTitle={t('checkAll.onPaper')}>{t('reports.page.titleOnly', { n: value.pageNo })}</PageTitle>} back={t('checkAll.backToList')} onBack={close}
          picture={<PagePicture id="row-view-page" pictures={p.pictures} documentId={documentId} pageNo={value.pageNo} pages={data.pages} alt={t('review.page.altUndated', { n: value.pageNo })} row={boxOf(value)} />} />
      ) : null}
      {step?.k === 'missing' && person ? <MissingValue pictures={p.pictures} documentId={documentId} pages={data.pages} values={state.values} personId={person} token={p.token} online={p.online} back={t('checkAll.backToList')} onBack={close} onSaved={() => void store.refresh()} /> : null}
      {guard.ask ? (
        <ModalDialog labelledBy="check-leave-title" onCancel={guard.stay} returnFocusTo={step ? `${step.k === 'form' ? 'row-form' : step.k === 'page' ? 'row-view' : 'missing'}-title` : 'check-save'}>
          <h2 id="check-leave-title" data-testid="check-leave-title">{t('checkAll.leaveTitle', { count: ticked })}</h2>
          <button type="button" className="btn btn-primary" data-testid="check-leave-save" aria-disabled={!p.online || state.saving > 0 || undefined} onClick={() => { if (p.online && state.saving === 0) void store.save().then((ok) => { if (ok) guard.goOn(); else guard.stay(); }); }}>{state.saving > 0 ? t('checkAll.saving', { count: state.saving }) : t('checkAll.save', { count: ticked })}</button>
          {p.online ? null : <p className="note">{t('checkAll.offline')}</p>}
          <button type="button" className="btn btn-outlined" data-testid="check-leave-go" onClick={guard.goOn}>{t('checkAll.leaveGo')}</button>
          <button type="button" className="btn btn-text" autoFocus data-testid="check-leave-stay" onClick={guard.stay}>{t('checkAll.stay')}</button>
        </ModalDialog>
      ) : null}
    </>,
  );
}
