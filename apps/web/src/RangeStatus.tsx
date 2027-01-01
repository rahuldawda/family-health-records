import { useTranslation } from 'react-i18next';
import { rangeStatusLabel, rangeStatusSpec, STATUS_CHIPS } from '@fhr/ui';

// Material Symbols icons drawn as inline SVG (no font, no text, no third-party script). The names are the contract's (docs/design/contracts/S5-B6.md section 1).
const PATHS: Record<string, string> = {
  arrow_upward: 'M4 12l1.41 1.41L11 7.83V20h2V7.83l5.58 5.59L20 12l-8-8-8 8z',
  arrow_downward: 'M20 12l-1.41-1.41L13 16.17V4h-2v12.17l-5.58-5.59L4 12l8 8 8-8z',
  check_circle: 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z',
  remove: 'M19 13H5v-2h14v2z',
  edit: 'M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z',
  help: 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 17h-2v-2h2v2zm2.07-7.75l-.9.92C13.45 12.9 13 13.5 13 15h-2v-.5c0-1.1.45-2.1 1.17-2.83l1.24-1.26c.37-.36.59-.86.59-1.41 0-1.1-.9-2-2-2s-2 .9-2 2H8c0-2.21 1.79-4 4-4s4 1.79 4 4c0 .88-.36 1.68-.93 2.25z',
  help_outline: 'M11 18h2v-2h-2v2zm1-16C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm0-14c-2.21 0-4 1.79-4 4h2c0-1.1.9-2 2-2s2 .9 2 2c0 2-3 1.75-3 5h2c0-2.25 3-2.5 3-5 0-2.21-1.79-4-4-4z',
  link_off: 'M17 7h-4v1.9h4c1.71 0 3.1 1.39 3.1 3.1 0 1.43-.98 2.63-2.31 2.98l1.46 1.46C20.88 15.61 22 13.95 22 12c0-2.76-2.24-5-5-5zm-1 4h-2.19l2 2H16v-2zM2 4.27l3.11 3.11C3.29 8.12 2 9.91 2 12c0 2.76 2.24 5 5 5h4v-1.9H7c-1.71 0-3.1-1.39-3.1-3.1 0-1.52 1.1-2.79 2.55-3.05L8.73 11H8v2h2.73L13 15.27V17h1.73l4.01 4L20 19.74 3.27 3 2 4.27z',
};

function Icon({ name, id }: { name: string; id: string }) {
  return (
    <svg className="range-status__icon" data-testid={id} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={PATHS[name] ?? PATHS.remove} fill="currentColor" />
    </svg>
  );
}

export interface RangeStatusProps {
  /** The report prints a range that decides nothing (core `unreadRange`): no status at all, drawn or spoken; only "Source deleted" stays when it is true. */
  none?: boolean;
  /** 'high' | 'low' | 'in_range' | 'no_range' | 'unclear'. Any other value draws "No range on report" (never in range). */
  state: string;
  marker?: string; value?: string; unit?: string; low?: string | null; high?: string | null;
  /** Replaces the computed accessible name. */
  label?: string;
  size?: 'standard' | 'calm' | 'doctor';
  testId?: string;
  /** The value's report was removed: said inside this pill, so there is no second one (STORY-106 AC1). */
  sourceDeleted?: boolean;
  /** Test ids for those words, where a screen already has its own. */
  deletedIds?: { words?: string; chip?: string };
}

/** The range status (STORY-074): icon, colour and word together, one text group. No state, no network, nothing logged; the caller prints any range text. */
export function RangeStatus({ state, marker, value, unit, low, high, label, size = 'standard', testId = 'range-status', sourceDeleted, deletedIds, none }: RangeStatusProps) {
  const { t } = useTranslation();
  const spec = rangeStatusSpec(state);
  // one literal t() call per sentence, so the key checker sees each key
  const sentence = (key: string, vars: Record<string, string>): string =>
    key === 'status.label.range' ? t('status.label.range', vars) : key === 'status.label.under' ? t('status.label.under', vars) : t('status.label.over', vars);
  // one literal t() call per word, so the key checker sees each key
  const word = spec.state === 'high' ? t('status.high') : spec.state === 'low' ? t('status.low') : spec.state === 'in_range' ? t('status.inRange') : spec.state === 'unclear' ? t('status.unclear') : t('status.noRange');
  const name = label ?? (marker !== undefined && value !== undefined && unit !== undefined ? rangeStatusLabel({ marker, value, unit, word, low, high }, sentence) : undefined);
  const chipId = deletedIds?.chip ?? `${testId}-chip-sourceDeleted`;
  if (none) return sourceDeleted ? <StatusChip kind="sourceDeleted" size={size} testId={chipId.replace(/-chip-sourceDeleted$/, '')} /> : null;
  const deleted = sourceDeleted ? (
    <span className="range-status__deleted" data-testid={chipId}>
      <Icon name={STATUS_CHIPS.sourceDeleted.icon} id={`${chipId}-icon-${STATUS_CHIPS.sourceDeleted.icon}`} />
      <span className="range-status__word">{t('status.sourceDeleted')}</span>
    </span>
  ) : null;
  return (
    <span className={`range-status range-status--${spec.state} range-status--${size}`} data-testid={testId} data-state={spec.state} role="group" aria-label={name !== undefined && sourceDeleted ? [name, t('status.sourceDeleted')].join(', ') : name}>
      <Icon name={spec.icon} id={`${testId}-icon-${spec.icon}`} />
      <span className="range-status__word" data-testid={`${testId}-word`}>{word}</span>
      {deleted && deletedIds?.words ? <span className="range-status__deleted" data-testid={deletedIds.words}>{deleted}</span> : deleted}
    </span>
  );
}

/** The "Unverified", "Source deleted", "Corrected" and "Typed by hand" chips (contract OPEN-1: same file): container colour with its own text colour, icon and word. */
export function StatusChip({ kind, testId = 'range-status', size = 'standard' }: { kind: 'unverified' | 'sourceDeleted' | 'corrected' | 'typed'; testId?: string; size?: 'standard' | 'calm' | 'doctor' }) {
  const { t } = useTranslation();
  const spec = STATUS_CHIPS[kind];
  return (
    <span className={`range-chip range-chip--${kind} range-status--${size}`} data-testid={`${testId}-chip-${kind}`}>
      <Icon name={spec.icon} id={`${testId}-chip-${kind}-icon-${spec.icon}`} />
      <span className="range-status__word">{kind === 'unverified' ? t('status.unverified') : kind === 'sourceDeleted' ? t('status.sourceDeleted') : kind === 'typed' ? t('checkAll.typed') : t('changes.corrected')}</span>
    </span>
  );
}
