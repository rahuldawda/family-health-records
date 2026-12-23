import { useEffect, useRef, useSyncExternalStore } from 'react';
import { reportScreenData, type FamilyApi } from '@fhr/core';
import { hasInAppHistory, navigate } from '../router.ts';
import { clearReturning, markReturning } from './focus.ts';
import { useReportScreen } from './hooks.ts';
import { ReportScreen } from './ReportScreen.tsx';

/** Back to the screen that opened the report (the list or Activity, with focus on the row that opened it); with no earlier page in the app, to the list. */
const goBack = (): void => { markReturning(); if (hasInAppHistory()) history.back(); else navigate('/reports', true); };
const NONE = { id: '', type: 'other', documentDate: null, lab: null, doctor: null, personName: '', adder: { kind: 'former' as const }, addedOn: '', pages: null, removedPages: 0, labels: [], handwritten: false, values: { read: 0, checked: 0, waiting: 0 } };

/** How long the empty tab stays after the download has started: the file is saved from this page, so closing the tab cannot stop it. */
const EMPTY_TAB_MS = 1000;

/** Saves the file from this page: `sign-download` sends it as an attachment, so the page stays where it is. */
function save(url: string): void {
  const a = document.createElement('a');
  a.href = url;
  a.rel = 'noreferrer';
  a.click();
}

/**
 * Connects the report screen to core: loads the report and opens the file (web). The signed link is never put in the page, the app's address or storage; the browser may keep it in its own
 * list of downloads, where it stops working after 5 minutes.
 */
export function ReportHost(p: { documentId: string; api: FamilyApi; token: () => Promise<string | null>; online: boolean; look: 'standard' | 'calm'; /** The report is not there any more: the app drops it from the list it keeps. */ onGone?: (documentId: string) => void }) {
  const ctl = useReportScreen(p.api, p.token);
  const st = useSyncExternalStore(ctl.subscribe, ctl.state, ctl.state);
  const { load } = ctl;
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
  // One new tab per press: it is opened in the press itself (so the browser allows it). The file is then saved from this page and the tab, which stays empty, is closed.
  const open = () => {
    const tab = window.open('', '_blank');
    if (!tab) { ctl.openBlocked(); return; }
    tab.opener = null;
    void ctl.openFile(p.online).then((url) => {
      // an answer for a screen that has closed saves nothing
      if (!url || !shown.current) { tab.close(); return; }
      save(url);
      setTimeout(() => tab.close(), EMPTY_TAB_MS);
    });
  };
  const status = st.status !== 'ready' ? st.status : st.open === 'opening' ? 'opening' : st.open === 'failed' ? 'openError' : st.open === 'limit' ? 'openLimit' : 'idle';
  return <ReportScreen report={st.view ? reportScreenData(st.view) : NONE} status={status} online={p.online} look={p.look} onBack={goBack} onOpen={open} onRetry={() => void load(p.documentId)} />;
}
