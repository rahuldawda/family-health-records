import { useEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { createReportValues } from '@fhr/core';
import { Text } from 'react-native';
import { useColors, useScale } from '../kit.tsx';
import { reviewApi } from '../review/api.ts';
import { ReportValues, type ReportValuesProps } from './ReportValues.tsx';

/** Reads the values of one report and draws "Values in this report" around the report's values line: the heading shows only when there is a value. */
export function ReportValuesHost(p: Pick<ReportValuesProps, 'date' | 'inTrash' | 'onSee'> & { documentId: string; token: () => Promise<string | null>; line: ReactNode }) {
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const getToken = p.token;
  const ctl = useMemo(() => createReportValues(async (id) => { const tk = await getToken(); return tk ? reviewApi.ofReport(tk, id) : { ok: false }; }), [getToken]);
  const st = useSyncExternalStore(ctl.subscribe, ctl.state, ctl.state);
  useEffect(() => { void ctl.load(p.documentId); }, [ctl, p.documentId]);
  return (
    <>
      {st.status === 'ready' && st.values.length > 0 ? <Text testID="report-values-title" accessibilityRole="header" style={[sc.heading, { color: c.onSurface }]}>{t('reports.values.title')}</Text> : null}
      {p.line}
      <ReportValues status={st.status} values={st.values} date={p.date} inTrash={p.inTrash} onSee={p.onSee} onRetry={() => void ctl.load(p.documentId)} />
    </>
  );
}
