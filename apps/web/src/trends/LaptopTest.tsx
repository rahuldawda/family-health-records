import { useTranslation } from 'react-i18next';
import { cardForRow, grouped, isSigned, keepSign, lineRowOf, ownRange, resultsOf, rowsById, seriesInfo, spokenSigned, testEntry, unitWords, type ChartRow, type Result, type Series } from '@fhr/core';
import { formatDate } from '@fhr/i18n';
import { Icon } from '../look/Icon.tsx';
import { LookChart } from '../look/LookChart.tsx';
import { Glyph } from '../look/Mark.tsx';
import { usePartsWords, useRangeWords } from '../look/range-words.ts';
import { Spoken } from '../Spoken.tsx';
import { wholeUnits } from '../Units.tsx';
import { usePointWords } from './words.ts';

/** Keeps the line of a lab that is still being read. */
const NBSP = '\u00a0';
const COMMA = ', ';

/** One test on a laptop (STORY-133; components.md section 9): the newest result large, all results in a chart, and the same results as a list, newest first. A date opens its report with that value chosen, where it can be corrected. */
export function LaptopTest({ name, series, rows, corrected, typed, labs = null, onOpenReport }: { /** The lab by report; null while that is read, and its room is kept. */ labs?: ReadonlyMap<string, string> | null; name: string; series: Series; rows: readonly ChartRow[]; corrected: ReadonlySet<string>; /** STORY-127: the values that were typed in by hand. */ typed: ReadonlySet<string>; onOpenReport: (documentId: string, valueId: string) => void }) {
  const { t } = useTranslation();
  const words = usePointWords();
  const rangeWords = useRangeWords();
  const partsWords = usePartsWords();
  const byId = rowsById([...rows]);
  const e = testEntry(series);
  if (!e) return null;
  const rangeOf = (r: Result): string => { const row = byId.get(r.id); const card = row ? cardForRow(row) : null; return card ? rangeWords(card) : ''; };
  const newest = rangeOf(e.latest);
  /** The range of an older result, only where its report printed another one than the newest (clinical decision of 2 January 2027; core's `ownRange`). */
  const own = (r: Result): string => {
    const row = byId.get(r.id); const latest = byId.get(e.latest.id); const o = row && latest ? ownRange(row, latest) : null;
    if (!o) return '';
    if (o.parts === null) return r.status === 'no_range' ? '' : t('look.noRange'); // without a status of its own the row says so already
    return keepSign([partsWords(o.parts), o.unit ?? '', o.asPrinted ? t('trends.words.asPrinted') : ''].filter((x) => x !== '').join(' '));
  };
  const word = (r: Result) => (!isSigned(r) && r.unread ? '' : r.status === 'high' ? t('status.high') : r.status === 'low' ? t('status.low') : r.status === 'in_range' ? t('status.inRange') : r.status === 'unclear' ? t('look.notSure') : t('look.noRange'));
  const state = (r: Result) => <span className={`look-mark look-status--${r.status === 'high' || r.status === 'low' ? r.status : 'none'}`}>{r.status === 'high' || r.status === 'low' ? <Glyph status={r.status} hollow={!r.verified} /> : null}{word(r)}</span>;
  /** The date of a result leads to its report, with a small arrow after it (components.md section 13). */
  const date = (r: Result, testId: string) => {
    const doc = byId.get(r.id)?.document_id ?? null;
    if (!doc || r.sourceDeleted) return <span>{formatDate(r.date)}</span>;
    return <button type="button" className="look-history__date look-date-link" data-testid={testId} data-point={r.id} aria-label={t('reports.values.seeName', { test: name, date: formatDate(r.date) })} onClick={() => onOpenReport(doc, r.id)}>{formatDate(r.date)}<Icon name="chevron-right" small /></button>;
  };
  const info = seriesInfo(series, byId);
  const card = byId.get(e.latest.id) ? cardForRow(byId.get(e.latest.id)!) : null;
  const list = [...resultsOf(series)].reverse();
  return (
    <div className="look-test">
      <div className="look-test__main">
        <p className="look-panel__value" data-testid="trend-latest">
          <Spoken spoken={isSigned(e.latest) ? spokenSigned(e.latestText, words, unitWords(e.unit)) : null}><span className="look-hero">{grouped(e.latestText)}</span> <span className="look-panel__unit">{wholeUnits(e.unit)}</span></Spoken>
        </p>
        <p className="look-test__line" data-testid="trend-latest-status">{state(e.latest)}{newest ? <span>{newest}</span> : null}{e.verified ? null : <span>{t('status.unverified')}</span>}{e.sourceDeleted ? <span>{t('status.sourceDeleted')}</span> : null}{date(e.latest, 'trend-latest-see')}</p>
        {card && card.reportedText !== null && lineRowOf(card) ? <p className="look-note look-note--ink2">{wholeUnits(t('summary.reportedAs', { value: card.reportedText, unit: card.reportedUnit ?? '' }))}</p> : null}
        {series.points.length > 0 ? <LookChart name={name} points={series.points} numbers testId="trend-chart-1" /> : <p className="look-note look-note--ink2" data-testid="trend-nochart-1">{t('trends.notDrawn.all')}</p>}
      </div>
      <ol className="look-history" data-testid="trend-results" aria-label={t('trends.table.caption', { test: name })}>
        {list.map((r) => {
          const range = own(r);
          const lab = labs?.get(byId.get(r.id)?.document_id ?? '') ?? '';
          const reported = info.get(r.id)?.reported;
          const notes = [range, r.verified ? '' : t('status.unverified'), typed.has(r.id) ? t('checkAll.typed') : '', corrected.has(r.id) ? t('changes.corrected') : '', r.sourceDeleted ? t('status.sourceDeleted') : '', isSigned(r) && series.points.length > 0 ? t('trends.table.notDrawn') : ''].filter((x) => x !== '');
          return (
            <li key={r.id} data-testid={`trend-result-${r.id}`}>
              {date(r, `trend-row-see-${r.id}`)}
              <span className="look-history__value"><Spoken spoken={isSigned(r) ? spokenSigned(r.text, words, unitWords(r.unit)) : null}>{isSigned(r) ? r.text : grouped(String(r.value))}</Spoken></span>
              {state(r)}
              {labs === null || lab || notes.length > 0 ? (
                <span className="look-note look-note--ink2 look-history__note">
                  {lab ? <span data-testid={`trend-row-lab-${r.id}`}>{lab}</span> : labs === null ? NBSP : null}{lab && notes.length > 0 ? COMMA : null}{notes.join(COMMA)}
                </span>
              ) : null}
              {reported ? <span className="look-note look-note--ink2 look-history__reported" data-testid={`trend-row-reported-${r.id}`}>{wholeUnits(t('trends.details.reported', { value: reported.text, unit: reported.unit }))}</span> : null}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
