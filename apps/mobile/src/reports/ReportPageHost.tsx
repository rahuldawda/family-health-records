import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { listReportValues, reportScreenData, stepZoom, type FamilyApi, type ListedValue } from '@fhr/core';
import { formatDate } from '@fhr/i18n';
import { REPORT_TYPE_WORD_KEY } from '@fhr/ui';
import { reviewApi } from '../review/api.ts';
import { PictureError, type Pictures } from '../review/pictures.ts';
import { useReportScreen } from './hooks.ts';
import { ReportPage, type PageState } from './ReportPage.tsx';

export interface ReportPageHostProps {
  documentId: string;
  /** The page asked for (1 is the first). */
  pageNo: number;
  /** The id of the value whose row to frame, or null. A value that is not of this report, or not readable, frames nothing. */
  rowId: string | null;
  api: FamilyApi;
  token: () => Promise<string | null>;
  /** The visit's file and pages; whoever made them disposes them. */
  pictures: Pictures;
  /** Asks the owner for new `pictures`, after these were dropped for want of a session. */
  renew: () => void;
  online: boolean;
  onBack: () => void;
}

/** Reads the report, the value's row and the page for DF-4. The signed link stays in the picture code; the page is a file in the app's private folder. */
export function ReportPageHost(p: ReportPageHostProps) {
  const { t } = useTranslation();
  const ctl = useReportScreen(p.api, p.token);
  const st = useSyncExternalStore(ctl.subscribe, ctl.state, ctl.state);
  const [attempt, setAttempt] = useState(0);
  const [pageNo, setPageNo] = useState(p.pageNo);
  const [zoom, setZoom] = useState(0);
  const [row, setRow] = useState<ListedValue | null | 'loading'>(p.rowId ? 'loading' : null);
  const [drawn, setDrawn] = useState<{ key: string; state: PageState }>({ key: '', state: { k: 'loading' } });
  // a picture or a failure is of one page and one try; anything else is still loading
  const key = `${pageNo}:${attempt}`;
  const dropped = useRef(false);
  const { load } = ctl;
  const { documentId, rowId, token: getToken, pictures, online } = p;
  useEffect(() => { void load(documentId); }, [load, documentId, attempt]);
  const view = st.view;
  // Only a report this account can read, not in Trash, has its file asked for.
  const unknown = !!view?.report.unknownVersion;
  const ready = st.status === 'ready' && view !== null && view.trashDays === null && !unknown;
  useEffect(() => {
    if (!rowId || !ready) return;
    let live = true;
    void (async () => {
      const tk = await getToken();
      const r = tk ? await reviewApi.ofReport(tk, documentId) : null;
      if (live) setRow(r && r.ok ? listReportValues(r.values).find((v) => v.id === rowId) ?? null : null);
    })().catch(() => { if (live) setRow(null); });
    return () => { live = false; };
  }, [documentId, rowId, getToken, ready, attempt]);
  const rowRead = row !== 'loading';
  // an address before the first page or past the last is no page: nothing is asked for (security plan S5-B10 R4.3)
  const pastEnd = view !== null && (pageNo < 1 || (view.report.pageCount !== null && pageNo > view.report.pageCount));
  useEffect(() => {
    if (!ready || !rowRead || pastEnd) return;
    let live = true;
    void (async () => {
      // every page asks who is here: after a sign-out or a refused session nothing held is shown (R3.1)
      if (!(await getToken())) { dropped.current = true; await pictures.dispose(); throw new PictureError('failed'); }
      if (!live) return;
      const w = await pictures.wholePage(documentId, pageNo);
      if (live) setDrawn({ key, state: { k: 'ready', ...w } });
    })().catch((e: unknown) => {
      if (!live) return;
      const kind = e instanceof PictureError ? e.kind : 'failed';
      setDrawn({ key, state: { k: kind === 'not_found' ? 'gone' : kind === 'rate_limited' ? 'limit' : kind === 'offline' && !online ? 'offline' : 'error' } });
    });
    return () => { live = false; pictures.leave(documentId, pageNo); };
  }, [ready, rowRead, pastEnd, documentId, pageNo, key, getToken, pictures]); // eslint-disable-line react-hooks/exhaustive-deps -- going offline later does not ask again
  const data = view ? reportScreenData(view) : null;
  const report = data ? {
    typeWord: t(REPORT_TYPE_WORD_KEY[data.type as keyof typeof REPORT_TYPE_WORD_KEY] ?? REPORT_TYPE_WORD_KEY.other),
    isLab: data.type === 'lab_report', date: data.documentDate ? formatDate(data.documentDate) : null, person: data.personName,
  } : null;
  const state: PageState = unknown ? { k: 'update' } : st.status === 'gone' || pastEnd || (view !== null && view.trashDays !== null) ? { k: 'gone' }
    : st.status === 'offline' ? { k: 'offline' }
      : st.status === 'error' ? { k: 'error' }
        : !ready || drawn.key !== key ? { k: 'loading' } : drawn.state;
  const value = row === 'loading' ? null : row;
  return (
    <ReportPage
      pageNo={pageNo} pageCount={data?.pages ?? null} report={report}
      row={value && value.pageNo !== null ? { name: value.name, pageNo: value.pageNo, box: value.box, ...(value.typed ? { typed: true } : {}) } : null}
      state={state} zoom={zoom} onBack={p.onBack}
      onZoom={(by) => setZoom((z) => stepZoom(z, by))} onPage={setPageNo} onRetry={() => { if (dropped.current) { dropped.current = false; p.renew(); } setAttempt((a) => a + 1); }}
    />
  );
}
