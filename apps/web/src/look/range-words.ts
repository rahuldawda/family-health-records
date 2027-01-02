import { useTranslation } from 'react-i18next';
import { rangeParts, type RangeParts, type SummaryCard } from '@fhr/core';

/** The words of a range that is already in parts. '' with no range. */
export function usePartsWords(): (r: RangeParts) => string {
  const { t } = useTranslation();
  return (r) => {
    if (!r) return '';
    if (r.kind === 'between') return t('look.range.between', { low: r.low, high: r.high });
    if (r.kind === 'under' || r.kind === 'upTo') return r.kind === 'under' ? t('look.range.under', { high: r.high }) : t('look.range.upTo', { high: r.high });
    if (r.kind === 'over' || r.kind === 'orOver') return r.kind === 'over' ? t('look.range.over', { low: r.low }) : t('look.range.orOver', { low: r.low });
    return r.kind === 'words' ? r.text : '';
  };
}
/** "12 to 15", "under 200", "up to 200", "over 40", or what the report printed (components.md section 5 rule 7). '' with no range. */
export function useRangeWords(): (card: Pick<SummaryCard, 'low' | 'high' | 'rangeText' | 'unread' | 'refText'> & Partial<Pick<SummaryCard, 'unit' | 'printedRange'>>) => string {
  const words = usePartsWords();
  return (card) => words(rangeParts(card));
}
