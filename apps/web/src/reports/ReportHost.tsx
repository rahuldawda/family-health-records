import { useEffect, useRef, useSyncExternalStore } from 'react';
import { reportScreenData, type FamilyApi } from '@fhr/core';
import { hasInAppHistory, navigate } from '../router.ts';
import { clearReturning, markReturning } from './focus.ts';
import { useReportScreen } from './hooks.ts';
import { mayAnswer, openValuesToCheck, useReviewAccess } from '../review/index.ts';
import { ReportScreen } from './ReportScreen.tsx';

/** Back to the screen that opened the report (the list or Activity, with focus on the row that opened it); with no earlier page in the app, to the list. */
const goBack = (): void => { markReturning(); if (hasInAppHistory()) history.back(); else navigate('/reports', true); };
const NONE = { id: '', type: 'other', documentDate: null, lab: null, doctor: null, personName: '', adder: { kind: 'former' as const }, addedOn: '', pages: null, removedPages: 0, labels: [], handwritten: false, values: { read: 0, checked: 0, waiting: 0 } };

/** Saves the file from this page: `sign-download` sends it as an attachment, so the page stays where it is. */
function save(url: string): void {
  const a = document.createElement('a');
  a.href = url;
  a.rel = 'noreferrer';
  a.click();
}

/**
 * Connects the report screen to core: loads the report and downloads the file (web). The signed link is never put in the page, the app's address or storage; the browser may keep it in its own
 * list of downloads, where it stops working after 5 minutes.
 */
export function ReportHost(p: { documentId: string; api: FamilyApi; token: () => Promise<string | null>; online: boolean; look: 'standard' | 'calm'; /** The report is not there any more: the app drops it from the list it keeps. */ onGone?: (documentId: string) => void }) {
  const ctl = useReportScreen(p.api, p.token);
  const st = useSyncExternalStore(ctl.subscribe, ctl.state, ctl.state);
  const { load } = ctl;
  // "Check values": the one entry into Values to check, for this report's person, at this report, only for who may answer (the role is read once per sign-in)
  const role = useReviewAccess(p.api, p.token, st.view !== null && st.view.counts.waiting > 0);
  const view = st.view;
  const check = view && view.counts.waiting > 0 && view.trashDays === null && !view.report.unknownVersion && role !== 'loading' && role !== null && mayAnswer(view.report.profileId)
    ? () => openValuesToCheck(view.report.profileId, view.report.id) : undefined;
  useEffect(() => { clearReturning(); }, []);
  useEffect(() => { void load(p.documentId); }, [load, p.documentId]);
  const { onGone, documentId } = p;
  useEffect(() => { if (st.status === 'gone') onGone?.(documentId); }, [st.status, documentId]); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = useRef(true);
  useEffect(() => { shown.current = true; return () => { shown.current = false; }; }, []);
  const wasOnline = useRef(p.online);
  useEffect(() => {
    const returned = p.online && !wasOnline.current;
    wasOnline.current = p.online;
    if (returned && st.status === 'offline') void load(p.documentId);
  }, [p.online, st.status, load, p.documentId]);
  // No tab: the file is saved from this page. An answer for a screen that has closed saves nothing.
  const open = () => {
    void ctl.openFile(p.online).then((url) => { if (url && shown.current) save(url); });
  };
  const status = st.status !== 'ready' ? st.status : st.open === 'opening' ? 'opening' : st.open === 'started' ? 'openStarted' : st.open === 'failed' || (st.open === 'offline' && p.online) ? 'openError' : st.open === 'limit' ? 'openLimit' : 'idle';
  return <ReportScreen report={st.view ? reportScreenData(st.view) : NONE} status={status} online={p.online} look={p.look} onBack={goBack} onOpen={open} onRetry={() => void load(p.documentId)} onCheck={check} />;
}
