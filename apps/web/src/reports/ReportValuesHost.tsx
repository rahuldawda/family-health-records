import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { createReportValues, type FamilyApi, type ListedValue } from '@fhr/core';
import { ValueSheet } from '../corrections/ValueSheet.tsx';
import { correctionsApi } from '../corrections/api.ts';
import { useValueSheet } from '../corrections/useValueSheet.ts';
import { invalidateCounts, mayAnswer, useReviewAccess } from '../review/access.ts';
import { reviewApi } from '../review/api.ts';
import { ReportValues, type ReportValuesProps } from './ReportValues.tsx';

/** Reads the values of one report and draws "Values in this report" around the report's values line: the heading shows only when there is a value. STORY-114: "Correct" opens the same sheet as on a chart. */
export function ReportValuesHost(p: Pick<ReportValuesProps, 'date' | 'inTrash' | 'online' | 'calm'> & { documentId: string; api: FamilyApi; personId: string | null; personName: string; token: () => Promise<string | null>; line: ReactNode; onSee: (value: ListedValue) => void }) {
  const { t } = useTranslation();
  const getToken = p.token;
  const ctl = useMemo(() => createReportValues(async (id) => { const tk = await getToken(); return tk ? reviewApi.ofReport(tk, id) : { ok: false }; }), [getToken]);
  const st = useSyncExternalStore(ctl.subscribe, ctl.state, ctl.state);
  useEffect(() => { void ctl.load(p.documentId); }, [ctl, p.documentId]);
  const role = useReviewAccess(p.api, getToken);
  const [refused, setRefused] = useState(false);
  const may = !refused && !!p.personId && role !== 'loading' && role !== null && mayAnswer(p.personId);
  // which values carry "Corrected": ids only, and no mark when they cannot be read
  const [corrected, setCorrected] = useState<ReadonlySet<string>>(new Set());
  const readCorrected = useCallback(() => { void getToken().then((tk) => (tk ? correctionsApi.correctedIds(tk) : null)).then((ids) => { if (ids) setCorrected(ids); }).catch(() => {}); }, [getToken]);
  useEffect(() => { readCorrected(); }, [readCorrected, p.documentId]);
  const { sheet, open, close } = useValueSheet('[data-testid="report-values-title"]');
  const { refresh } = ctl;
  const saved = useCallback(() => { invalidateCounts(); readCorrected(); void refresh(p.documentId); }, [readCorrected, refresh, p.documentId]);
  return (
    <section className="report-values-section">
      {st.status === 'ready' && st.values.length > 0 ? <h2 id="report-values-title" data-testid="report-values-title" tabIndex={-1}>{t('reports.values.title')}</h2> : null}
      {p.line}
      <ReportValues status={st.status} values={st.values} date={p.date} inTrash={p.inTrash} online={p.online} calm={p.calm} onSee={p.onSee} onRetry={() => void ctl.load(p.documentId)} correct={{ corrected, ...(may ? { open } : {}) }} />
      {sheet ? <ValueSheet valueId={sheet.valueId} token={getToken} personName={p.personName} online={p.online} calm={p.calm} corrected={corrected.has(sheet.valueId)} onClose={close} onSaved={saved} onRefused={() => setRefused(true)} /> : null}
    </section>
  );
}
