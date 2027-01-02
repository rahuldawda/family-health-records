import { useTranslation } from 'react-i18next';
import { cardForRow, grouped, homeName, isSigned, keepSign, rangeLine, rangeParts, rowsById, signedOf, spokenSigned, testGroups, trendGrid, unitWords, type ChartRow, type PresetKey, type Series, type TrendCell } from '@fhr/core';
import { formatDate } from '@fhr/i18n';
import { Icon } from '../look/Icon.tsx';
import { Spark } from '../look/LookChart.tsx';
import { Glyph } from '../look/Mark.tsx';
import { useTextEnv } from '../summary/SummaryCard.tsx';
import { wholeUnits } from '../Units.tsx';
import { groupLabel } from './labels.ts';
import { usePointWords } from './words.ts';

// between the parts of a row, so that its own text reads as words
const SP = ' ';

/** "Find a test": by its name, another name for it or with one letter wrong (core's `testGroups`). On a phone its words stand over it; on a laptop it is in the top line and has them inside. */
export function FindTest({ query, onQuery, phone }: { query: string; onQuery: (q: string) => void; phone: boolean }) {
  const { t } = useTranslation();
  return (
    <div className="look-find">
      <label className={phone ? undefined : 'visually-hidden'} htmlFor="trends-search">{t('trends.search')}</label>
      <Icon name="search" small />
      <input id="trends-search" type="search" data-testid="trends-search" autoComplete="off" placeholder={phone ? undefined : t('trends.search')} value={query} onChange={(e) => onQuery(e.target.value)} />
    </div>
  );
}

/** Trends on a laptop (STORY-133; components.md section 9): every test at once, in groups, each with its newest result and its line. A test opens its page; a group's name opens its tests in one chart, where there is one. */
export function LaptopTrends({ series, rows, query = '', waiting = 0, onOpenTest, onOpenPreset }: { series: Series[]; /** "Find a test": what is typed there. */ query?: string; /** Values that are not here because nobody has checked them. */ waiting?: number; /** The chart rows behind the series: the newest one of a test has the words of its range. */ rows: readonly ChartRow[]; onOpenTest: (code: string) => void; onOpenPreset: (key: PresetKey) => void }) {
  const { t } = useTranslation();
  const words = usePointWords();
  const env = useTextEnv();
  const byId = rowsById(rows);
  // the lines keep their years while somebody searches, so the whole is measured and then the tests that do not answer are left out
  const grid = trendGrid(series.filter((s) => s.points.length > 0 || signedOf(s).length > 0));
  if (!grid) return null;
  const found = query.trim() === '' ? null : new Set(testGroups(series, query).flatMap((g) => g.tests.map((e) => e.code)));
  const groups = found ? grid.groups.map((g) => ({ ...g, cells: g.cells.filter((c) => found.has(c.code)) })).filter((g) => g.cells.length > 0) : grid.groups;
  if (groups.length === 0) return <p role="status" data-testid="trends-no-match">{t('trends.noMatch')}</p>;
  // The range in numbers is not on a row: its limits are the lines of the small chart, and a screen reader hears it. Printed words that are not limits have no line, so they stand there (STORY-107 AC7).
  const range = (c: TrendCell): { text: string; seen: boolean } => {
    const row = byId.get(c.latest.id); const card = row ? cardForRow(row) : null;
    return card ? { text: keepSign(rangeLine(card, env) ?? ''), seen: rangeParts(card)?.kind === 'words' } : { text: '', seen: false };
  };
  const word = (c: TrendCell) => (c.unread ? '' : c.status === 'high' ? t('status.high') : c.status === 'low' ? t('status.low') : c.status === 'in_range' ? t('status.inRange') : c.status === 'unclear' ? t('look.notSure') : t('look.noRange'));
  const notes = (c: TrendCell) => [c.verified ? '' : t('status.unverified'), c.sourceDeleted ? t('status.sourceDeleted') : '', c.older ? t('look.older', { date: formatDate(c.lastDate) }) : ''].filter((x) => x !== '');
  return (
    <div className="look-trends" data-testid="trends-list" role="group" aria-label={t('trends.tests')}>
      {groups.map((g) => (
        <section key={g.key} className="look-trends__group">
          <h2 className="look-trends__name" data-testid={`trends-group-${g.key}`}>{g.preset ? <button type="button" className="look-trends__all" data-testid={`trends-preset-${g.preset}`} onClick={() => onOpenPreset(g.preset!)}>{groupLabel(t, g.key)}<Icon name="chevron-right" small /></button> : groupLabel(t, g.key)}</h2>
          <ul className="look-trends__cells">
            {g.cells.map((c) => {
              // the words that stand in the cell, in their order, then the full name and the value in words (WCAG 2.5.3)
              const spoken = isSigned(c.latest) ? spokenSigned(c.latestText, words, unitWords(c.unit)) : `${grouped(c.latestText)} ${unitWords(c.unit)}`;
              const r = range(c);
              const shown = [homeName(c), grouped(c.latestText), c.unit, word(c), r.seen ? r.text : '', notes(c).join(', ')].filter((x) => x !== '').join(' ');
              return (
                <li key={c.code}>
                  <button type="button" className="look-cell" data-testid={`trends-row-${c.code}`} aria-label={[shown, homeName(c) === c.name ? '' : c.name, spoken === `${grouped(c.latestText)} ${c.unit}` ? '' : spoken, r.seen ? '' : r.text, t('trends.row.count', { count: c.count })].filter((x) => x !== '').join(', ')} onClick={() => onOpenTest(c.code)}>
                    <span className="look-cell__name">{homeName(c)}</span>{SP}
                    <span className="look-cell__line">
                      <span className="look-cell__value" data-testid={`trends-row-latest-${c.code}`}>{grouped(c.latestText)}</span>{SP}
                      <span className="look-unit">{wholeUnits(c.unit)}</span>{SP}
                      <span className={`look-cell__state look-status--${c.unread ? 'none' : c.status}`} data-testid={`trends-row-status-${c.code}`}>{c.status === 'high' || c.status === 'low' ? <Glyph status={c.status} hollow={!c.verified} /> : null}{word(c)}</span>
                    </span>{SP}
                    {r.seen ? <span className="look-note look-note--ink2 look-cell__note" data-testid={`trends-row-range-${c.code}`}>{wholeUnits(r.text)}</span> : null}{SP}
                    {c.series.points.length > 1 ? <Spark points={c.series.points} from={grid.from} to={grid.to} /> : null}{SP}
                    {notes(c).length > 0 ? <span className="look-note look-note--ink2 look-cell__note">{notes(c).join(', ')}</span> : null}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {waiting > 0 ? <p className="look-note look-note--ink2" data-testid="trends-waiting-more">{t('trends.waitingMore', { count: waiting })}</p> : null}
    </div>
  );
}
