import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { takeValueFocus } from './visit.ts';

/** DF-3 "Pages" (S5-B10, contract sections 1 and 8): one link a stored page, so a report with no values can be looked at too. */
export function PageEntries(p: { documentId: string; pages: number; online: boolean; onPage: (pageNo: number) => void }) {
  const { t } = useTranslation();
  // Back from a page: focus returns to the entry that opened it. After the title takes focus on arrival.
  useEffect(() => {
    const id = takeValueFocus((testId) => testId.startsWith('report-page-link-'));
    if (id) document.querySelector<HTMLElement>(`[data-testid="${id}"]`)?.focus();
  }, []);
  return (
    <>
      <ul className="report-page-list">
        {Array.from({ length: p.pages }, (_, i) => i + 1).map((n) => (
          <li key={n}>
            <a
              className="btn btn-outlined report-page-entry" data-testid={`report-page-link-${n}`} href={`/reports/${p.documentId}/page/${n}`}
              aria-disabled={!p.online || undefined} aria-describedby={p.online ? undefined : 'report-pages-offline'}
              onClick={(e) => { e.preventDefault(); if (p.online) p.onPage(n); }}
            >
              {t('reports.page.title', { n, total: p.pages })}
            </a>
          </li>
        ))}
      </ul>
      {p.online ? null : <p className="note" id="report-pages-offline" data-testid="report-pages-offline">{t('family.needsConnection')}</p>}
    </>
  );
}
