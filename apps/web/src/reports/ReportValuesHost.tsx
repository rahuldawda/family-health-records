import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { createReportValues, type ListedValue } from '@fhr/core';
import { correctionsApi } from '../corrections/api.ts';
import { useCorrectedMarks } from '../corrections/useCorrectedMarks.ts';
import { useValueSheet } from '../corrections/useValueSheet.ts';
import { ValueSheet } from '../corrections/ValueSheet.tsx';
import { reviewApi } from '../review/api.ts';
import { ReportValues, type ReportValuesProps } from './ReportValues.tsx';

const TITLE = '[data-testid="report-values-title"]';

/** Reads the values of one report and draws "Values in this report" around the report's values line: the heading shows only when there is a value. */
export function ReportValuesHost(p: Pick<ReportValuesProps, 'date' | 'inTrash' | 'online' | 'calm'> & { documentId: string; token: () => Promise<string | null>; line: ReactNode; onSee: (value: ListedValue) => void; /** STORY-114: this person may change the report, so its values can be corrected. */ mayChange: boolean; personName: string; /** STORY-127: "Add a missing value", for a person who may change a lab report. */ onAdd?: () => void }) {
  const { t } = useTranslation();
  const getToken = p.token;
  const ctl = useMemo(() => createReportValues(async (id) => { const tk = await getToken(); return tk ? reviewApi.ofReport(tk, id) : { ok: false }; }), [getToken]);
  const st = useSyncExternalStore(ctl.subscribe, ctl.state, ctl.state);
  useEffect(() => { void ctl.load(p.documentId); }, [ctl, p.documentId]);
  // the "Corrected" mark: ids only, and only once there are values to mark
  const readCorrected = useCallback(async () => { const tk = await getToken(); return tk ? correctionsApi.correctedIds(tk) : null; }, [getToken]);
  const { ids: corrected, saved: markSaved } = useCorrectedMarks(readCorrected, p.online && st.values.length > 0);
  const { sheet, open, close, onSaving } = useValueSheet(TITLE);
  const [refused, setRefused] = useState(false);
  // the mark comes with the new number, never before it
  const saved = useCallback((valueId: string) => { void ctl.refresh(p.documentId).then(() => markSaved(valueId)); }, [ctl, p.documentId, markSaved]);
  return (
    <section className="report-values-section">
      {(st.status === 'ready' && st.values.length > 0) || st.afterChange ? <h2 id="report-values-title" tabIndex={-1} data-testid="report-values-title">{t('reports.values.title')}</h2> : null}
      {p.line}
      <ReportValues status={st.rereading && !sheet ? 'loading' : st.status} values={st.values} date={p.date} inTrash={p.inTrash} online={p.online} calm={p.calm} onSee={p.onSee} onRetry={() => { if (st.afterChange) document.querySelector<HTMLElement>(TITLE)?.focus(); void ctl.load(p.documentId); }} corrected={corrected} onCorrect={p.mayChange && !refused ? (v, from) => open(v.id, from) : undefined} />
      {p.onAdd && p.mayChange && !p.inTrash && st.status === 'ready' ? <button type="button" className="btn btn-outlined report-add-value" data-testid="report-add-value" aria-disabled={!p.online || undefined} onClick={() => { if (p.online) p.onAdd?.(); }}>{t('checkAll.missing.add')}</button> : null}
      {sheet ? <ValueSheet valueId={sheet.valueId} token={getToken} personName={p.personName} online={p.online} calm={p.calm} corrected={corrected.has(sheet.valueId)} onClose={close} onSaving={onSaving} onSaved={saved} onRefused={() => setRefused(true)} /> : null}
    </section>
  );
}
