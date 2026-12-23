import { useEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { createReportValues, type ListedValue } from '@fhr/core';
import { reviewApi } from '../review/api.ts';
import { ReportValues, type ReportValuesProps } from './ReportValues.tsx';

/** Reads the values of one report and draws "Values in this report" around the report's values line: the heading shows only when there is a value. */
export function ReportValuesHost(p: Pick<ReportValuesProps, 'date' | 'inTrash' | 'online' | 'calm'> & { documentId: string; token: () => Promise<string | null>; line: ReactNode; onSee: (value: ListedValue) => void }) {
  const { t } = useTranslation();
  const getToken = p.token;
  const ctl = useMemo(() => createReportValues(async (id) => { const tk = await getToken(); return tk ? reviewApi.ofReport(tk, id) : { ok: false }; }), [getToken]);
  const st = useSyncExternalStore(ctl.subscribe, ctl.state, ctl.state);
  useEffect(() => { void ctl.load(p.documentId); }, [ctl, p.documentId]);
  return (
    <section className="report-values-section">
      {st.status === 'ready' && st.values.length > 0 ? <h2 id="report-values-title" data-testid="report-values-title">{t('reports.values.title')}</h2> : null}
      {p.line}
      <ReportValues status={st.status} values={st.values} date={p.date} inTrash={p.inTrash} online={p.online} calm={p.calm} onSee={p.onSee} onRetry={() => void ctl.load(p.documentId)} />
    </section>
  );
}
