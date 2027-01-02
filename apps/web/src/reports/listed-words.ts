import { useTranslation } from 'react-i18next';
import { grouped, homeName, lineRowOfListed, type ListedValue } from '@fhr/core';
import { saidValue } from '../corrections/words.ts';
import { useRangeWords } from '../look/range-words.ts';
import { usePointWords } from '../trends/words.ts';

/** The words of one value of a report in the new look (STORY-133), the same on a laptop and on a phone. */
export function useListedWords(o: { corrected?: ReadonlySet<string> | undefined; inTrash: boolean }) {
  const { t } = useTranslation();
  const words = usePointWords();
  const rangeWords = useRangeWords();
  const range = (v: ListedValue): string => {
    if (!v.range) return '';
    if (v.range.kind === 'between') return rangeWords({ low: v.range.low, high: v.range.high });
    const l = v.limits;
    // one limit, as the report prints it; anything else in its own words
    return l && (l.low === null) !== (l.high === null) && lineRowOfListed(v) ? rangeWords({ low: l.low, high: l.high, unit: v.unit, ...(l.refText ? { refText: l.refText } : {}) }) : v.range.text;
  };
  const state = (v: ListedValue): string => (v.waiting ? t('reports.values.toCheck') : v.state === 'high' ? t('status.high') : v.state === 'low' ? t('status.low') : v.state === 'in_range' ? t('status.inRange') : v.state === 'unclear' ? t('look.notSure') : v.state === 'no_range' ? t('look.noRange') : '');
  const notes = (v: ListedValue, unverified = true): string[] => [unverified && v.unverified ? t('status.unverified') : '', v.typed ? t('checkAll.typed') : '', o.corrected?.has(v.id) ? t('changes.corrected') : '', o.inTrash ? t('status.sourceDeleted') : ''].filter((x) => x !== '');
  const saidOf = (v: ListedValue): string | null => { const said = saidValue(v.value, v.unit, words).said; const spoken = [said.value, said.unit].filter(Boolean).join(' '); return spoken === [v.value, v.unit].filter(Boolean).join(' ') ? null : spoken; };
  /** What a listener needs after the words that stand in the row: the full name, the value with its sign and unit in words, and that the range is the report's. */
  const more = (v: ListedValue): string => [short(v) === v.name ? '' : v.name, saidOf(v) ?? '', range(v) ? [t('trends.words.reportRange'), range(v)].join(' ') : ''].filter(Boolean).join(', ');
  /** The name of a row that is an option of a list: the words that stand in it, in their order, then the rest (WCAG 2.5.3). */
  const label = (v: ListedValue): string => [[short(v), ...notes(v), grouped(v.value), v.unit, range(v), state(v)].filter(Boolean).join(' '), more(v)].filter(Boolean).join(', ');
  const correctLabel = (v: ListedValue, date: string | null): string => { const value = [v.value, v.unit].filter(Boolean).join(' '); return date ? t('changes.correctLabel', { test: v.name, value, date }) : t('changes.correctLabelUndated', { test: v.name, value }); };
  const short = (v: ListedValue): string => (v.code ? homeName({ code: v.code, name: v.name }) : v.name);
  const line = (v: ListedValue) => { const row = lineRowOfListed(v); return row ? { ...row, unverified: v.unverified, testId: `report-value-rangeline-${v.id}` } : null; };
  return { short, range, state, notes, label, more, correctLabel, line };
}
