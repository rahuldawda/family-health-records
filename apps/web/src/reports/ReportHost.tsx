import { useEffect, useRef, useSyncExternalStore } from 'react';
import { reportScreenData, type FamilyApi } from '@fhr/core';
import { hasInAppHistory, navigate } from '../router.ts';
import { clearReturning, markReturning } from './focus.ts';
import { useReportScreen } from './hooks.ts';
import { ReportScreen } from './ReportScreen.tsx';

/** Back to the screen that opened the report (the list or Activity, with focus on the row that opened it); with no earlier page in the app, to the list. */
const goBack = (): void => { markReturning(); if (hasInAppHistory()) history.back(); else navigate('/reports', true); };
const NONE = { id: '', type: 'other', documentDate: null, lab: null, doctor: null, personName: '', adder: { kind: 'former' as const }, addedOn: '', pages: null, removedPages: 0, labels: [], handwritten: false, values: { read: 0, checked: 0, waiting: 0 } };

/** Connects the report screen to core: loads the report, and opens the file in a new tab (web). The signed link is never put in the page, the history or storage. */
export function ReportHost(p: { documentId: string; api: FamilyApi; token: () => Promise<string | null>; online: boolean; look: 'standard' | 'calm' }) {
  const ctl = useReportScreen(p.api, p.token);
  const st = useSyncExternalStore(ctl.subscribe, ctl.state, ctl.state);
  const { load } = ctl;
  useEffect(() => { clearReturning(); }, []);
  useEffect(() => { void load(p.documentId); }, [load, p.documentId]);
  const wasOnline = useRef(p.online);
  useEffect(() => {
    const returned = p.online && !wasOnline.current;
    wasOnline.current = p.online;
    if (returned && st.status === 'offline') void load(p.documentId);
  }, [p.online, st.status, load, p.documentId]);
  // One new tab per press: it is opened in the press itself (so the browser allows it), then sent to the signed link.
  const open = () => {
    const tab = window.open('', '_blank');
    if (tab) tab.opener = null;
    void ctl.openFile(p.online).then((url) => { if (url && tab) tab.location.replace(url); else tab?.close(); });
  };
  const status = st.status !== 'ready' ? st.status : st.open === 'opening' ? 'opening' : st.open === 'failed' ? 'openError' : st.open === 'limit' ? 'openLimit' : 'idle';
  return <ReportScreen report={st.view ? reportScreenData(st.view) : NONE} status={status} online={p.online} look={p.look} onBack={goBack} onOpen={open} onRetry={() => void load(p.documentId)} />;
}
