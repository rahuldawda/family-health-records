import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { doneKind, type ReviewState, type ReviewStore } from '@fhr/core';
import { PageTitle } from '../Heading.tsx';
import { useWidth } from '../trends/useSize.ts';
import { CheckCircle } from './parts.tsx';
import { Snack } from './Notices.tsx';
import { checkedLine, reportTitle, sizeLine } from './words.ts';
import { RowChevron } from '../RowChevron.tsx';

export interface ValuesToCheckProps {
  state: ReviewState; store: ReviewStore;
  /** "For Asha": the chosen person's name (shown only when there is a choice of people). */
  personName: string | null;
  /** The name the read-only line gives: the person's own name. */
  forName: string;
  canAnswer: boolean; online: boolean; calm: boolean;
  onBack: () => void; onDone: () => void; onSeeTrends: () => void; footer: ReactNode;
  /** STORY-127: the page that checks a whole report; without it (a viewer) a report opens at its first value. */
  onOpenReport?: (documentId: string) => void;
}

/** VR-1 Values to check: the chosen person's waiting values, by report; Start or Carry on opens the first value still waiting. */
export function ValuesToCheck(p: ValuesToCheckProps) {
  const { t } = useTranslation();
  const [ref, , win] = useWidth<HTMLDivElement>();
  const s = p.state;
  const q = s.queue;
  const wide = win >= 768;
  const checkedAny = q.counts.checked > 0 || s.answered > 0;
  const done = s.status === 'ready' && q.counts.waiting === 0;
  const skipped = s.skipped.length;
  const kind = done ? doneKind(s) : null;
  const open = (id: string) => { if (p.onOpenReport) p.onOpenReport(id); else p.store.start(id); };
  const start = p.canAnswer ? <button type="button" className="btn btn-primary review-start" data-testid="review-start" onClick={() => { const first = q.reports.find((r) => r.waiting > 0); if (p.onOpenReport && first) p.onOpenReport(first.documentId); else p.store.start(); }}>{checkedAny ? t('review.carryOn') : t('review.start')}</button>
    : <div className="review-readonly-row"><span aria-hidden="true">{t('common.iconInfo')}</span><p className="note review-readonly" data-testid="review-readonly">{t('review.onlyThese', { name: p.forName })}</p></div>;
  return (
    <div className="page review review-list" ref={ref}>
      <button type="button" className="btn btn-text btn-back" data-testid="review-back" onClick={p.onBack}>{t('common.back')}</button>
      <PageTitle testId="review-title" docTitle={t('review.title')}>{t('review.title')}</PageTitle>
      {s.status === 'loading' || s.status === 'idle' ? <p role="status" data-testid="review-loading">{t('review.loading')}</p> : null}
      {s.status === 'error' ? <div role="alert" data-testid="review-error"><p>{t('common.loadFailed')}</p><button type="button" className="btn btn-outlined" data-testid="review-retry" onClick={() => void p.store.retry()}>{t('common.tryAgain')}</button></div> : null}
      {s.status === 'offline' ? <div role="status" data-testid="review-offline"><p>{t('review.offline')}</p><p>{t('review.offlineLine')}</p><button type="button" className="btn btn-outlined" data-testid="review-retry" onClick={() => void p.store.retry()}>{t('common.tryAgain')}</button></div> : null}
      {s.status === 'ready' && s.lastFailed ? <p role="status" className="banner banner-error" data-testid="review-last-failed">{t('review.lastFailed')}</p> : null}
      {done && p.personName ? <p className="note" data-testid="review-person">{t('review.person', { name: p.personName })}</p> : null}
      {done ? (
        <div role="status" className="review-done" data-testid="review-done">
          <p className="review-done-title">{kind === 'none' ? <strong>{t('review.done.none')}</strong> : <><CheckCircle /> <strong>{t('review.done.title')}</strong></>}</p>
          {kind === 'some' ? <p>{t('review.done.lineSome')}</p> : null}
          <button type="button" className="btn btn-primary" data-testid="review-see-trends" onClick={p.onSeeTrends}>{t('review.done.trends')}</button>
          <button type="button" className="btn btn-outlined" data-testid="review-done-close" onClick={p.onDone}>{t('review.done.close')}</button>
        </div>
      ) : null}
      {s.status === 'ready' && !done ? (
        <>
          <p className="review-size" data-testid="review-size">{sizeLine(t, q.counts.waiting, q.counts.reports)}</p>
          {p.personName ? <p className="note" data-testid="review-person">{t('review.person', { name: p.personName })}</p> : null}
          {q.counts.waiting >= 5 ? <p className="note" data-testid="review-explain">{t('review.explain')}</p> : null}
          {wide ? (
            <table className="review-table" data-testid="review-list">
              <thead><tr><th scope="col">{t('review.listReport')}</th><th scope="col">{t('review.listChecked')}</th></tr></thead>
              <tbody>
                {q.reports.map((r) => (
                  <tr key={r.documentId}><td><a href="/values-to-check" className="link review-row" data-testid={`review-report-${r.documentId}`} onClick={(e) => { e.preventDefault(); open(r.documentId); }}>{reportTitle(t, r.date)}<span className="review-sr">{checkedLine(t, r)}</span></a></td><td aria-hidden="true">{checkedLine(t, r)}</td></tr>
                ))}
              </tbody>
            </table>
          ) : (
            <ul className="rows review-rows" data-testid="review-list" aria-label={t('review.list')}>
              {q.reports.map((r) => (
                <li key={r.documentId}><a href="/values-to-check" className="row review-row" data-testid={`review-report-${r.documentId}`} onClick={(e) => { e.preventDefault(); open(r.documentId); }}><span>{reportTitle(t, r.date)}<br /><span className="note">{checkedLine(t, r)}</span></span><RowChevron /></a></li>
              ))}
            </ul>
          )}
          {skipped > 0 ? <a href="/values-to-check" className="row review-row" data-testid="review-skipped" onClick={(e) => { e.preventDefault(); p.store.openSkipped(); }}><span>{t('review.skipped', { count: skipped })}<br /><span className="note">{t('review.skippedLine')}</span></span><RowChevron /></a> : null}
          {q.counts.unreadable > 0 ? <a href="/values-to-check" className="row review-row" data-testid="review-unreadable" onClick={(e) => { e.preventDefault(); p.store.openUnreadable(); }}>{t('review.unreadable', { count: q.counts.unreadable })}<RowChevron /></a> : null}
          {checkedAny ? <p className="note" data-testid="review-progress">{t('review.progress', { checked: q.counts.checked, left: q.counts.waiting })}</p> : null}
          {start}
        </>
      ) : null}
      {p.footer}
      <Snack state={p.state} store={p.store} />
    </div>
  );
}
