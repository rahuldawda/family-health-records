import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { keepSign, lineRowOfListed, type ListedValue } from '@fhr/core';
import { RangeLine } from '../RangeLine.tsx';
import { RangeLineNote } from '../RangeLineNote.tsx';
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
  /** STORY-114: present for a person who may change this report; `from` finds what focus goes back to. */
  onCorrect?: (value: ListedValue, from: string) => void;
  /** The values that carry the "Corrected" mark. */
  corrected?: ReadonlySet<string>;
}

/** DF-3 "Values in this report" (S5-B10, STORY-015 AC3): a table from 768 px in Standard, else one card a value. Nothing is drawn for a report with no values. */
export function ReportValues(p: ReportValuesProps) {
  const { t } = useTranslation();
  const words = usePointWords();
  // STORY-128: the laptop sizes leave room for the table from 768 px; where its own box is still too narrow, the style sheet stacks it
  const wide = useMinWidth(48) && !p.calm;
  const ready = p.status === 'ready' && p.values.length > 0;
  useEffect(() => {
    if (!ready) return;
    const id = takeValueFocus((x) => x !== 'report-add-value'); // that button is ReportValuesHost's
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
    const range = v.range === null ? null : v.range.kind === 'between' ? t('review.read.rangeBetween', { low: v.range.low, high: v.range.high, unit: v.range.unit }).trim() : keepSign(t('review.read.rangeText', { text: v.range.text }));
    // the table's column is headed "Report range", so its cells hold the numbers alone
    const between = v.range?.kind === 'between' ? t('review.read.rangeValue', { low: v.range.low, high: v.range.high }) : null;
    const bare = v.range === null ? null : v.range.kind === 'between' ? [between, v.range.unit].filter(Boolean).join(' ') : keepSign(v.range.text);
    const offlineNow = !p.online;
    // offline each row says why once: in "See on report" itself, which "Correct" then points to; a row without that button (a report in Trash) says it under "Correct"
    const reasonId = `report-value-offline-${v.id}`;
    const row = lineRowOfListed(v);
    // a sign is said in words ("under 5 mg/dL")
    const said = saidValue(v.value, v.unit, words).said;
    const spoken = [said.value, said.unit].filter(Boolean).join(' ');
    return {
      name: <span data-testid={`report-value-name-${v.id}`}>{v.name}</span>,
      value: <span className="report-value-number" data-testid={`report-value-value-${v.id}`}>{[v.value, v.unit].filter(Boolean).join(' ')}</span>,
      state: (
        <span className="report-value-state">
          {v.state ? <RangeStatus state={v.state} size={size} testId={`report-value-status-${v.id}`} /> : null}
          {v.unverified ? <span data-testid={`report-value-unverified-${v.id}`}><StatusChip kind="unverified" size={size} testId={`report-value-status-${v.id}`} /></span> : null}
          {v.typed ? <StatusChip kind="typed" size={size} testId={`report-value-status-${v.id}`} /> : null}
          {p.corrected?.has(v.id) ? <StatusChip kind="corrected" size={size} testId={`report-value-status-${v.id}`} /> : null}
          {v.waiting ? <span className="chip report-chip report-chip--waiting" data-testid={`report-value-tocheck-${v.id}`}>{t('reports.values.toCheck')}</span> : null}
        </span>
      ),
      line: row ? <RangeLine {...row} unverified={v.unverified} look={wide ? 'table' : size} testId={`report-value-rangeline-${v.id}`} /> : null,
      range: range ? <span data-testid={`report-value-range-${v.id}`}>{range}</span> : null,
      cellRange: bare ? <span data-testid={`report-value-range-${v.id}`}>{bare}</span> : null,
      // a value still to check is answered in "Values to check", not corrected
      correct: p.onCorrect && !v.waiting ? (
        <>
          <button
            type="button" className="btn btn-outlined report-see report-correct" data-testid={`report-value-change-${v.id}`} aria-disabled={offlineNow || undefined} aria-describedby={offlineNow ? reasonId : undefined}
            aria-label={p.date ? t('changes.correctLabel', { test: v.name, value: spoken, date: p.date }) : t('changes.correctLabelUndated', { test: v.name, value: spoken })}
            onClick={() => { if (!offlineNow) p.onCorrect?.(v, `[data-testid="report-value-change-${CSS.escape(v.id)}"]`); }}
          >
            {t('changes.correct')}
          </button>
          {offlineNow && p.inTrash ? <span className="note report-correct-offline" id={reasonId}>{t('changes.offline')}</span> : null}
        </>
      ) : null,
      see: p.inTrash
        ? <span data-testid={`report-value-deleted-${v.id}`}><StatusChip kind="sourceDeleted" size={size} testId={`report-value-status-${v.id}`} /></span>
        : (
          <button
            type="button" className="btn btn-outlined report-see" data-testid={`report-value-see-${v.id}`} aria-disabled={offlineNow || undefined} id={offlineNow ? reasonId : undefined}
            aria-label={offlineNow ? undefined : p.date ? t('reports.values.seeName', { test: v.name, date: p.date }) : t('reports.values.seeNameUndated', { test: v.name })}
            onClick={() => { if (!offlineNow) p.onSee(v); }}
          >
            {offlineNow ? t('family.needsConnection') : t('trends.details.see')}
          </button>
        ),
    };
  };
  const note = <RangeLineNote rows={p.values.map(lineRowOfListed)} className="report-value-note" testId="report-values-bar-note" />;
  if (wide) {
    return (
      <>
      <div className="report-value-wrap">
      <table className="report-value-table" data-testid="report-values" aria-labelledby="report-values-title">
        <thead>
          <tr><th scope="col">{t('reports.values.test')}</th><th scope="col">{t('trends.table.value')}</th><th scope="col">{t('trends.table.status')}</th><th scope="col">{t('trends.table.range')}</th><td /></tr>
        </thead>
        <tbody>
          {p.values.map((v) => { const c = parts(v); return (
            <tr key={v.id} data-testid={`report-value-${v.id}`}><th scope="row">{c.name}</th><td>{c.value}</td><td>{c.state}</td><td data-label={t('trends.table.range')}>{c.line}{c.cellRange}</td><td>{c.see}{c.correct}</td></tr>
          ); })}
        </tbody>
      </table>
      </div>
      {note}
      </>
    );
  }
  return (
    <>
    <ul className="report-value-list" data-testid="report-values" aria-labelledby="report-values-title">
      {p.values.map((v) => { const c = parts(v); return (
        <li key={v.id} className="report-value-card" data-testid={`report-value-${v.id}`}>
          <p className="report-value-head"><strong>{c.name}</strong> {c.value}</p>
          <p>{c.state}</p>
          {c.line}
          {c.range ? <p>{c.range}</p> : null}
          <p>{c.see}</p>
          {c.correct ? <p>{c.correct}</p> : null}
        </li>
      ); })}
    </ul>
    {note}
    </>
  );
}
