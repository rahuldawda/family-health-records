import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { SummaryCard, SummarySource } from '@fhr/core';
import { Icon } from '../look/Icon.tsx';
import { useTextEnv } from './SummaryCard.tsx';

/**
 * From a value on Home to the page of its report, with its row framed (STORY-028 AC-8; clinical decision of 2 January 2027: the button on every row goes, the date leads there). Spoken as "See on report: <test>, <date>",
 * or as the words that stand there, then the test and the date. Plain text where there is no way: its report was deleted.
 */
export function SeeLink({ card, onSee, testId, className = '', words }: { card: SummaryCard; onSee?: ((source: SummarySource) => void) | undefined; testId: string; className?: string; /** Instead of the date. */ words?: string }) {
  const { t } = useTranslation();
  const env = useTextEnv();
  const date = env.formatDate(card.date);
  const source = card.source;
  const shown: ReactNode = words ?? date;
  if (!source || !onSee) return <span className={className} data-testid={testId}>{shown}</span>;
  return (
    <a
      className={`look-date-link ${className}`} href={`/reports/${source.documentId}/page/${source.pageNo ?? 1}?row=${source.valueId}`} data-testid={testId}
      aria-label={words ? [words, card.name, date].join(', ') : t('reports.values.seeName', { test: card.name, date })} onClick={(e) => { e.preventDefault(); onSee(source); }}
    >{shown}<Icon name="chevron-right" small /></a>
  );
}
