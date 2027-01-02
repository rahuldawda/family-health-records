import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { AccessibilityInfo, findNodeHandle } from 'react-native';
import { reportScreenData, type FamilyApi, type ReportScreenData } from '@fhr/core';
import { formatDate } from '@fhr/i18n';
import { reviewApi } from '../review/api.ts';
import { createPictures } from '../review/pictures.ts';
import { AddValueHost } from './AddValueHost.tsx';
import { useReportScreen } from './hooks.ts';
import { mayAnswer, openValuesToCheck, useReviewAccess } from '../review/index.ts';
import { ReportScreen } from './ReportScreen.tsx';
import { ReportValuesHost } from './ReportValuesHost.tsx';
import { SeeOnReport } from './SeeOnReport.tsx';

/** Home opens the source page of a summary value too (STORY-028 AC-8). */
export { SeeOnReport };

const NONE: ReportScreenData = { id: '', type: 'other', documentDate: null, lab: null, doctor: null, personName: '', adder: { kind: 'former' as const }, addedOn: '', pages: null, removedPages: 0, labels: [], handwritten: false, values: { read: 0, checked: 0, waiting: 0 } };

/** Connects the report screen to core: loads the report; Back and the retry are the app's. */
export function ReportHost(p: { documentId: string; api: FamilyApi; token: () => Promise<string | null>; online: boolean; onBack: () => void; /** The report is not there any more: the app drops it from the list it keeps. */ onGone?: (documentId: string) => void }) {
  const ctl = useReportScreen(p.api, p.token);
  const st = useSyncExternalStore(ctl.subscribe, ctl.state, ctl.state);
  const { load } = ctl;
  // "Check values": the one entry into Values to check, for this report's person, at this report, only for who may answer (the role is read once per sign-in)
  const role = useReviewAccess(p.api, p.token, st.view !== null && st.view.counts.waiting > 0);
  const view = st.view;
  const check = view && view.counts.waiting > 0 && view.trashDays === null && view.mayChange && !view.report.unknownVersion && role !== 'loading' && role !== null && mayAnswer(view.report.profileId)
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
  // one visit to this report holds its file and pages, so later pages ask for nothing new; leaving, a lock or a sign-out unmounts this and drops them
  const { token } = p;
  const [visit, setVisit] = useState(0); // a new one after the pictures were dropped for want of a session
  const pictures = useMemo(() => { void visit; return createPictures(reviewApi, token); }, [token, visit]);
  useEffect(() => () => { void pictures.dispose(); }, [pictures]);
  const [page, setPage] = useState<{ pageNo: number; valueId: string | null } | null>(null);
  const opener = useRef<unknown>(null);
  const open = (pageNo: number, valueId: string | null, node: unknown) => { opener.current = node; setPage({ pageNo, valueId }); };
  const focusOpener = () => {
    const h = opener.current ? findNodeHandle(opener.current as never) : null;
    if (h) setTimeout(() => AccessibilityInfo.setAccessibilityFocus(h), 100);
  };
  const close = () => { setPage(null); focusOpener(); };
  // "Add a missing value": once one was added the values are read again, and the counts of the report on the way back
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState(0);
  const onAdded = useCallback(() => setAdded((n) => n + 1), []);
  const mayAdd = view !== null && view.mayChange && view.trashDays === null && !view.report.unknownVersion && reportScreenData(view).type === 'lab_report';
  const report = st.view ? reportScreenData(st.view) : NONE;
  return (
    <>
      <ReportScreen
        report={report} status={st.status === 'ready' ? 'idle' : st.status} online={p.online} onBack={p.onBack} onRetry={() => void load(p.documentId)}
        onPage={(n, node) => open(n, null, node)} onCheck={check}
        values={(line) => <ReportValuesHost documentId={p.documentId} api={p.api} personId={st.view?.report.profileId ?? null} personName={report.personName} online={p.online} token={p.token} line={line} date={report.documentDate ? formatDate(report.documentDate) : null} inTrash={!!report.inTrash} onSee={(v, node) => open(v.pageNo ?? 1, v.id, node)} added={added} onAdd={mayAdd ? (node) => { opener.current = node; setAdding(true); } : undefined} />}
      />
      {adding && view ? <AddValueHost documentId={p.documentId} personId={view.report.profileId} pages={report.pages} pictures={pictures} token={p.token} online={p.online} onAdded={onAdded} onBack={() => { setAdding(false); focusOpener(); }} /> : null}
      {page ? <SeeOnReport documentId={p.documentId} pageNo={page.pageNo} valueId={page.valueId} api={p.api} token={p.token} pictures={pictures} renew={() => setVisit((v) => v + 1)} online={p.online} onClose={close} /> : null}
    </>
  );
}
