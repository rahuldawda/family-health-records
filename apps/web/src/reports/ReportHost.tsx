import { useEffect, useRef, useSyncExternalStore } from 'react';
import { reportScreenData, type FamilyApi, type ListedValue, type ReportScreenData } from '@fhr/core';
import { formatDate } from '@fhr/i18n';
import { ReportValuesHost } from './ReportValuesHost.tsx';
import { rememberValueFocus } from './visit.ts';
import { hasInAppHistory, navigate } from '../router.ts';
import { clearReturning, markReturning } from './focus.ts';
import { useReportScreen } from './hooks.ts';
import { mayAnswer, openValuesToCheck, useReviewAccess } from '../review/index.ts';
import { ReportScreen } from './ReportScreen.tsx';
import { beginDownload, endDownload, saveReportFile } from './save-report.ts';

/** Back to the screen that opened the report (the list or Activity, with focus on the row that opened it); with no earlier page in the app, to the list. */
const goBack = (): void => { markReturning(); if (hasInAppHistory()) history.back(); else navigate('/reports', true); };
const NONE: ReportScreenData = { id: '', type: 'other', documentDate: null, lab: null, doctor: null, personName: '', adder: { kind: 'former' as const }, addedOn: '', pages: null, removedPages: 0, labels: [], handwritten: false, values: { read: 0, checked: 0, waiting: 0 } };

/** Connects the report screen to core: loads the report, and saves the file (web). The signed link is never put in the page, the history or storage. */
export function ReportHost(p: { documentId: string; api: FamilyApi; token: () => Promise<string | null>; online: boolean; look: 'standard' | 'calm'; /** The Standard look (STORY-133): on a laptop with the paper beside the values. */ laptop?: boolean; phone?: boolean; /** The report is not there any more: the app drops it from the list it keeps. */ onGone?: (documentId: string) => void }) {
  const ctl = useReportScreen(p.api, p.token);
  const st = useSyncExternalStore(ctl.subscribe, ctl.state, ctl.state);
  const { load } = ctl;
  // "Check values": the one entry into Values to check, for this report's person, at this report, only for who may answer (the role is read once per sign-in)
  const role = useReviewAccess(p.api, p.token, st.view !== null && st.view.counts.waiting > 0);
  const view = st.view;
  const check = view && view.counts.waiting > 0 && view.trashDays === null && view.mayChange && !view.report.unknownVersion && role !== 'loading' && role !== null && mayAnswer(view.report.profileId)
    ? () => openValuesToCheck(view.report.profileId, view.report.id) : undefined;
  useEffect(() => { clearReturning(); }, []);
  useEffect(() => { void load(p.documentId); }, [load, p.documentId]);
  const { onGone, documentId } = p;
  useEffect(() => { if (st.status === 'gone') onGone?.(documentId); }, [st.status, documentId]); // eslint-disable-line react-hooks/exhaustive-deps
  const wasOnline = useRef(p.online);
  useEffect(() => {
    const returned = p.online && !wasOnline.current;
    wasOnline.current = p.online;
    if (returned && st.status === 'offline') void load(p.documentId);
  }, [p.online, st.status, load, p.documentId]);
  const see = (v: ListedValue) => {
    rememberValueFocus(`report-value-see-${v.id}`);
    navigate(`/reports/${p.documentId}/page/${v.pageNo ?? 1}?row=${v.id}`);
  };
  const openLarge = (n: number, valueId: string | null) => {
    if (valueId || p.phone) rememberValueFocus(valueId ? `report-value-see-${valueId}` : `report-page-link-${n}`);
    navigate(`/reports/${p.documentId}/page/${n}${valueId ? `?row=${valueId}` : ''}`);
  };
  const openPage = (n: number) => {
    rememberValueFocus(`report-page-link-${n}`);
    navigate(`/reports/${p.documentId}/page/${n}`);
  };
  const add = () => {
    rememberValueFocus('report-add-value');
    navigate(`/reports/${p.documentId}/add-value`);
  };
  // Leaving the report (Back, another report) stops a file at any moment before it is saved, also while its link is still being made; sign-out does the same through `stopDownloads`.
  const fetching = useRef<AbortController | null>(null);
  useEffect(() => () => { fetching.current?.abort(); }, [p.documentId]);
  const download = () => {
    if (ctl.state().open === 'opening') return;
    const stop = beginDownload();
    fetching.current = stop;
    // A sign-out in another tab, or a refused session, is only seen by asking for the token again.
    void ctl.saveFile(p.online, (url) => saveReportFile(url, stop.signal, async () => (await p.token()) !== null)).finally(() => endDownload(stop));
  };
  const status = st.status !== 'ready' ? st.status : st.open === 'opening' ? 'opening' : st.open === 'started' ? 'openStarted' : st.open === 'failed' || (st.open === 'offline' && p.online) ? 'openError' : st.open === 'limit' ? 'openLimit' : 'idle';
  const report = st.view ? reportScreenData(st.view) : NONE;
  return (
    <ReportScreen
      report={report} status={status} online={p.online} look={p.look} laptop={p.laptop || p.phone} onBack={goBack} onOpen={download} onRetry={() => void load(p.documentId)} onPage={openPage} onCheck={check}
      values={(line) => <ReportValuesHost documentId={p.documentId} token={p.token} line={line} date={report.documentDate ? formatDate(report.documentDate) : null} inTrash={!!report.inTrash} mayChange={!!report.mayChange} personName={report.personName} online={p.online} calm={p.look === 'calm'} onSee={see} onAdd={report.type === 'lab_report' ? add : undefined} laptop={p.laptop || p.phone ? { pages: report.pages, onPage: openLarge, phone: p.phone === true } : undefined} />}
    />
  );
}
