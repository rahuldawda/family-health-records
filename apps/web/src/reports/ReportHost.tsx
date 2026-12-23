import { useEffect, useRef, useSyncExternalStore } from 'react';
import { reportScreenData, type FamilyApi } from '@fhr/core';
import { hasInAppHistory, navigate } from '../router.ts';
import { clearReturning, markReturning } from './focus.ts';
import { useReportScreen } from './hooks.ts';
import { ReportScreen } from './ReportScreen.tsx';
import { saveReportFile } from './save-report.ts';

/** Back to the screen that opened the report (the list or Activity, with focus on the row that opened it); with no earlier page in the app, to the list. */
const goBack = (): void => { markReturning(); if (hasInAppHistory()) history.back(); else navigate('/reports', true); };
const NONE = { id: '', type: 'other', documentDate: null, lab: null, doctor: null, personName: '', adder: { kind: 'former' as const }, addedOn: '', pages: null, removedPages: 0, labels: [], handwritten: false, values: { read: 0, checked: 0, waiting: 0 } };

/** Connects the report screen to core: loads the report, and saves the file (web). The signed link is never put in the page, the history or storage. */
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
  // Leaving the report (Back, another report, sign-out) stops a file that is still coming.
  const fetching = useRef<AbortController | null>(null);
  useEffect(() => () => { fetching.current?.abort(); }, [p.documentId]);
  const download = () => {
    void ctl.saveFile(p.online, async (url) => {
      fetching.current = new AbortController();
      await saveReportFile(url, fetching.current.signal);
    });
  };
  const status = st.status !== 'ready' ? st.status : st.open === 'opening' ? 'opening' : st.open === 'started' ? 'openStarted' : st.open === 'failed' ? 'openError' : st.open === 'limit' ? 'openLimit' : 'idle';
  return <ReportScreen report={st.view ? reportScreenData(st.view) : NONE} status={status} online={p.online} look={p.look} onBack={goBack} onOpen={download} onRetry={() => void load(p.documentId)} />;
}
