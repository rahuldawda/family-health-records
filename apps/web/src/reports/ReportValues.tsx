import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import type { ListedValue } from '@fhr/core';
import { saidValue } from '../corrections/words.ts';
import { usePointWords } from '../trends/words.ts';
import { RangeStatus, StatusChip } from '../RangeStatus.tsx';
import { useMinWidth } from './hooks.ts';
import { takeValueFocus } from './visit.ts';

export interface ReportValuesProps {
  status: 'loading' | 'ready' | 'error';
  values: readonly ListedValue[];
  /** The report's date as shown ("14 Jun 2026"), or null: it is part of each button's spoken name. */
  date: string | null;
  inTrash: boolean;
  online: boolean;
  calm: boolean;
  onSee: (value: ListedValue) => void;
  onRetry: () => void;
  /** STORY-114: `open` is there only for a person who may correct; `corrected` are the values that carry the mark, for everyone. */
  correct?: { corrected: ReadonlySet<string>; open?: (valueId: string, from: string) => void };
}

/** DF-3 "Values in this report" (S5-B10, STORY-015 AC3): a table from 900 px in Standard, else one card a value. Nothing is drawn for a report with no values. */
export function ReportValues(p: ReportValuesProps) {
  const { t } = useTranslation();
  const words = usePointWords();
  // from 900 px: below it the table is wider than its box once a button says "Needs a connection" (design review, 23 Dec 2026)
  const wide = useMinWidth(56.25) && !p.calm;
  const ready = p.status === 'ready' && p.values.length > 0;
  useEffect(() => {
    if (!ready) return;
    const id = takeValueFocus();
    if (id) document.querySelector<HTMLElement>(`[data-testid="${id}"]`)?.focus();
  }, [ready]);
  if (p.status === 'loading') return <p role="status" data-testid="report-values-loading">{t('reports.values.loading')}</p>;
  if (p.status === 'error') {
    return (
      <div role="alert" data-testid="report-values-error">
        <p>{t('common.loadFailed')}</p>
        <button type="button" className="btn btn-outlined" data-testid="report-values-retry" onClick={p.onRetry}>{t('common.tryAgain')}</button>
      </div>
    );
  }
  if (p.values.length === 0) return null;
  const size = p.calm ? 'calm' : 'standard';
  const parts = (v: ListedValue) => {
    const range = v.range === null ? null : v.range.kind === 'between' ? t('review.read.rangeBetween', { low: v.range.low, high: v.range.high, unit: v.range.unit }).trim() : t('review.read.rangeText', { text: v.range.text });
    // the table's column is headed "Report range", so its cells hold the numbers alone
    const between = v.range?.kind === 'between' ? t('review.read.rangeValue', { low: v.range.low, high: v.range.high }) : null;
    const bare = v.range === null ? null : v.range.kind === 'between' ? [between, v.range.unit].filter(Boolean).join(' ') : v.range.text;
    const offlineNow = !p.online;
    // a value still to check has its own way in, "Values to check"
    const open = v.waiting ? undefined : p.correct?.open;
    const said = saidValue(v.value, v.unit, words).said;
    const spokenValue = [said.value, said.unit].filter(Boolean).join(' ');
    const correct = open ? (
      <>
        <button
          type="button" className="btn btn-outlined report-see" data-testid={`report-value-change-${v.id}`} aria-disabled={offlineNow || undefined}
          aria-label={p.date ? t('changes.correctLabel', { test: v.name, value: spokenValue, date: p.date }) : t('changes.correctLabelUndated', { test: v.name, value: spokenValue })}
          onClick={() => { if (!offlineNow) open(v.id, `[data-testid="report-value-change-${CSS.escape(v.id)}"]`); }}
        >
          {t('changes.correct')}
        </button>
        {offlineNow ? <p className="note">{t('changes.offline')}</p> : null}
      </>
    ) : null;
    return {
      correct,
      name: <span data-testid={`report-value-name-${v.id}`}>{v.name}</span>,
      value: <span className="report-value-number" data-testid={`report-value-value-${v.id}`}>{[v.value, v.unit].filter(Boolean).join(' ')}</span>,
      state: (
        <span className="report-value-state">
          {v.state ? <RangeStatus state={v.state} size={size} testId={`report-value-status-${v.id}`} /> : null}
          {v.unverified ? <span data-testid={`report-value-unverified-${v.id}`}><StatusChip kind="unverified" size={size} testId={`report-value-status-${v.id}`} /></span> : null}
          {p.correct?.corrected.has(v.id) ? <StatusChip kind="corrected" size={size} testId={`report-value-status-${v.id}`} /> : null}
          {v.waiting ? <span className="chip report-chip report-chip--waiting" data-testid={`report-value-tocheck-${v.id}`}>{t('reports.values.toCheck')}</span> : null}
        </span>
      ),
      range: range ? <span data-testid={`report-value-range-${v.id}`}>{range}</span> : null,
      cellRange: bare ? <span data-testid={`report-value-range-${v.id}`}>{bare}</span> : null,
      see: p.inTrash
        ? <span data-testid={`report-value-deleted-${v.id}`}><StatusChip kind="sourceDeleted" size={size} testId={`report-value-status-${v.id}`} /></span>
        : (
          <button
            type="button" className="btn btn-outlined report-see" data-testid={`report-value-see-${v.id}`} aria-disabled={offlineNow || undefined}
            aria-label={offlineNow ? undefined : p.date ? t('reports.values.seeName', { test: v.name, date: p.date }) : t('reports.values.seeNameUndated', { test: v.name })}
            onClick={() => { if (!offlineNow) p.onSee(v); }}
          >
            {offlineNow ? t('family.needsConnection') : t('trends.details.see')}
          </button>
        ),
    };
  };
  if (wide) {
    return (
      <div className="report-value-wrap">
      <table className="report-value-table" data-testid="report-values" aria-labelledby="report-values-title">
        <thead>
          <tr><th scope="col">{t('reports.values.test')}</th><th scope="col">{t('trends.table.value')}</th><th scope="col">{t('trends.table.status')}</th><th scope="col">{t('trends.table.range')}</th><td /></tr>
        </thead>
        <tbody>
          {p.values.map((v) => { const c = parts(v); return (
            <tr key={v.id} data-testid={`report-value-${v.id}`}><th scope="row">{c.name}</th><td>{c.value}</td><td>{c.state}</td><td data-label={t('trends.table.range')}>{c.cellRange}</td><td>{c.see}{c.correct ? <div className="report-value-correct">{c.correct}</div> : null}</td></tr>
          ); })}
        </tbody>
      </table>
      </div>
    );
  }
  return (
    <ul className="report-value-list" data-testid="report-values" aria-labelledby="report-values-title">
      {p.values.map((v) => { const c = parts(v); return (
        <li key={v.id} className="report-value-card" data-testid={`report-value-${v.id}`}>
          <p className="report-value-head"><strong>{c.name}</strong> {c.value}</p>
          <p>{c.state}</p>
          {c.range ? <p>{c.range}</p> : null}
          <p>{c.see}</p>
          {c.correct ? <div className="report-value-correct">{c.correct}</div> : null}
        </li>
      ); })}
    </ul>
  );
}
