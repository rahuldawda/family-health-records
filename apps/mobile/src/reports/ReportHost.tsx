import { useEffect, useRef, useSyncExternalStore } from 'react';
import { reportScreenData, type FamilyApi } from '@fhr/core';
import { useReportScreen } from './hooks.ts';
import { mayAnswer, openValuesToCheck, useReviewAccess } from '../review/index.ts';
import { ReportScreen } from './ReportScreen.tsx';

const NONE = { id: '', type: 'other', documentDate: null, lab: null, doctor: null, personName: '', adder: { kind: 'former' as const }, addedOn: '', pages: null, removedPages: 0, labels: [], handwritten: false, values: { read: 0, checked: 0, waiting: 0 } };

/** Connects the report screen to core: loads the report; Back and the retry are the app's. */
export function ReportHost(p: { documentId: string; api: FamilyApi; token: () => Promise<string | null>; online: boolean; onBack: () => void; /** The report is not there any more: the app drops it from the list it keeps. */ onGone?: (documentId: string) => void }) {
  const ctl = useReportScreen(p.api, p.token);
  const st = useSyncExternalStore(ctl.subscribe, ctl.state, ctl.state);
  const { load } = ctl;
  // "Check values": the one entry into Values to check, for this report's person, at this report, only for who may answer (the role is read once per sign-in)
  const role = useReviewAccess(p.api, p.token, st.view !== null && st.view.counts.waiting > 0);
  const view = st.view;
  const check = view && view.counts.waiting > 0 && view.trashDays === null && !view.report.unknownVersion && role !== 'loading' && role !== null && mayAnswer(view.report.profileId)
    ? () => openValuesToCheck(view.report.profileId, view.report.id) : undefined;
  useEffect(() => { void load(p.documentId); }, [load, p.documentId]);
  const { onGone, documentId } = p;
  useEffect(() => { if (st.status === 'gone') onGone?.(documentId); }, [st.status, documentId]); // eslint-disable-line react-hooks/exhaustive-deps
  const wasOnline = useRef(p.online);
  useEffect(() => {
    const returned = p.online && !wasOnline.current;
    wasOnline.current = p.online;
    if (returned && st.status === 'offline') void load(p.documentId);
  }, [p.online, st.status, load, p.documentId]);
  return <ReportScreen report={st.view ? reportScreenData(st.view) : NONE} status={st.status === 'ready' ? 'idle' : st.status} online={p.online} onBack={p.onBack} onRetry={() => void load(p.documentId)} onCheck={check} />;
}
