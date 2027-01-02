import { useEffect, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { listReportValues, reportScreenData, stepZoom, type FamilyApi, type ListedValue } from '@fhr/core';
import { formatDate } from '@fhr/i18n';
import { REPORT_TYPE_WORD_KEY } from '@fhr/ui';
import { reviewApi } from '../review/api.ts';
import { PictureError } from '../review/pictures.ts';
import { useReportScreen } from './hooks.ts';
import { ReportPage, type PageState } from './ReportPage.tsx';
import { endReportVisit, overlayPicturesFor, picturesFor } from './visit.ts';

export interface ReportPageHostProps {
  documentId: string;
  /** The page asked for (1 is the first). */
  pageNo: number;
  /** The id of the value whose row to frame, or null. A value that is not of this report, or not readable, frames nothing. */
  rowId: string | null;
  api: FamilyApi;
  token: () => Promise<string | null>;
  online: boolean;
  look: 'standard' | 'calm';
  onBack: () => void;
  /** Over a chart: its own visit. */
  overlay?: boolean;
  correct?: { label: string; onPress: () => void } | undefined;
}

/** Reads the report, the value's row and the page for DF-4. The signed link never leaves the picture code; the page is a `data:image/` string in memory. */
export function ReportPageHost(p: ReportPageHostProps) {
  const { t } = useTranslation();
  const ctl = useReportScreen(p.api, p.token);
  const st = useSyncExternalStore(ctl.subscribe, ctl.state, ctl.state);
  const [attempt, setAttempt] = useState(0);
  const [pageNo, setPageNo] = useState(p.pageNo);
  const [zoom, setZoom] = useState(0);
  const [row, setRow] = useState<ListedValue | null | 'loading'>(p.rowId ? 'loading' : null);
  const [drawn, setDrawn] = useState<{ key: string; pageCount: number | null; state: PageState }>({ key: '', pageCount: null, state: { k: 'loading' } });
  // a picture or a failure is of one page and one try; anything else is still loading
  const key = `${pageNo}:${attempt}`;
  const { load } = ctl;
  const { documentId, rowId, token: getToken, overlay } = p;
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
      // every page asks who is here: after a sign-out elsewhere or a refused session nothing held is shown (R3.1)
      if (!(await getToken())) { endReportVisit(); throw new PictureError('failed'); }
      if (!live) return;
      const pictures = overlay ? overlayPicturesFor(documentId, getToken) : picturesFor(documentId, getToken);
      const w = await pictures.wholePage(documentId, pageNo, null);
      if (live) setDrawn({ key, pageCount: w.pageCount, state: { k: 'ready', src: w.src } });
    })().catch((e: unknown) => {
      if (!live) return;
      const kind = e instanceof PictureError ? e.kind : 'failed';
      const k = kind === 'not_found' ? 'gone' : kind === 'rate_limited' ? 'limit' : kind === 'offline' && !navigator.onLine ? 'offline' : 'error';
      setDrawn((d) => ({ key, pageCount: d.pageCount, state: { k } }));
    });
    return () => { live = false; };
  }, [ready, rowRead, pastEnd, documentId, pageNo, key, getToken, overlay]);
  const data = view ? reportScreenData(view) : null;
  const report = data ? {
    typeWord: t(REPORT_TYPE_WORD_KEY[data.type as keyof typeof REPORT_TYPE_WORD_KEY] ?? REPORT_TYPE_WORD_KEY.other),
    isLab: data.type === 'lab_report', date: data.documentDate ? formatDate(data.documentDate) : null, person: data.personName,
  } : null;
  const state: PageState = unknown ? { k: 'update' } : st.status === 'gone' || (view !== null && view.trashDays !== null) ? { k: 'gone' }
    : pastEnd ? { k: 'no_page' }
    : st.status === 'offline' ? { k: 'offline' }
      : st.status === 'error' ? { k: 'error' }
        : !ready || drawn.key !== key ? { k: 'loading' } : drawn.state;
  const value = row === 'loading' ? null : row;
  return (
    <ReportPage
      pageNo={pageNo} pageCount={drawn.pageCount ?? data?.pages ?? null} report={report}
      correct={p.correct && value ? { ...p.correct, off: !p.online } : undefined}
      row={value && value.pageNo !== null ? { name: value.name, pageNo: value.pageNo, box: value.box, ...(value.typed ? { typed: true } : {}) } : null}
      state={state} zoom={zoom} look={p.look} onBack={p.onBack}
      onZoom={(by) => setZoom((z) => stepZoom(z, by))} onPage={setPageNo} onRetry={() => setAttempt((a) => a + 1)}
    />
  );
}
