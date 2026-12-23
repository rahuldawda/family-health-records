import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { dayMonthYear, type ReviewState, type ReviewStore } from '@fhr/core';
import { PageTitle } from '../Heading.tsx';
import { Snack } from './Notices.tsx';
import { CheckCircle } from './parts.tsx';
import { reportTitle } from './words.ts';

/** VR-5 Report checked: shown after the last value of a report when more reports wait. */
export function ReportChecked(p: { state: ReviewState; store: ReviewStore; footer: ReactNode }) {
  const { t } = useTranslation();
  const rest = p.state.rest;
  const q = p.state.queue;
  const next = rest ? q.reports.find((r) => r.documentId === rest.nextId) : undefined;
  const title = rest?.doneDate ? t('review.rest.title', { date: dayMonthYear(rest.doneDate) }) : t('review.rest.titleUndated');
  return (
    <div className="page review review-rest">
      <PageTitle testId="review-rest-title" docTitle={t('review.title')}><CheckCircle /> {title}</PageTitle>
      <p data-testid="review-rest-count">{t('review.rest.count', { checked: rest?.checked ?? 0, total: rest?.total ?? 0 })}</p>
      {next ? <p data-testid="review-rest-next">{t('review.rest.next', { report: reportTitle(t, next.date), count: next.waiting })}</p> : null}
      <button type="button" className="btn btn-primary" data-testid="review-rest-carry-on" onClick={() => p.store.carryOn()}>{t('review.rest.carryOn')}</button>
      <button type="button" className="btn btn-outlined" data-testid="review-rest-stop" onClick={() => void p.store.back()}>{t('review.rest.stop')}</button>
      {p.footer}
      <Snack state={p.state} store={p.store} />
    </div>
  );
}
