import { useEffect, useRef, useSyncExternalStore } from 'react';
import { reportScreenData, type FamilyApi } from '@fhr/core';
import { useReportScreen } from './hooks.ts';
import { ReportScreen } from './ReportScreen.tsx';

const NONE = { id: '', type: 'other', documentDate: null, lab: null, doctor: null, personName: '', adder: { kind: 'former' as const }, addedOn: '', pages: null, removedPages: 0, labels: [], handwritten: false, values: { read: 0, checked: 0, waiting: 0 } };

/** Connects the report screen to core: loads the report; Back and the retry are the app's. */
export function ReportHost(p: { documentId: string; api: FamilyApi; token: () => Promise<string | null>; online: boolean; onBack: () => void; /** The report is not there any more: the app drops it from the list it keeps. */ onGone?: (documentId: string) => void }) {
  const ctl = useReportScreen(p.api, p.token);
  const st = useSyncExternalStore(ctl.subscribe, ctl.state, ctl.state);
  const { load } = ctl;
  useEffect(() => { void load(p.documentId); }, [load, p.documentId]);
  const { onGone, documentId } = p;
  useEffect(() => { if (st.status === 'gone') onGone?.(documentId); }, [st.status, documentId]); // eslint-disable-line react-hooks/exhaustive-deps
  const wasOnline = useRef(p.online);
  useEffect(() => {
    const returned = p.online && !wasOnline.current;
    wasOnline.current = p.online;
    if (returned && st.status === 'offline') void load(p.documentId);
  }, [p.online, st.status, load, p.documentId]);
  return <ReportScreen report={st.view ? reportScreenData(st.view) : NONE} status={st.status === 'ready' ? 'idle' : st.status} online={p.online} onBack={p.onBack} onRetry={() => void load(p.documentId)} />;
}
