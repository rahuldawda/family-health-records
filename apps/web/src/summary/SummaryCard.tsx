import { forwardRef } from 'react';
import { useTranslation } from 'react-i18next';
import { keepSign, cardLabel, changeSentence, lineRowOf, newerSentence, rangeLine, unitInWords, type SummaryCard as Card, type TextEnv } from '@fhr/core';
import { formatDate } from '@fhr/i18n';
import { summaryWords } from '@fhr/ui';
import { RangeStatus, StatusChip } from '../RangeStatus.tsx';
import { RangeLine } from '../RangeLine.tsx';
import { SummaryIcon } from './Icons.tsx';
import { wholeUnits } from '../Units.tsx';

/** A real space between the card's parts, so the text of the card reads with spaces (the browser's text of a link has none between inline parts, and axe's Label in Name check reads that text). Invisible in the flex layout. */
const SP = ' ';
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
export const SummaryCardView = forwardRef<HTMLElement, { card: Card; look: 'standard' | 'calm'; href?: string; onOpen?: () => void; /** "See on report" (AC-8): a second target under the card, never inside it. */ onSee?: () => void; online?: boolean }>(function SummaryCardView({ card, look, href, onOpen, onSee, online = true }, ref) {
  const env = useTextEnv();
  const { t } = useTranslation();
  const k = card.code;
  const size = look === 'calm' ? 'calm' : 'standard';
  const words = rangeLine(card, env);
  const range = words === null ? null : keepSign(words);
  const change = changeSentence(card, env);
  const line = lineRowOf(card);
  const label = cardLabel(card, env);
  const newer = newerSentence(card, env);
  // a link or button is named by its visible text first (WCAG 2.5.3 Label in Name), then the context a listener needs: units in words, "unverified", "source deleted"
  const statusWord = card.status === 'high' ? t('status.high') : card.status === 'low' ? t('status.low') : card.status === 'in_range' ? t('status.inRange') : card.status === 'unclear' ? t('status.unclear') : t('status.noRange');
  const visible = [card.name, card.valueText, card.unit, card.reportedText !== null ? t('summary.reportedAs', { value: card.reportedText, unit: card.reportedUnit ?? '' }) : '', statusWord, card.sourceDeleted ? t('status.sourceDeleted') : '', card.unverified ? t('status.unverified') : '',
    card.status !== 'no_range' && range !== null ? range : '', env.formatDate(card.date), change ?? ''].filter((x) => x !== '').join(' ');
  // the name is the visible text plus only what is not visible: the unit in words, then "unverified" and "source deleted" (the card is read once, not twice)
  // with a sign in it, or a newer result beside it, the name is core's card sentence: it says the sign in words
  const nameOfControl = card.signed || card.newer ? label : [visible, unitInWords(card.unit), card.unverified ? env.t('summary.labelUnverified') : '', card.sourceDeleted ? env.t('summary.labelSourceDeleted') : ''].filter((x) => x !== '').join(', ');
  const inner = (
    <span className="summary-card__inner" aria-hidden="true">
      <span className="summary-name" data-testid={`summary-name-${k}`}>{wholeUnits(card.name)}</span>{SP}
      <span className="summary-line">
        <span className="summary-value" data-testid={`summary-value-${k}`}>{card.valueText}</span>{SP}
        <span className="summary-unit" data-testid={`summary-unit-${k}`}>{wholeUnits(card.unit)}</span>
      </span>{SP}
      {card.reportedText !== null ? <span className="summary-small" data-testid={`summary-reported-${k}`}>{wholeUnits(t('summary.reportedAs', { value: card.reportedText, unit: card.reportedUnit ?? '' }))}</span> : null}{SP}
      <span className="summary-badges">
        <RangeStatus state={card.status} size={size} testId={`summary-status-${k}`} sourceDeleted={card.sourceDeleted} deletedIds={{ words: `summary-deleted-${k}`, chip: `summary-chip-${k}-chip-sourceDeleted` }} />{SP}
        {card.unverified ? <span data-testid={`summary-unverified-${k}`}><StatusChip kind="unverified" size={size} testId={`summary-chip-${k}`} /></span> : null}
      </span>{SP}
      {line !== null ? <RangeLine {...line} unverified={card.unverified} look={size} testId={`summary-rangeline-${k}`} /> : null}
      {range !== null && card.status !== 'no_range' ? <span className="summary-body" data-testid={`summary-range-${k}`}>{wholeUnits(range)}</span> : null}{SP}
      <span className="summary-small" data-testid={`summary-date-${k}`}>{env.formatDate(card.date)}</span>{SP}
      {change !== null ? (
        <span className="summary-change summary-body" data-testid={`summary-change-${k}`}>
          {card.change && card.change.kind !== 'first' ? <SummaryIcon name={CHANGE_ICON[card.change.kind]} id={`summary-change-${k}-icon-${CHANGE_ICON[card.change.kind]}`} /> : null}
          <span>{wholeUnits(change)}</span>
        </span>
      ) : null}
      {newer !== null ? <>{SP}<span className="summary-body" data-testid={`summary-newer-${k}`}>{wholeUnits(newer)}</span></> : null}
    </span>
  );
  const className = `summary-card summary-card--${look}`;
  const id = `summary-card-${k}`;
  // one target: a link when the card has an address, else a button; with no way to open it, plain text (never a dead link)
  const see = (el: React.ReactElement) => (!onSee || !card.source ? el : (
    <div className={`summary-panel summary-panel--${look}`}>
      {el}
      {/* offline the button stays, off, and says why (as on the charts) */}
      <button type="button" className="btn btn-text summary-see" data-testid={`summary-see-${k}`} aria-label={t('reports.values.seeName', { test: card.name, date: env.formatDate(card.date) })} aria-disabled={online ? undefined : true} aria-describedby={online ? undefined : `summary-see-${k}-offline`} onClick={online ? onSee : undefined}>{t('trends.details.see')}</button>
      {online ? null : <span className="summary-small summary-see-offline" id={`summary-see-${k}-offline`}>{t('family.needsConnection')}</span>}
    </div>
  ));
  if (href !== undefined) return see(<a ref={ref as React.Ref<HTMLAnchorElement>} className={className} href={href} data-testid={id} aria-label={nameOfControl} onClick={onOpen ? (e) => { e.preventDefault(); onOpen(); } : undefined}>{inner}</a>);
  if (onOpen) return see(<button ref={ref as React.Ref<HTMLButtonElement>} type="button" className={`${className} summary-card--button`} data-testid={id} aria-label={nameOfControl} onClick={onOpen}>{inner}</button>);
  // plain text: the label is real text inside the card, so browse mode reads it; the visual copy is hidden so nothing is read twice (the group role makes the aria-label allowed ARIA; the text span is what browse mode reads)
  return see(<div ref={ref as React.Ref<HTMLDivElement>} className={className} data-testid={id} role="group" aria-label={label} tabIndex={-1}><span className="summary-sr">{label}</span>{inner}</div>);
});
