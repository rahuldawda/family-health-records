import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { createReportValues, type FamilyApi } from '@fhr/core';
import { AccessibilityInfo, findNodeHandle, View } from 'react-native';
import { Text } from '../text.tsx';
import { Button, useColors, useScale } from '../kit.tsx';
import { CorrectionSheet } from '../corrections/CorrectionSheet.tsx';
import { RereadFailed } from '../corrections/RereadFailed.tsx';
import { useCorrectedIds } from '../corrections/useCorrected.ts';
import { mayAnswer, useReviewAccess } from '../review/access.ts';
import { reviewApi } from '../review/api.ts';
import { ReportValues, type ReportValuesProps } from './ReportValues.tsx';

/** Reads the values of one report and draws "Values in this report" around the report's values line: the heading shows only when there is a value. STORY-114: "Correct" opens the same sheet as on a chart. */
export function ReportValuesHost(p: Pick<ReportValuesProps, 'date' | 'inTrash' | 'onSee'> & { documentId: string; api: FamilyApi; personId: string | null; personName: string; token: () => Promise<string | null>; online: boolean; line: ReactNode; /** STORY-134 "Add a missing value": given only to who may change the report. */ onAdd?: (node: unknown) => void; /** Goes up when a value was added: the values are read again. */ added?: number }) {
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const getToken = p.token;
  const ctl = useMemo(() => createReportValues(async (id) => { const tk = await getToken(); return tk ? reviewApi.ofReport(tk, id) : { ok: false }; }), [getToken]);
  const st = useSyncExternalStore(ctl.subscribe, ctl.state, ctl.state);
  useEffect(() => { void ctl.load(p.documentId); }, [ctl, p.documentId]);
  const { added = 0 } = p;
  const seen = useRef(added);
  // the list stays while it is read again, and with it the place on the page
  useEffect(() => { if (added === seen.current) return; seen.current = added; void ctl.refresh(p.documentId, { added: true }); }, [added, ctl, p.documentId]);
  const addButton = useRef<unknown>(null);
  const role = useReviewAccess(p.api, getToken);
  const [refused, setRefused] = useState(false);
  const may = !refused && !!p.personId && role !== 'loading' && role !== null && mayAnswer(p.personId);
  const corrected = useCorrectedIds(p.personId, getToken, p.online);
  const [sheet, setSheet] = useState<string | null>(null);
  const opener = useRef<unknown>(null);
  const open = useCallback((valueId: string, node: unknown) => { opener.current = node; setSheet(valueId); }, []);
  const titleRef = useRef<ComponentRef<typeof Text>>(null);
  const focusOn = (node: unknown) => {
    const h = node ? findNodeHandle(node as never) : null;
    if (h) setTimeout(() => AccessibilityInfo.setAccessibilityFocus(h), 100);
  };
  const close = () => {
    setSheet(null);
    // while the new number is read the list is not on the screen: the heading takes the focus. The words of a failed read take it themselves.
    if (st.rereading) focusOn(titleRef.current); else if (st.status !== 'error') focusOn(opener.current);
  };
  // the button goes: the heading takes the focus
  const retry = () => { if (st.afterChange) focusOn(titleRef.current); corrected.load(); void ctl.load(p.documentId); };
  // the mark comes with the new number, never before it
  const saved = (valueId: string) => { void ctl.refresh(p.documentId).then(() => corrected.saved(valueId)); };
  return (
    <>
      {(st.status === 'ready' && st.values.length > 0) || st.afterChange ? sc.look
        // heard, not seen: the headings of the groups below say what these are. It also takes the focus when a button goes.
        ? <View ref={titleRef as never} testID="report-values-title" accessible accessibilityRole="header" accessibilityLabel={t('reports.values.title')} style={{ height: 1 }} />
        : <Text ref={titleRef} testID="report-values-title" accessibilityRole="header" style={[sc.heading, { color: c.onSurface }]}>{t('reports.values.title')}</Text> : null}
      {p.line}
      {st.status === 'error' && st.afterChange && (!st.rereading || !!sheet)
        ? <RereadFailed words={t('common.loadFailed')} covered={!!sheet} onRetry={retry} testID="report-values-error" retryTestID="report-values-retry" kind="outlined" />
        : <ReportValues status={st.rereading && !sheet ? 'loading' : st.status} values={st.values} date={p.date} inTrash={p.inTrash} onSee={p.onSee} onRetry={retry} correct={{ corrected: corrected.ids, online: p.online, ...(may ? { open } : {}) }} />}
      {p.onAdd && !p.inTrash && st.status === 'ready' ? <Button kind="outlined" testID="report-add-value" label={t('checkAll.missing.add')} disabled={!p.online} focusRef={(node) => { addButton.current = node; }} onPress={() => p.onAdd?.(addButton.current)} /> : null}
      {sheet ? <CorrectionSheet valueId={sheet} personName={p.personName} token={getToken} online={p.online} corrected={corrected.ids.has(sheet)} onClose={close} onSaved={() => saved(sheet)} onRefused={() => setRefused(true)} /> : null}
    </>
  );
}
