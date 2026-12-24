import { useTranslation } from 'react-i18next';
import { formatDate } from '@fhr/i18n';
import { REPORT_TYPE_WORD_KEY } from '@fhr/ui';
import type { ReportRowView } from '@fhr/core';
import { navigate, onLinkClick } from '../router.ts';
import { rememberFocus } from './focus.ts';

// A space between the parts, so a link's own text reads "Lab report 14 Jun 2026 ..." (its name is what is on screen).
const SP = ' ';

export const reportPath = (id: string): string => `/reports/${id}`;

/** The words of one row, once, for the visible texts and the one accessible name. */
export function useRowWords(r: ReportRowView, person: string | null, canCheck = false) {
  const { t } = useTranslation();
  const type = t(REPORT_TYPE_WORD_KEY[r.typeKey]);
  const date = r.documentDate ? formatDate(r.documentDate) : t('reports.row.noDate');
  const out = r.counts.out > 0 ? t('reports.row.out', { count: r.counts.out }) : null;
  // who may check reads how many wait; everyone else that some do (design, DF-1)
  const waiting = r.counts.waiting > 0 ? (canCheck ? t('reports.row.toCheck', { count: r.counts.waiting }) : t('reports.row.waiting')) : null;
  const handwritten = r.handwritten ? t('reports.row.handwritten') : null;
  // One focus stop, one name: "<type>, <date>, <lab>, <person>, <n> out of range, values waiting, handwritten", each part only when shown.
  const label = [type, date, r.lab, person, out, waiting, handwritten].filter((x): x is string => !!x).join(', ');
  return { type, date, out, waiting, handwritten, label };
}

/** The chips of a row: an icon (drawn by the style, hidden from readers) and words, never colour only. */
export function RowChips({ r, w }: { r: ReportRowView; w: ReturnType<typeof useRowWords> }) {
  const arrows = r.counts.outHigh > 0 && r.counts.outLow > 0 ? 'both' : r.counts.outLow > 0 ? 'low' : 'high';
  return (
    <>
      {w.out ? <span className={`chip report-chip report-chip--out report-chip--${arrows}`} data-testid={`reports-row-out-${r.id}`}>{w.out}</span> : null}{SP}
      {w.waiting ? <span className="chip report-chip report-chip--waiting" data-testid={`reports-row-waiting-${r.id}`}>{w.waiting}</span> : null}{SP}
      {w.handwritten ? <span className="chip report-chip report-chip--handwritten" data-testid={`reports-row-handwritten-${r.id}`}>{w.handwritten}</span> : null}
    </>
  );
}

/** A row on a narrow window (and at 200% zoom): the whole row is the one link; its name is its visible text. */
export function StackedRow({ r, person, showPerson, canCheck }: { r: ReportRowView; person: string | null; showPerson: boolean; canCheck?: boolean }) {
  const w = useRowWords(r, showPerson ? person : null, canCheck);
  const path = reportPath(r.id);
  return (
    <li className="report-li">
      <a className="report-row" href={path} data-testid={`reports-row-${r.id}`} onClick={(e) => { rememberFocus(`reports-row-${r.id}`); onLinkClick(path)(e); }}>
        <span className="report-row-head">
          <span className="report-type" data-testid={`reports-row-type-${r.id}`}>{w.type}</span>{SP}
          <span className="report-date" data-testid={`reports-row-date-${r.id}`}>{w.date}</span>{SP}
        </span>
        {r.lab ? <><span className="report-lab" data-testid={`reports-row-lab-${r.id}`}>{r.lab}</span>{SP}</> : null}
        {showPerson && person ? <><span className="report-person" data-testid={`reports-row-person-${r.id}`}>{person}</span>{SP}</> : null}
        <span className="report-chips"><RowChips r={r} w={w} /></span>
      </a>
    </li>
  );
}

/** A row of the table (768 and up): the Date cell holds the one link; the row is also clickable as a convenience. */
export function TableRow({ r, person, showPerson, canCheck }: { r: ReportRowView; person: string | null; showPerson: boolean; canCheck?: boolean }) {
  const w = useRowWords(r, showPerson ? person : null, canCheck);
  const path = reportPath(r.id);
  return (
    <tr className="report-tr" onClick={(e) => { if ((e.target as HTMLElement).closest('a')) return; rememberFocus(`reports-row-${r.id}`); navigate(path); }}>
      <td className="report-td-date">
        <a className="report-row-link" href={path} data-testid={`reports-row-${r.id}`} aria-label={w.label} onClick={(e) => { rememberFocus(`reports-row-${r.id}`); onLinkClick(path)(e); }}>
          <span className="report-sr">{w.type}{SP}</span>
          <span data-testid={`reports-row-date-${r.id}`}>{w.date}</span>
        </a>
      </td>
      <td data-testid={`reports-row-type-${r.id}`}>{w.type}</td>
      <td>{r.lab ? <span data-testid={`reports-row-lab-${r.id}`}>{r.lab}</span> : null}</td>
      {showPerson ? <td>{person ? <span data-testid={`reports-row-person-${r.id}`}>{person}</span> : null}</td> : null}
      <td className="report-td-status"><RowChips r={r} w={w} /></td>
    </tr>
  );
}
