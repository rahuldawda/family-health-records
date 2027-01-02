import { useEffect, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { LoadFailed } from '../look/Notice.tsx';
import { ZOOM_STEPS } from '@fhr/core';
import { PageTitle } from '../Heading.tsx';
import { PageHead } from '../look/PageTop.tsx';
import { SignButton } from '../SignButton.tsx';
import { PageImage, type PageHighlight } from '../pages/PageImage.tsx';
import { StatusChip } from '../RangeStatus.tsx';
import { DisclaimerFooter } from '../DisclaimerFooter.tsx';
import { DocumentUpdateApp } from '../upload/DocumentUpdateApp.tsx';
import './reports.css';

export type PageState = { k: 'loading' } | { k: 'ready'; src: string } | { k: 'error' | 'offline' | 'limit' | 'gone' | 'no_page' | 'update' };

export interface ReportPageProps {
  pageNo: number;
  /** Null until the report says how many pages it has. */
  pageCount: number | null;
  /** The report line's parts (the type word as shown), or null while the report is read. */
  report: { typeWord: string; isLab: boolean; date: string | null; person: string } | null;
  /** The row asked for, when the value is one of this report's: its page and box. A value with no box has `box: null`. */
  row: { name: string; pageNo: number; box: PageHighlight | null; /** A person added it: the app did not read it from this page. */ typed?: boolean } | null;
  state: PageState;
  zoom: number;
  look: 'standard' | 'calm';
  onBack: () => void;
  onZoom: (by: 1 | -1) => void;
  onPage: (pageNo: number) => void;
  onRetry: () => void;
  offlineBanner?: ReactNode;
  /** "Correct", for the value whose row is framed. */
  correct?: { label: string; onPress: () => void; off: boolean } | undefined;
}

/** DF-4 Report page (S5-B10, STORY-015 AC2, AC3): one stored page with the value's row framed, bigger and smaller, and the pages before and after. It draws; the host reads. */
export function ReportPage(p: ReportPageProps) {
  const { t } = useTranslation();
  const calm = p.look === 'calm';
  const region = useRef<HTMLDivElement>(null);
  const total = p.pageCount;
  const onRowPage = p.row !== null && p.row.pageNo === p.pageNo;
  const box = onRowPage ? p.row!.box : null;
  const scale = ZOOM_STEPS[p.zoom] ?? 1;
  const title = total ? t('reports.page.title', { n: p.pageNo, total }) : t('reports.page.titleOnly', { n: p.pageNo });
  const regionName = t('review.page.region', { n: p.pageNo, total: total ?? p.pageNo });
  const altBase = p.report?.date
    ? p.report.isLab ? t('reports.page.altLab', { n: p.pageNo, total: total ?? p.pageNo, date: p.report.date }) : t('reports.page.altOther', { n: p.pageNo, total: total ?? p.pageNo, date: p.report.date })
    : regionName;
  const alt = onRowPage ? t('reports.page.altRow', { page: altBase, test: p.row!.name }) : altBase;
  const src = p.state.k === 'ready' ? p.state.src : null;
  // The row is brought to the middle of the page's own box: instant, and the window stays where it is.
  const showRow = () => {
    const r = region.current;
    const mark = r?.querySelector<HTMLElement>('.page-highlight');
    if (!r || !mark || !r.scrollTo) return;
    const a = r.getBoundingClientRect(); const b = mark.getBoundingClientRect();
    r.scrollTo({ top: r.scrollTop + (b.top - a.top) - (r.clientHeight - b.height) / 2, left: r.scrollLeft + (b.left - a.left) - (r.clientWidth - b.width) / 2 });
  };
  useEffect(showRow, [src, scale]);
  // Once, when the row's page first shows: on a phone the box does not scroll, so the window (or the dialog over a chart) brings the row above the tab bar. A later size change leaves the window alone.
  const shown = useRef(false);
  const onPicture = () => {
    showRow();
    const mark = region.current?.querySelector<HTMLElement>('.page-highlight');
    if (shown.current || !mark?.scrollIntoView) return;
    shown.current = true;
    const bar = document.querySelector('.appnav, .calm-tabs')?.getBoundingClientRect();
    const bottom = bar && bar.top > window.innerHeight / 2 ? bar.top : window.innerHeight;
    const at = mark.getBoundingClientRect();
    if (at.top < 0 || at.bottom > bottom) mark.scrollIntoView({ block: 'center', inline: 'nearest' });
  };
  // STORY-057 AC5: a file of a version this build cannot read. The message, with its own Back, takes the page's place (as on the report).
  if (p.state.k === 'update') {
    return (
      <main className={`page report-page report-page--${p.look}`} data-testid="report-page">
        <PageHead><PageTitle testId="report-page-title" docTitle={title}>{title}</PageTitle></PageHead>
        <DocumentUpdateApp onBack={p.onBack} look={p.look} />
        <DisclaimerFooter mode={p.look} />
      </main>
    );
  }
  const size = `btn btn-outlined report-page-btn`;
  const atFirst = p.pageNo <= 1;
  const atLast = total !== null && p.pageNo >= total;
  // an address past the last page: the report is there, the page is not, so there is nothing to size or to step from
  const noPage = p.state.k === 'no_page';
  return (
    <main className={`page report-page report-page--${p.look}`} data-testid="report-page">
      {/* the tab title holds no test or person name (security plan R4.2) */}
      <PageHead
        onBack={p.onBack} backTestId="report-page-back"
        actions={p.correct ? <button type="button" className="look-button look-button--text" data-testid="report-page-correct" aria-label={p.correct.label} aria-disabled={p.correct.off || undefined} onClick={() => { if (!p.correct?.off) p.correct?.onPress(); }}>{t('changes.correct')}</button> : undefined}
      ><PageTitle testId="report-page-title" docTitle={title}>{title}</PageTitle></PageHead>
      {p.offlineBanner}
      {p.report ? <p data-testid="report-page-report">{p.report.date ? t('reports.page.report', { type: p.report.typeWord, date: p.report.date, name: p.report.person }) : t('reports.page.reportUndated', { type: p.report.typeWord, name: p.report.person })}</p> : null}
      {onRowPage && box ? <p><span className="chip report-chip report-chip--row" data-testid="report-page-row">{t('reports.page.row', { test: p.row!.name })}</span></p> : null}
      {onRowPage && !box ? <p data-testid="report-page-nobox">{t('reports.page.nobox')}</p> : null}
      {onRowPage && p.row!.typed ? <p><StatusChip kind="typed" size={calm ? 'calm' : 'standard'} testId="report-page" /></p> : null}
      {noPage ? null : <div className="report-page-buttons">
        <div className="report-page-group">
          <SignButton sign="bigger" name={t('review.crop.bigger')} calm={calm} className={size} testId="report-page-bigger" off={p.zoom >= ZOOM_STEPS.length - 1} onPress={() => p.onZoom(1)} />
          <SignButton sign="smaller" name={t('review.crop.smaller')} calm={calm} className={size} testId="report-page-smaller" off={p.zoom <= 0} onPress={() => p.onZoom(-1)} />
          <span role="status" className="visually-hidden" data-testid="report-page-size">{t('reports.page.size', { percent: Math.round(scale * 100) })}</span>
        </div>
        {total !== null && total > 1 ? (
          <div className="report-page-group">
            <SignButton sign="back" name={t('review.page.prev')} calm={calm} className={size} testId="report-page-prev" off={atFirst} onPress={() => { if (!atFirst) p.onPage(p.pageNo - 1); }} />
            <SignButton sign="on" name={t('review.page.next')} calm={calm} className={size} testId="report-page-next" off={atLast} onPress={() => { if (!atLast) p.onPage(p.pageNo + 1); }} />
          </div>
        ) : null}
      </div>}
      {p.state.k === 'loading' ? <p role="status" data-testid="report-page-loading">{t('reports.page.loading')}</p> : null}
      {src ? (
        <div ref={region} className="report-page-region" data-testid="report-page-region" role="region" aria-label={regionName} tabIndex={0} onLoadCapture={onPicture}>
          <PageImage src={src} alt={alt} highlight={box} width={`${scale * 100}%`} eager />
        </div>
      ) : null}
      {p.state.k === 'error' ? <LoadFailed calm="filled" words={t('reports.page.failed')} wordsTestId="report-page-error" retryTestId="report-page-retry" onRetry={p.onRetry} /> : null}
      {p.state.k === 'offline' ? <LoadFailed offline calm="filled" words={t('family.needsConnection')} wordsTestId="report-page-offline" retryTestId="report-page-retry" onRetry={p.onRetry} /> : null}
      {p.state.k === 'limit' ? <p role="alert" data-testid="report-page-limit">{t('reports.report.openLimit')}</p> : null}
      {p.state.k === 'gone' ? <p data-testid="report-page-gone">{t('reports.report.gone')}</p> : null}
      {noPage ? <p data-testid="report-page-gone">{t('reports.page.notInReport')}</p> : null}
      <DisclaimerFooter mode={p.look} />
    </main>
  );
}
