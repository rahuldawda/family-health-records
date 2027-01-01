import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { grouped, homeName, lineRowOfListed, reportValueGroups, type ListedValue } from '@fhr/core';
import { RangeLine } from '../RangeLine.tsx';
import { saidValue } from '../corrections/words.ts';
import { useRangeWords } from '../look/range-words.ts';
import { useRows } from '../look/useRows.ts';
import { groupLabel } from '../trends/labels.ts';
import { usePointWords } from '../trends/words.ts';
import { wholeUnits } from '../Units.tsx';
import { Paper } from './Paper.tsx';
import { takeValueFocus } from './visit.ts';

export interface LaptopValuesProps {
  documentId: string; token: () => Promise<string | null>;
  status: 'loading' | 'ready' | 'error'; values: readonly ListedValue[];
  date: string | null; inTrash: boolean; online: boolean; pages: number | null; corrected?: ReadonlySet<string>;
  /** What the app has of this report, in words; shown where it has no value to list. */
  line: ReactNode;
  onRetry: () => void; onCorrect?: ((value: ListedValue, from: string) => void) | undefined; onPage: (pageNo: number, valueId: string | null) => void;
}

/** One report on a laptop (STORY-133; components.md section 9): its values in groups, in the order of the paper, and the paper beside them with the chosen row framed. "Correct" stands above the paper. */
export function LaptopValues(p: LaptopValuesProps) {
  const { t } = useTranslation();
  const words = usePointWords();
  const rangeWords = useRangeWords();
  const root = useRef<HTMLDivElement>(null);
  const groups = reportValueGroups(p.values);
  const all = groups.flatMap((g) => g.values);
  const [picked, setPicked] = useState<string | null>(null);
  const [turned, setTurned] = useState<number | null>(null);
  const chosen = all.find((v) => v.id === picked) ?? all[0] ?? null;
  const choose = (id: string) => { setPicked(id); setTurned(null); };
  const onKeyDown = useRows(root, choose);
  // back from the large page: the row it was opened from
  const ready = p.status === 'ready' && all.length > 0;
  useEffect(() => {
    if (!ready) return;
    const id = takeValueFocus()?.replace(/^report-value-see-/, '');
    const row = id ? root.current?.querySelector<HTMLElement>(`[data-code="${CSS.escape(id)}"]`) : null;
    if (row && id) { setPicked(id); row.focus(); }
  }, [ready]);

  const short = (v: ListedValue) => (v.code ? homeName({ code: v.code, name: v.name }) : v.name);
  const range = (v: ListedValue) => {
    if (!v.range) return '';
    if (v.range.kind === 'between') return rangeWords({ low: v.range.low, high: v.range.high });
    const l = v.limits;
    // one limit, as the report prints it; anything else in its own words
    return l && (l.low === null) !== (l.high === null) && lineRowOfListed(v) ? rangeWords({ low: l.low, high: l.high, ...(l.refText ? { refText: l.refText } : {}) }) : v.range.text;
  };
  const state = (v: ListedValue) => (v.waiting ? t('reports.values.toCheck') : v.state === 'high' ? t('status.high') : v.state === 'low' ? t('status.low') : v.state === 'in_range' ? t('status.inRange') : v.state === 'unclear' ? t('look.notSure') : v.state === 'no_range' ? t('look.noRange') : '');
  const notes = (v: ListedValue) => [v.unverified ? t('status.unverified') : '', p.corrected?.has(v.id) ? t('changes.corrected') : '', p.inTrash ? t('status.sourceDeleted') : ''].filter((x) => x !== '');
  const row = (v: ListedValue) => {
    const line = lineRowOfListed(v);
    const said = saidValue(v.value, v.unit, words).said;
    const label = [`${v.name} ${[said.value, said.unit].filter(Boolean).join(' ')}`, state(v), range(v) ? [t('trends.words.reportRange'), range(v)].join(' ') : '', ...notes(v)].filter(Boolean).join(', ');
    return (
      <div key={v.id} className="look-row look-val" role="option" aria-selected={v === chosen} tabIndex={v === chosen ? 0 : -1} aria-label={label} data-code={v.id} data-testid={`report-value-${v.id}`} onClick={() => choose(v.id)}>
        <span className="look-val__name"><span data-testid={`report-value-name-${v.id}`}>{short(v)}</span>{notes(v).map((n) => <span key={n}> <span className="look-note look-note--ink2">{n}</span></span>)}</span>
        <span className="look-val__value" data-testid={`report-value-value-${v.id}`}>{grouped(v.value)}</span>
        <span className="look-unit">{wholeUnits(v.unit)}</span>
        <span className="look-val__bar">{line ? <RangeLine {...line} look="table" unverified={v.unverified} width={156} testId={`report-value-rangeline-${v.id}`} /> : null}</span>
        <span className="look-out__range" data-testid={`report-value-range-${v.id}`}>{range(v)}</span>
        <span className={`look-val__state look-status--${v.state ?? 'none'}`} data-testid={v.waiting ? `report-value-tocheck-${v.id}` : `report-value-status-${v.id}`}>{state(v)}</span>
      </div>
    );
  };
  const page = turned ?? chosen?.pageNo ?? 1;
  const correct = chosen && p.onCorrect && !chosen.waiting ? (
    <button
      type="button" className="look-button look-button--text" data-testid={`report-value-change-${chosen.id}`} aria-disabled={!p.online || undefined}
      aria-label={p.date ? t('changes.correctLabel', { test: chosen.name, value: [chosen.value, chosen.unit].filter(Boolean).join(' '), date: p.date }) : t('changes.correctLabelUndated', { test: chosen.name, value: [chosen.value, chosen.unit].filter(Boolean).join(' ') })}
      onClick={() => { if (p.online) p.onCorrect?.(chosen, `[data-testid="report-value-change-${CSS.escape(chosen.id)}"]`); }}
    >{t('changes.correct')}</button>
  ) : null;
  return (
    <div className="look-report">
      <div ref={root} className="look-report__values" onKeyDown={onKeyDown}>
        {/* for a screen reader and for the focus after a correction; the groups are the headings for the eye */}
        <h2 id="report-values-title" className="visually-hidden" tabIndex={-1} data-testid="report-values-title">{t('reports.values.title')}</h2>
        {p.status === 'loading' ? <p role="status" data-testid="report-values-loading">{t('reports.values.loading')}</p> : null}
        {p.status === 'error' ? <div className="look-center" role="alert" data-testid="report-values-error"><p className="look-state look-state--error">{t('common.loadFailed')}</p><button type="button" className="look-button look-button--line" data-testid="report-values-retry" onClick={p.onRetry}>{t('common.tryAgain')}</button></div> : null}
        {p.status === 'ready' && all.length === 0 ? p.line : null}
        {ready ? (
          <div role="listbox" aria-labelledby="report-values-title" data-testid="report-values">
            {groups.map((g) => (
              <div key={g.key} role="group" aria-labelledby={`report-group-${g.key}`} className="look-val-group">
                <div id={`report-group-${g.key}`} className="look-heading">{groupLabel(t, g.key)}</div>
                {g.values.map(row)}
              </div>
            ))}
          </div>
        ) : null}
      </div>
      {p.inTrash ? null : (
        <aside className="look-report__paper" aria-label={t('reports.pages.title')}>
          <div className="look-report__chosen">{chosen ? <span className="look-report__name">{short(chosen)}</span> : null}{correct}</div>
          <Paper
            documentId={p.documentId} token={p.token} online={p.online} pages={p.pages} page={page} onTurn={setTurned} value={chosen} onLarge={(n) => p.onPage(n, chosen && chosen.pageNo === n ? chosen.id : null)}
            alt={(n, name) => { const base = p.pages ? t('review.page.region', { n, total: p.pages }) : t('reports.page.titleOnly', { n }); return name ? t('reports.page.altRow', { page: base, test: name }) : base; }}
          />
        </aside>
      )}
    </div>
  );
}
