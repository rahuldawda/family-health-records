import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { grouped, hasRangeLine, reportValueGroups, type ListedValue } from '@fhr/core';
import { RangeLine } from '../RangeLine.tsx';
import { AboutBars } from '../look/AboutBars.tsx';
import { Icon } from '../look/Icon.tsx';
import { Glyph } from '../look/Mark.tsx';
import { useRows } from '../look/useRows.ts';
import { groupLabel } from '../trends/labels.ts';
import { useListedWords } from './listed-words.ts';
import { wholeUnits } from '../Units.tsx';
import { Paper } from './Paper.tsx';
import { takeValueFocus } from './visit.ts';

export interface LaptopValuesProps {
  documentId: string; token: () => Promise<string | null>;
  status: 'loading' | 'ready' | 'error'; values: readonly ListedValue[];
  date: string | null; inTrash: boolean; online: boolean; pages: number | null; corrected?: ReadonlySet<string>;
  /** What the app has of this report, in words; shown where it has no value to list. */
  line: ReactNode;
  /** "Add a missing value", after the last of them. */
  add?: ReactNode;
  onRetry: () => void; onCorrect?: ((value: ListedValue, from: string) => void) | undefined; onPage: (pageNo: number, valueId: string | null) => void;
}

// between the parts of a row, so that its own text reads as words
const SP = ' ';

/** One report on a laptop (STORY-133; components.md section 9): its values in groups, in the order of the paper, and the paper beside them with the chosen row framed. "Correct" stands above the paper. */
export function LaptopValues(p: LaptopValuesProps) {
  const { t } = useTranslation();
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
    const id = takeValueFocus((x) => x !== 'report-add-value')?.replace(/^report-value-see-/, '');
    const row = id ? root.current?.querySelector<HTMLElement>(`[data-code="${CSS.escape(id)}"]`) : null;
    if (row && id) { setPicked(id); row.focus(); }
  }, [ready]);

  const { short, range, state, notes, label, correctLabel, line: lineOf } = useListedWords({ corrected: p.corrected, inTrash: p.inTrash });
  const bars = all.some((v) => hasRangeLine(lineOf(v))); // what a bar is, once per page that has one
  const row = (v: ListedValue) => {
    const line = lineOf(v);
    return (
      <div key={v.id} className="look-row look-val" role="option" aria-selected={v === chosen} tabIndex={v === chosen ? 0 : -1} aria-label={label(v)} data-code={v.id} data-testid={`report-value-${v.id}`} onClick={() => choose(v.id)}>
        <span className="look-val__name"><span data-testid={`report-value-name-${v.id}`}>{short(v)}</span>{notes(v).map((n) => <span key={n}> <span className="look-note look-note--ink2">{n}</span></span>)}</span>{SP}
        <span className="look-val__value" data-testid={`report-value-value-${v.id}`}>{grouped(v.value)}</span>{SP}
        <span className="look-unit">{wholeUnits(v.unit)}</span>{SP}
        <span className="look-val__bar">{line ? <RangeLine {...line} look="table" width={156} /> : null}</span>{SP}
        <span className="look-out__range" data-testid={`report-value-range-${v.id}`}>{range(v)}</span>{SP}
        <span className={`look-val__state look-status--${v.state ?? 'none'}`} data-testid={v.waiting ? `report-value-tocheck-${v.id}` : `report-value-status-${v.id}`}>{!v.waiting && (v.state === 'high' || v.state === 'low') && !hasRangeLine(line) ? <Glyph status={v.state} hollow={v.unverified} /> : null}{state(v)}</span>
      </div>
    );
  };
  const page = turned ?? chosen?.pageNo ?? 1;
  const correct = chosen && p.onCorrect && !chosen.waiting ? (
    <button
      type="button" className="look-button look-button--text" data-testid={`report-value-change-${chosen.id}`} aria-disabled={!p.online || undefined}
      aria-label={correctLabel(chosen, p.date)}
      onClick={() => { if (p.online) p.onCorrect?.(chosen, `[data-testid="report-value-change-${CSS.escape(chosen.id)}"]`); }}
    >{t('changes.correct')}</button>
  ) : null;
  return (
    <div className="look-report">
      {/* where the paper stands below the values: what its opening leaves in Activity, and the way to it, before the list */}
      {p.inTrash ? null : (
        <div className="look-report__first">
          {p.online ? <p className="look-open-note" data-testid="report-open-note-narrow">{t('reports.report.openNoteWeb')}</p> : null}
          <button type="button" className="look-button look-button--line" data-testid="report-paper-way" onClick={() => p.onPage(page, chosen && chosen.pageNo === page ? chosen.id : null)}><Icon name="file-text" small />{p.pages ? t('reports.page.title', { n: page, total: p.pages }) : t('reports.page.titleOnly', { n: page })}</button>
        </div>
      )}
      <div ref={root} className="look-report__values" onKeyDown={onKeyDown}>
        {/* for a screen reader and for the focus after a correction; the groups are the headings for the eye */}
        <h2 id="report-values-title" className="visually-hidden" tabIndex={-1} data-testid="report-values-title">{t('reports.values.title')}</h2>
        {p.status === 'loading' ? <p role="status" data-testid="report-values-loading">{t('reports.values.loading')}</p> : null}
        {p.status === 'error' ? <div className="look-center" role="alert" data-testid="report-values-error"><p className="look-state look-state--error">{t('common.loadFailed')}</p><button type="button" className="look-button look-button--line" data-testid="report-values-retry" onClick={p.onRetry}>{t('common.tryAgain')}</button></div> : null}
        {p.status === 'ready' && all.length === 0 ? p.line : null}
        {ready ? (
          <>
          {/* the first heading stands before the list: a list of choices holds no button */}
          <div className="look-heading"><span id={`report-group-${groups[0]!.key}`}>{groupLabel(t, groups[0]!.key)}</span>{bars ? <AboutBars /> : null}</div>
          <div role="listbox" aria-labelledby="report-values-title" data-testid="report-values">
            {groups.map((g, i) => (
              <div key={g.key} role="group" aria-labelledby={`report-group-${g.key}`} className="look-val-group">
                {i === 0 ? null : <div id={`report-group-${g.key}`} className="look-heading">{groupLabel(t, g.key)}</div>}
                {g.values.map(row)}
              </div>
            ))}
          </div>
          </>
        ) : null}
        {p.add}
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
