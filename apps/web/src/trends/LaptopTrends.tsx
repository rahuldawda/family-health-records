import { useTranslation } from 'react-i18next';
import { grouped, homeName, isSigned, signedOf, spokenSigned, trendGrid, unitWords, type PresetKey, type Series, type TrendCell } from '@fhr/core';
import { formatDate } from '@fhr/i18n';
import { Spark } from '../look/LookChart.tsx';
import { Glyph } from '../look/Mark.tsx';
import { wholeUnits } from '../Units.tsx';
import { groupLabel } from './labels.ts';
import { usePointWords } from './words.ts';

/** Trends on a laptop (STORY-133; components.md section 9): every test at once, in groups, each with its newest result and its line. A test opens its page; a group's name opens its tests in one chart, where there is one. */
export function LaptopTrends({ series, onOpenTest, onOpenPreset }: { series: Series[]; onOpenTest: (code: string) => void; onOpenPreset: (key: PresetKey) => void }) {
  const { t } = useTranslation();
  const words = usePointWords();
  const grid = trendGrid(series.filter((s) => s.points.length > 0 || signedOf(s).length > 0));
  if (!grid) return null;
  const word = (c: TrendCell) => (c.unread ? '' : c.status === 'high' ? t('status.high') : c.status === 'low' ? t('status.low') : c.status === 'in_range' ? t('status.inRange') : c.status === 'unclear' ? t('look.notSure') : t('look.noRange'));
  const notes = (c: TrendCell) => [c.verified ? '' : t('status.unverified'), c.sourceDeleted ? t('status.sourceDeleted') : '', c.older ? t('look.older', { date: formatDate(c.lastDate) }) : ''].filter((x) => x !== '');
  return (
    <div className="look-trends" data-testid="trends-list" role="group" aria-label={t('trends.tests')}>
      {grid.groups.map((g) => (
        <section key={g.key} className="look-trends__group">
          <h2 className="look-trends__name" data-testid={`trends-group-${g.key}`}>{g.preset ? <button type="button" className="look-trends__all" data-testid={`trends-preset-${g.preset}`} onClick={() => onOpenPreset(g.preset!)}>{groupLabel(t, g.key)}</button> : groupLabel(t, g.key)}</h2>
          <ul className="look-trends__cells">
            {g.cells.map((c) => {
              const value = isSigned(c.latest) ? spokenSigned(c.latestText, words, unitWords(c.unit)) : `${c.latestText} ${unitWords(c.unit)}`;
              return (
                <li key={c.code}>
                  <button type="button" className="look-cell" data-testid={`trends-row-${c.code}`} aria-label={[`${c.name} ${value}`, word(c), ...notes(c), t('trends.row.count', { count: c.count })].filter((x) => x !== '').join(', ')} onClick={() => onOpenTest(c.code)}>
                    <span className="look-cell__name">{homeName(c)}</span>
                    <span className="look-cell__line">
                      <span className="look-cell__value" data-testid={`trends-row-latest-${c.code}`}>{grouped(c.latestText)}</span>
                      <span className="look-unit">{wholeUnits(c.unit)}</span>
                      <span className={`look-cell__state look-status--${c.unread ? 'none' : c.status}`} data-testid={`trends-row-status-${c.code}`}>{c.status === 'high' || c.status === 'low' ? <Glyph status={c.status} hollow={!c.verified} /> : null}{word(c)}</span>
                    </span>
                    {c.series.points.length > 0 ? <Spark points={c.series.points} from={grid.from} to={grid.to} /> : null}
                    {notes(c).length > 0 ? <span className="look-note look-note--ink2 look-cell__note">{notes(c).join(', ')}</span> : null}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
