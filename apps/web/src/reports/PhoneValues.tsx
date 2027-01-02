import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { grouped, hasRangeLine, reportValueGroups, type ListedValue } from '@fhr/core';
import { AboutBars } from '../look/AboutBars.tsx';
import { Icon } from '../look/Icon.tsx';
import { ResultRow } from '../look/ResultRow.tsx';
import { groupLabel } from '../trends/labels.ts';
import { useListedWords } from './listed-words.ts';
import { takeValueFocus } from './visit.ts';

export interface PhoneValuesProps {
  status: 'loading' | 'ready' | 'error'; values: readonly ListedValue[]; date: string | null; inTrash: boolean; online: boolean; pages: number | null; corrected?: ReadonlySet<string>;
  /** What the app has of this report, in words; shown where it has no value to list. */
  line: ReactNode; onRetry: () => void; onCorrect?: ((value: ListedValue, from: string) => void) | undefined; onPage: (pageNo: number, valueId: string | null) => void;
}

/** One report on a phone in the Standard look (STORY-133; components.md section 9): the ways to its pages, then its values in groups, in the order of the paper. A press on a value opens what can be done with it under the row. */
export function PhoneValues(p: PhoneValuesProps) {
  const { t } = useTranslation();
  const root = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<string | null>(null);
  const w = useListedWords({ corrected: p.corrected, inTrash: p.inTrash });
  const groups = reportValueGroups(p.values);
  const ready = p.status === 'ready' && groups.length > 0;
  const bars = groups.some((g) => g.values.some((v) => hasRangeLine(w.line(v)))); // what a bar is, once per page that has one
  // back from the page: the button it was opened with, once the values (and with them the row) are there
  const back = useRef<string | null>(null);
  useEffect(() => {
    if (p.status === 'loading' || (!ready && p.pages === null)) return;
    const id = takeValueFocus((x) => x !== 'report-add-value');
    if (!id) return;
    const value = id.replace(/^report-value-see-/, '');
    if (value !== id) setOpen(value); // eslint-disable-line react-hooks/set-state-in-effect
    back.current = id;
  }, [ready, p.status, p.pages]);
  useEffect(() => {
    const el = back.current === null ? null : root.current?.querySelector<HTMLElement>(`[data-testid="${CSS.escape(back.current)}"]`);
    if (!el) return;
    back.current = null;
    el.focus();
  });
  const row = (v: ListedValue) => {
    const on = open === v.id;
    const s = w.state(v);
    return (
      <li key={v.id} data-testid={`report-value-${v.id}`}>
        <button type="button" className="look-tap" aria-expanded={on} data-testid={`report-value-open-${v.id}`} onClick={() => setOpen(on ? null : v.id)}>
          <ResultRow
            name={w.short(v)} value={grouped(v.value)} unit={v.unit} bar={w.line(v)} range={w.range(v)} status={s} side={v.waiting ? null : v.state === 'high' || v.state === 'low' ? v.state : null}
            unverified={v.unverified ? t('status.unverified') : ''} notes={w.notes(v, false)} more={w.more(v)} ids={(part) => (part === 'status' && v.waiting ? `report-value-tocheck-${v.id}` : `report-value-${part}-${v.id}`)}
          />
        </button>
        {on ? (
          <div className="look-result-acts">
            {v.pageNo !== null && !p.inTrash ? <button type="button" className="look-button look-button--line" data-testid={`report-value-see-${v.id}`} aria-label={p.date ? t('reports.values.seeName', { test: v.name, date: p.date }) : t('reports.values.seeNameUndated', { test: v.name })} onClick={() => p.onPage(v.pageNo!, v.id)}>{t('trends.details.see')}</button> : null}
            {p.onCorrect && !v.waiting ? <button type="button" className="look-button look-button--line" data-testid={`report-value-change-${v.id}`} aria-disabled={!p.online || undefined} aria-label={w.correctLabel(v, p.date)} onClick={() => { if (p.online) p.onCorrect?.(v, `[data-testid="report-value-change-${CSS.escape(v.id)}"]`); }}>{t('changes.correct')}</button> : null}
          </div>
        ) : null}
      </li>
    );
  };
  return (
    <div ref={root} className="look-phone-results">
      {p.pages && !p.inTrash ? (
        <ul className="look-pages" aria-label={t('reports.pages.title')}>
          {Array.from({ length: p.pages }, (_, i) => i + 1).map((n) => <li key={n}><button type="button" className="look-button look-button--line" data-testid={`report-page-link-${n}`} onClick={() => p.onPage(n, null)}><Icon name="file-text" small />{t('reports.page.title', { n, total: p.pages })}</button></li>)}
        </ul>
      ) : null}
      {p.pages && !p.inTrash ? <p className="look-open-note" data-testid="report-open-note">{t('reports.report.openNoteWeb')}</p> : null}
      <h2 id="report-values-title" className="visually-hidden" tabIndex={-1} data-testid="report-values-title">{t('reports.values.title')}</h2>
      {p.status === 'loading' ? <p role="status" data-testid="report-values-loading">{t('reports.values.loading')}</p> : null}
      {p.status === 'error' ? <div className="look-center" role="alert" data-testid="report-values-error"><p className="look-state look-state--error"><Icon name="circle-alert" />{t('common.loadFailed')}</p><button type="button" className="look-button look-button--line" data-testid="report-values-retry" onClick={p.onRetry}>{t('common.tryAgain')}</button></div> : null}
      {p.status === 'ready' && groups.length === 0 ? p.line : null}
      {ready ? <div data-testid="report-values">{groups.map((g, i) => <section key={g.key} aria-labelledby={`report-group-${g.key}`}><h3 id={`report-group-${g.key}`} className="look-heading">{groupLabel(t, g.key)}{i === 0 && bars ? <AboutBars /> : null}</h3><ul>{g.values.map(row)}</ul></section>)}</div> : null}
    </div>
  );
}
