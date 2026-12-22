import { useEffect, useRef, useSyncExternalStore, type KeyboardEvent, type MouseEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { addedBy, todayInIndia, type FamilyApi } from '@fhr/core';
import { formatDate } from '@fhr/i18n';
import { REPORT_TYPE_WORD_KEY } from '@fhr/ui';
import { PageTitle } from '../Heading.tsx';
import { DisclaimerFooter } from '../DisclaimerFooter.tsx';
import { hasInAppHistory, navigate } from '../router.ts';
import { useReportScreen } from './hooks.ts';
import './reports.css';

/** Back to the screen that opened the report (the list or Activity, with focus on the row that opened it); with no earlier page in the app, to the list. */
const goBack = (): void => { if (hasInAppHistory()) history.back(); else navigate('/reports', true); };

/**
 * DF-3 Report (S5-B9): the header, "Added by", labels, pages, the values line and, on the web, "Open file". Only `report-back` and `report-open` can take focus. No edit,
 * no page strip, no value list: each arrives in the PR that builds what it opens (S5-B10, S5-A11, S6-B5).
 */
export function ReportScreen(p: { documentId: string; api: FamilyApi; token: () => Promise<string | null>; online: boolean; look: 'standard' | 'calm' }) {
  const { t } = useTranslation();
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

  const back = <button type="button" className="btn btn-text btn-back" data-testid="report-back" onClick={goBack}>{t('common.back')}</button>;
  if (st.status === 'loading') return <main className="page report-screen">{back}<p role="status" data-testid="report-loading">{t('reports.report.loading')}</p></main>;
  if (st.status === 'gone') {
    return <main className="page report-screen">{back}<p role="alert" data-testid="report-gone">{t('reports.report.gone')}</p></main>;
  }
  if (st.status === 'error' || st.status === 'offline') {
    return (
      <main className="page report-screen">
        {back}
        {st.status === 'error' ? <div role="alert" data-testid="report-error"><p>{t('common.loadFailed')}</p></div> : <div role="status" data-testid="report-offline"><p><strong>{t('family.needsConnection')}</strong></p><p>{t('person.offlineHelp')}</p></div>}
        <button type="button" className="btn btn-primary" data-testid="report-retry" onClick={() => void load(p.documentId)}>{t('common.tryAgain')}</button>
      </main>
    );
  }
  const v = st.view;
  if (!v) return null;
  const r = v.report;
  const type = t(REPORT_TYPE_WORD_KEY[r.typeKey]);
  const date = r.documentDate ? formatDate(r.documentDate) : null;
  const added = formatDate(todayInIndia(new Date(r.createdAt)));
  const line = v.line;
  const lineText = {
    readNoneChecked: t('reports.report.valuesRead', { count: line.n }),
    someChecked: t('reports.report.valuesSome', { count: line.c, waiting: line.w }),
    allChecked: t('reports.report.valuesAll', { count: line.c }),
    noneReadPdf: t('reports.report.valuesNonePdf'),
    notRead: t('reports.report.valuesNotRead'),
  }[line.key];
  const inTrash = v.trashDays !== null;
  const opening = st.open === 'opening';
  const offline = !p.online;

  // One new tab per press: the tab is opened in the press itself (so the browser allows it), then sent to the signed link, which is never put in the page, the history or storage.
  const open = (e: MouseEvent | KeyboardEvent) => {
    e.preventDefault();
    if (opening || offline) return;
    const tab = window.open('', '_blank');
    if (tab) tab.opener = null;
    void ctl.openFile(p.online).then((url) => {
      if (url && tab) tab.location.replace(url);
      else tab?.close();
    });
  };

  return (
    <main className="page report-screen">
      {back}
      <PageTitle testId="report-title">{date ? t('reports.report.title', { type, date }) : t('reports.report.titleUndated', { type })}</PageTitle>
      <div className="report-head">
        <p data-testid="report-person">{t('reports.person', { name: v.person })}</p>
        <p className="note report-added-by" data-testid="report-added-by">{addedBy({ adder: v.adder, person: v.person, addedOn: added }, (k, o) => t(k, o ?? {}))}</p>
        <p><span className="chip" data-testid="report-type">{type}</span></p>
        <p data-testid="report-date">{date ? t('reports.report.date', { date }) : t('reports.report.dateNone')}</p>
        {r.lab ? <p data-testid="report-lab">{t('reports.report.lab', { name: r.lab })}</p> : null}
        {r.doctor ? <p data-testid="report-doctor">{t('reports.report.doctor', { name: r.doctor })}</p> : null}
        {r.notOptimised ? <p><span className="chip report-chip" data-testid="report-chip-not-optimised">{t('reports.report.notOptimised')}</span></p> : null}
        {r.notOptimised ? <p className="note" data-testid="report-not-optimised-line">{t('reports.report.notOptimisedLine')}</p> : null}
        {r.handwritten ? <p><span className="chip report-chip report-chip--handwritten" data-testid="report-chip-handwritten">{t('reports.report.handwritten')}</span></p> : null}
        {r.pageCount !== null ? <p data-testid="report-pages">{t('common.pages', { count: r.pageCount })}</p> : null}
        {r.removedPageCount > 0 ? <p data-testid="report-removed-pages">{t('reports.report.removed', { count: r.removedPageCount })}</p> : null}
        <p className="report-values" data-testid="report-values-line">{lineText}</p>
      </div>
      {inTrash ? <p className="report-trash" data-testid="report-in-trash">{t('reports.report.inTrash', { count: v.trashDays ?? 0 })}</p> : (
        <>
          <a
            href="#open" role="button" target="_blank" rel="noopener noreferrer" className="report-open" data-testid="report-open"
            aria-disabled={offline || undefined} aria-describedby={offline ? 'report-open-offline' : undefined}
            onClick={open} onKeyDown={(e) => { if (e.key === ' ') open(e); }}
          >
            {opening ? <span data-testid="report-opening" role="status">{t('reports.report.opening')}</span> : t('reports.report.openWeb')}
          </a>
          {offline ? <p className="note" id="report-open-offline" data-testid="report-open-offline">{t('family.needsConnection')}</p> : null}
          {st.open === 'failed' ? <p role="alert" className="error-text" data-testid="report-open-error">{t('reports.report.openFailed')}</p> : null}
          {st.open === 'limit' ? <p role="alert" className="error-text" data-testid="report-open-limit">{t('reports.report.openLimit')}</p> : null}
          <p className="note" data-testid="report-open-note">{t('reports.report.openNote')}</p>
        </>
      )}
      <DisclaimerFooter mode={p.look} />
    </main>
  );
}
