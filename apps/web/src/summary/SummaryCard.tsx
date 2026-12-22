import { forwardRef } from 'react';
import { useTranslation } from 'react-i18next';
import { cardLabel, changeSentence, rangeLine, type SummaryCard as Card, type TextEnv } from '@fhr/core';
import { formatDate } from '@fhr/i18n';
import { summaryWords } from '@fhr/ui';
import { RangeStatus, StatusChip } from '../RangeStatus.tsx';
import { SummaryIcon } from './Icons.tsx';

const CHANGE_ICON = { up: 'trending_up', down: 'trending_down', same: 'trending_flat' } as const;

/** The words of a card come from the app's own `t` (a translation can reorder them) and the date format of the app. */
export function useTextEnv(): TextEnv {
  const { t } = useTranslation();
  return { t: summaryWords((key, vars) => t(key, vars ?? {}) as string), formatDate };
}

/**
 * One test on Home (STORY-028 AC-1 to AC-4, AC-7): name, value and unit, "Reported as", status (icon, colour, word), chips, range, date, change. The whole card is one target
 * when the trend screen exists (`href`), else plain text; the card is read once, by its label, so the inner texts are hidden from screen readers.
 */
export const SummaryCardView = forwardRef<HTMLElement, { card: Card; look: 'standard' | 'calm'; href?: string; onOpen?: () => void }>(function SummaryCardView({ card, look, href, onOpen }, ref) {
  const env = useTextEnv();
  const { t } = useTranslation();
  const k = card.code;
  const size = look === 'calm' ? 'calm' : 'standard';
  const range = rangeLine(card, env);
  const change = changeSentence(card, env);
  const label = cardLabel(card, env);
  const inner = (
    <span className="summary-card__inner" aria-hidden="true">
      <span className="summary-name" data-testid={`summary-name-${k}`}>{card.name}</span>
      <span className="summary-line">
        <span className="summary-value" data-testid={`summary-value-${k}`}>{card.valueText}</span>
        <span className="summary-unit" data-testid={`summary-unit-${k}`}>{card.unit}</span>
      </span>
      {card.reportedText !== null ? <span className="summary-small" data-testid={`summary-reported-${k}`}>{t('summary.reportedAs', { value: card.reportedText, unit: card.reportedUnit ?? '' })}</span> : null}
      <span className="summary-badges">
        <RangeStatus state={card.status} size={size} testId={`summary-status-${k}`} />
        {card.unverified ? <span data-testid={`summary-unverified-${k}`}><StatusChip kind="unverified" size={size} testId={`summary-chip-${k}`} /></span> : null}
        {card.sourceDeleted ? <span data-testid={`summary-deleted-${k}`}><StatusChip kind="sourceDeleted" size={size} testId={`summary-chip-${k}`} /></span> : null}
      </span>
      {range !== null && card.status !== 'no_range' ? <span className="summary-body" data-testid={`summary-range-${k}`}>{range}</span> : null}
      <span className="summary-small" data-testid={`summary-date-${k}`}>{env.formatDate(card.date)}</span>
      {change !== null ? (
        <span className="summary-change summary-body" data-testid={`summary-change-${k}`}>
          {card.change && card.change.kind !== 'first' ? <SummaryIcon name={CHANGE_ICON[card.change.kind]} id={`summary-change-${k}-icon-${CHANGE_ICON[card.change.kind]}`} /> : null}
          <span>{change}</span>
        </span>
      ) : null}
    </span>
  );
  const className = `summary-card summary-card--${look}`;
  const id = `summary-card-${k}`;
  // one target: a link when the card has an address, else a button; with no way to open it, plain text (never a dead link)
  if (href !== undefined) return <a ref={ref as React.Ref<HTMLAnchorElement>} className={className} href={href} data-testid={id} aria-label={label} onClick={onOpen ? (e) => { e.preventDefault(); onOpen(); } : undefined}>{inner}</a>;
  if (onOpen) return <button ref={ref as React.Ref<HTMLButtonElement>} type="button" className={`${className} summary-card--button`} data-testid={id} aria-label={label} onClick={onOpen}>{inner}</button>;
  // plain text: the label is real text inside the card, so browse mode reads it; the visual copy is hidden so nothing is read twice (the group role makes the aria-label allowed ARIA; the text span is what browse mode reads)
  return <div ref={ref as React.Ref<HTMLDivElement>} className={className} data-testid={id} role="group" aria-label={label} tabIndex={-1}><span className="summary-sr">{label}</span>{inner}</div>;
});
