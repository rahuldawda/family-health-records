import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { createReportValues, type ListedValue } from '@fhr/core';
import { correctionsApi } from '../corrections/api.ts';
import { useValueSheet } from '../corrections/useValueSheet.ts';
import { ValueSheet } from '../corrections/ValueSheet.tsx';
import { reviewApi } from '../review/api.ts';
import { invalidateCounts } from '../review/access.ts';
import { ReportValues, type ReportValuesProps } from './ReportValues.tsx';

/** Reads the values of one report and draws "Values in this report" around the report's values line: the heading shows only when there is a value. */
export function ReportValuesHost(p: Pick<ReportValuesProps, 'date' | 'inTrash' | 'online' | 'calm'> & { documentId: string; token: () => Promise<string | null>; line: ReactNode; onSee: (value: ListedValue) => void; /** STORY-114: this person may change the report, so its values can be corrected. */ mayChange: boolean; personName: string }) {
  const { t } = useTranslation();
  const getToken = p.token;
  const ctl = useMemo(() => createReportValues(async (id) => { const tk = await getToken(); return tk ? reviewApi.ofReport(tk, id) : { ok: false }; }), [getToken]);
  const st = useSyncExternalStore(ctl.subscribe, ctl.state, ctl.state);
  useEffect(() => { void ctl.load(p.documentId); }, [ctl, p.documentId]);
  // the "Corrected" mark: ids only, and only once there are values to mark
  const [corrected, setCorrected] = useState<ReadonlySet<string>>(new Set());
  const hasValues = st.values.length > 0;
  const readCorrected = useCallback(() => { void getToken().then((tk) => (tk ? correctionsApi.correctedIds(tk) : new Set<string>())).then(setCorrected); }, [getToken]);
  useEffect(() => { if (hasValues) readCorrected(); }, [hasValues, readCorrected]);
  const { sheet, open, close } = useValueSheet('[data-testid="report-values-title"]');
  const [refused, setRefused] = useState(false);
  const saved = useCallback(() => { invalidateCounts(); void ctl.refresh(p.documentId); readCorrected(); }, [ctl, p.documentId, readCorrected]);
  return (
    <section className="report-values-section">
      {st.status === 'ready' && st.values.length > 0 ? <h2 id="report-values-title" tabIndex={-1} data-testid="report-values-title">{t('reports.values.title')}</h2> : null}
      {p.line}
      <ReportValues status={st.status} values={st.values} date={p.date} inTrash={p.inTrash} online={p.online} calm={p.calm} onSee={p.onSee} onRetry={() => void ctl.load(p.documentId)} corrected={corrected} onCorrect={p.mayChange && !refused ? (v, from) => open(v.id, from) : undefined} />
      {sheet ? <ValueSheet valueId={sheet.valueId} token={getToken} personName={p.personName} online={p.online} calm={p.calm} corrected={corrected.has(sheet.valueId)} onClose={close} onSaved={saved} onRefused={() => setRefused(true)} /> : null}
    </section>
  );
}
