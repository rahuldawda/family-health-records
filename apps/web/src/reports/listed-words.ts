import { useTranslation } from 'react-i18next';
import { homeName, lineRowOfListed, type ListedValue } from '@fhr/core';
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
    return l && (l.low === null) !== (l.high === null) && lineRowOfListed(v) ? rangeWords({ low: l.low, high: l.high, ...(l.refText ? { refText: l.refText } : {}) }) : v.range.text;
  };
  const state = (v: ListedValue): string => (v.waiting ? t('reports.values.toCheck') : v.state === 'high' ? t('status.high') : v.state === 'low' ? t('status.low') : v.state === 'in_range' ? t('status.inRange') : v.state === 'unclear' ? t('look.notSure') : v.state === 'no_range' ? t('look.noRange') : '');
  const notes = (v: ListedValue, unverified = true): string[] => [unverified && v.unverified ? t('status.unverified') : '', o.corrected?.has(v.id) ? t('changes.corrected') : '', o.inTrash ? t('status.sourceDeleted') : ''].filter((x) => x !== '');
  const label = (v: ListedValue): string => {
    const said = saidValue(v.value, v.unit, words).said;
    return [[v.name, said.value, said.unit].filter(Boolean).join(' '), state(v), range(v) ? [t('trends.words.reportRange'), range(v)].join(' ') : '', ...notes(v)].filter(Boolean).join(', ');
  };
  const correctLabel = (v: ListedValue, date: string | null): string => { const value = [v.value, v.unit].filter(Boolean).join(' '); return date ? t('changes.correctLabel', { test: v.name, value, date }) : t('changes.correctLabelUndated', { test: v.name, value }); };
  const short = (v: ListedValue): string => (v.code ? homeName({ code: v.code, name: v.name }) : v.name);
  const line = (v: ListedValue) => { const row = lineRowOfListed(v); return row ? { ...row, unverified: v.unverified, testId: `report-value-rangeline-${v.id}` } : null; };
  return { short, range, state, notes, label, correctLabel, line };
}
