import { useEffect, useRef, useSyncExternalStore } from 'react';
import { reportScreenData, type FamilyApi } from '@fhr/core';
import { hasInAppHistory, navigate } from '../router.ts';
import { mayAnswer, useReviewAccess } from '../review/access.ts';
import { clearReturning, markReturning } from './focus.ts';
import { useReportScreen } from './hooks.ts';
import { ReportScreen, type ReportScreenProps } from './ReportScreen.tsx';
import { beginDownload, endDownload, saveReportFile } from './save-report.ts';

/** Back to the screen that opened the report (the list or Activity, with focus on the row that opened it); with no earlier page in the app, to the list. */
const goBack = (): void => { markReturning(); if (hasInAppHistory()) history.back(); else navigate('/reports', true); };
const NONE = { id: '', type: 'other', documentDate: null, lab: null, doctor: null, personName: '', adder: { kind: 'former' as const }, addedOn: '', pages: null, removedPages: 0, labels: [], handwritten: false, values: { read: 0, checked: 0, waiting: 0 } };

/** STORY-114 AC15: who may change this report (the owner and a caregiver, or a member on their own profile) decides the line that says who can remove it. */
function ReportForRole({ api, token, personId, ...screen }: ReportScreenProps & { api: FamilyApi; token: () => Promise<string | null>; personId: string | undefined }) {
  const role = useReviewAccess(api, token);
  return <ReportScreen {...screen} mayChange={personId !== undefined && role !== 'loading' && role !== null && mayAnswer(personId)} />;
}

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
  return <ReportForRole api={p.api} token={p.token} personId={st.view?.report.profileId} report={st.view ? reportScreenData(st.view) : NONE} status={status} online={p.online} look={p.look} onBack={goBack} onOpen={download} onRetry={() => void load(p.documentId)} />;
}
