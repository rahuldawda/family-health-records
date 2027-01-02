import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ListedValue } from '@fhr/core';
import { Icon } from '../look/Icon.tsx';
import { PageImage } from '../pages/PageImage.tsx';
import { PictureError } from '../review/pictures.ts';
import { endReportVisit, picturesFor } from './visit.ts';

type Drawn = { key: string; src?: string; fault?: 'gone' | 'limit' | 'offline' | 'failed' };

/**
 * The paper beside the values (STORY-133; components.md section 9): one page of the report with the chosen value's row framed, and the pages before and after. The file is asked for once in a visit to the report
 * (visit.ts) and stays in memory. A press on the page opens it large, as before.
 */
export function Paper(p: { documentId: string; token: () => Promise<string | null>; online: boolean; pages: number | null; page: number; onTurn: (page: number) => void; value: ListedValue | null; onLarge: (page: number) => void; alt: (page: number, row: string | null) => string }) {
  const { t } = useTranslation();
  const [attempt, setAttempt] = useState(0);
  const [drawn, setDrawn] = useState<Drawn>({ key: '' });
  const key = `${p.documentId}:${p.page}:${attempt}`;
  const { documentId, token: getToken, online, page } = p;
  const have = useRef('');
  useEffect(() => {
    if (!online || have.current === key) return undefined;
    let live = true;
    void (async () => {
      // every page asks who is here: after a sign-out elsewhere nothing held is shown
      if (!(await getToken())) { endReportVisit(); throw new PictureError('failed'); }
      if (!live) return;
      const w = await picturesFor(documentId, getToken).wholePage(documentId, page, null);
      if (live) { have.current = key; setDrawn({ key, src: w.src }); }
    })().catch((e: unknown) => {
      if (!live) return;
      const kind = e instanceof PictureError ? e.kind : 'failed';
      setDrawn({ key, fault: kind === 'not_found' ? 'gone' : kind === 'rate_limited' ? 'limit' : kind === 'offline' ? 'offline' : 'failed' });
    });
    return () => { live = false; };
  }, [documentId, page, key, getToken, online]);
  const now = drawn.key === key ? drawn : null;
  const onPage = p.value !== null && p.value.pageNo === p.page;
  const total = p.pages ?? p.page;
  const turn = (by: 1 | -1, label: string, icon: 'chevron-left' | 'chevron-right', testId: string) => {
    const off = p.page + by < 1 || p.page + by > total;
    return <button type="button" className="look-back look-paper__turn" data-testid={testId} aria-label={label} aria-disabled={off || undefined} onClick={() => { if (!off) p.onTurn(p.page + by); }}><Icon name={icon} /></button>;
  };
  return (
    <div className="look-paper" data-testid="report-paper">
      {total > 1 ? (
        <div className="look-paper__pages">
          {turn(-1, t('review.page.prev'), 'chevron-left', 'report-paper-prev')}
          <span role="status" data-testid="report-paper-page">{t('look.report.pageOf', { n: p.page, total })}</span>
          {turn(1, t('review.page.next'), 'chevron-right', 'report-paper-next')}
        </div>
      ) : null}
      {/* from the moment the report opens, above the page: the file opens by itself here (compliance, 2 January 2027) */}
      {online || now?.src ? <p className="look-open-note" data-testid="report-open-note">{t('reports.report.openNoteWeb')}</p> : null}
      <div className="look-paper__sheet">
        {now?.src ? (
          <button type="button" className="look-paper__open" data-testid="report-paper-open" onClick={() => p.onLarge(p.page)}>
            <PageImage src={now.src} alt={p.alt(p.page, onPage ? p.value!.name : null)} highlight={onPage ? p.value!.box : null} eager />
            <span className="visually-hidden">{t('review.crop.bigger')}</span>
          </button>
        ) : (
          <div className="look-paper__none" role={now?.fault && now.fault !== 'offline' ? 'alert' : 'status'} data-testid="report-paper-state">
            <p>{!online || now?.fault === 'offline' ? t('family.needsConnection') : now?.fault === 'limit' ? t('reports.report.openLimit') : now?.fault === 'gone' ? t('reports.report.gone') : now?.fault ? t('reports.page.failed') : t('reports.page.loading')}</p>
            {online && (now?.fault === 'failed' || now?.fault === 'offline') ? <button type="button" className="look-button look-button--line" data-testid="report-paper-retry" onClick={() => setAttempt((n) => n + 1)}>{t('common.tryAgain')}</button> : null}
          </div>
        )}
      </div>
      {onPage && !p.value!.box ? <p className="look-note look-note--ink2" data-testid="report-paper-nobox">{t('reports.page.nobox')}</p> : null}
    </div>
  );
}
