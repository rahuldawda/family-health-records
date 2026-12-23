import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { AccessibilityInfo, findNodeHandle } from 'react-native';
import { reportScreenData, type FamilyApi, type ReportScreenData } from '@fhr/core';
import { formatDate } from '@fhr/i18n';
import { reviewApi } from '../review/api.ts';
import { createPictures } from '../review/pictures.ts';
import { useReportScreen } from './hooks.ts';
import { ReportScreen } from './ReportScreen.tsx';
import { ReportValuesHost } from './ReportValuesHost.tsx';
import { SeeOnReport } from './SeeOnReport.tsx';

const NONE: ReportScreenData = { id: '', type: 'other', documentDate: null, lab: null, doctor: null, personName: '', adder: { kind: 'former' as const }, addedOn: '', pages: null, removedPages: 0, labels: [], handwritten: false, values: { read: 0, checked: 0, waiting: 0 } };

/** Connects the report screen to core: loads the report; Back and the retry are the app's. */
export function ReportHost(p: { documentId: string; api: FamilyApi; token: () => Promise<string | null>; online: boolean; onBack: () => void }) {
  const ctl = useReportScreen(p.api, p.token);
  const st = useSyncExternalStore(ctl.subscribe, ctl.state, ctl.state);
  const { load } = ctl;
  useEffect(() => { void load(p.documentId); }, [load, p.documentId]);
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
  const close = () => {
    setPage(null);
    const h = opener.current ? findNodeHandle(opener.current as never) : null;
    if (h) setTimeout(() => AccessibilityInfo.setAccessibilityFocus(h), 100);
  };
  const report = st.view ? reportScreenData(st.view) : NONE;
  return (
    <>
      <ReportScreen
        report={report} status={st.status === 'ready' ? 'idle' : st.status} online={p.online} onBack={p.onBack} onRetry={() => void load(p.documentId)}
        onPage={(n, node) => open(n, null, node)}
        values={(line) => <ReportValuesHost documentId={p.documentId} api={p.api} personId={st.view?.report.profileId ?? null} personName={report.personName} online={p.online} token={p.token} line={line} date={report.documentDate ? formatDate(report.documentDate) : null} inTrash={!!report.inTrash} onSee={(v, node) => open(v.pageNo ?? 1, v.id, node)} />}
      />
      {page ? <SeeOnReport documentId={p.documentId} pageNo={page.pageNo} valueId={page.valueId} api={p.api} token={p.token} pictures={pictures} renew={() => setVisit((v) => v + 1)} online={p.online} onClose={close} /> : null}
    </>
  );
}
