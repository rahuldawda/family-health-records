import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { createReportValues, type FamilyApi } from '@fhr/core';
import { AccessibilityInfo, findNodeHandle, Text } from 'react-native';
import { useColors, useScale } from '../kit.tsx';
import { CorrectionSheet } from '../corrections/CorrectionSheet.tsx';
import { useCorrectedIds } from '../corrections/useCorrected.ts';
import { mayAnswer, useReviewAccess } from '../review/access.ts';
import { reviewApi } from '../review/api.ts';
import { ReportValues, type ReportValuesProps } from './ReportValues.tsx';

/** Reads the values of one report and draws "Values in this report" around the report's values line: the heading shows only when there is a value. STORY-114: "Correct" opens the same sheet as on a chart. */
export function ReportValuesHost(p: Pick<ReportValuesProps, 'date' | 'inTrash' | 'onSee'> & { documentId: string; api: FamilyApi; personId: string | null; personName: string; token: () => Promise<string | null>; online: boolean; line: ReactNode }) {
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const getToken = p.token;
  const ctl = useMemo(() => createReportValues(async (id) => { const tk = await getToken(); return tk ? reviewApi.ofReport(tk, id) : { ok: false }; }), [getToken]);
  const st = useSyncExternalStore(ctl.subscribe, ctl.state, ctl.state);
  useEffect(() => { void ctl.load(p.documentId); }, [ctl, p.documentId]);
  const role = useReviewAccess(p.api, getToken);
  const [refused, setRefused] = useState(false);
  const may = !refused && !!p.personId && role !== 'loading' && role !== null && mayAnswer(p.personId);
  const corrected = useCorrectedIds(p.personId, getToken, p.online);
  const [sheet, setSheet] = useState<string | null>(null);
  const opener = useRef<unknown>(null);
  const open = useCallback((valueId: string, node: unknown) => { opener.current = node; setSheet(valueId); }, []);
  const close = () => {
    setSheet(null);
    const h = opener.current ? findNodeHandle(opener.current as never) : null;
    if (h) setTimeout(() => AccessibilityInfo.setAccessibilityFocus(h), 100);
  };
  // the mark comes with the new number, never before it
  const saved = (valueId: string) => { void ctl.refresh(p.documentId).then(() => corrected.saved(valueId)); };
  return (
    <>
      {st.status === 'ready' && st.values.length > 0 ? <Text testID="report-values-title" accessibilityRole="header" style={[sc.heading, { color: c.onSurface }]}>{t('reports.values.title')}</Text> : null}
      {p.line}
      <ReportValues status={st.status} values={st.values} date={p.date} inTrash={p.inTrash} onSee={p.onSee} onRetry={() => { corrected.load(); void ctl.load(p.documentId); }} correct={{ corrected: corrected.ids, online: p.online, ...(may ? { open } : {}) }} />
      {sheet ? <CorrectionSheet valueId={sheet} personName={p.personName} token={getToken} online={p.online} corrected={corrected.ids.has(sheet)} onClose={close} onSaved={() => saved(sheet)} onRefused={() => setRefused(true)} /> : null}
    </>
  );
}
