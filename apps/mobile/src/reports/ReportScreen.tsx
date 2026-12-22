import { useEffect, useRef, useSyncExternalStore } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { addedBy, todayInIndia, type FamilyApi } from '@fhr/core';
import { formatDate } from '@fhr/i18n';
import { REPORT_TYPE_WORD_KEY, space } from '@fhr/ui';
import { DisclaimerFooter } from '../DisclaimerFooter.tsx';
import { BackButton, Body, Button, Screen, Title, useColors, useScale } from '../kit.tsx';
import { Pill } from './Pill.tsx';
import { useReportScreen } from './hooks.ts';

/**
 * DF-3 Report on Android (S5-B9): the header, "Added by", labels, pages and the values line. "Open file" is not here: it arrives with the in-app page view of S5-B10 (team lead
 * decision 22 Dec 2026), so there is no `report-open`, no note about it and no "Needs a connection to open". No edit, no page strip, no value list.
 */
export function ReportScreen(p: { documentId: string; api: FamilyApi; token: () => Promise<string | null>; online: boolean; onBack: () => void }) {
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const ctl = useReportScreen(p.api, p.token);
  const st = useSyncExternalStore(ctl.subscribe, ctl.state, ctl.state);
  const { load } = ctl;
  useEffect(() => { void load(p.documentId); }, [load, p.documentId]);
  const wasOnline = useRef(p.online);
  useEffect(() => {
    const returned = p.online && !wasOnline.current;
    wasOnline.current = p.online;
    if (returned && st.status === 'offline') void load(p.documentId);
  }, [p.online, st.status, load, p.documentId]);

  const header = <BackButton testID="report-back" onPress={p.onBack} />;
  if (st.status === 'loading') return <Screen header={header}><Body testID="report-loading" live>{t('reports.report.loading')}</Body></Screen>;
  if (st.status === 'gone') return <Screen header={header}><View accessibilityRole="alert"><Body testID="report-gone">{t('reports.report.gone')}</Body></View></Screen>;
  if (st.status === 'error' || st.status === 'offline') {
    return (
      <Screen header={header}>
        {st.status === 'error'
          ? <View testID="report-error" accessibilityRole="alert"><Body>{t('common.loadFailed')}</Body></View>
          : <View testID="report-offline" accessibilityLiveRegion="polite"><Text style={[sc.body, { color: c.onSurface, fontWeight: '700' }]}>{'\u2601 '}{t('family.needsConnection')}</Text><Body>{t('person.offlineHelp')}</Body></View>}
        <Button kind="primary" testID="report-retry" label={t('common.tryAgain')} onPress={() => void load(p.documentId)} />
      </Screen>
    );
  }
  const v = st.view;
  if (!v) return null;
  const r = v.report;
  const type = t(REPORT_TYPE_WORD_KEY[r.typeKey]);
  const date = r.documentDate ? formatDate(r.documentDate) : null;
  const added = formatDate(todayInIndia(new Date(r.createdAt)));
  const line = v.line;
  const lineText = {
    readNoneChecked: t('reports.report.valuesRead', { count: line.n }),
    someChecked: t('reports.report.valuesSome', { count: line.c, waiting: line.w }),
    allChecked: t('reports.report.valuesAll', { count: line.c }),
    noneReadPdf: t('reports.report.valuesNonePdf'),
    notRead: t('reports.report.valuesNotRead'),
  }[line.key];
  const small = { fontSize: sc.body.fontSize - 2, lineHeight: sc.body.lineHeight - 2, color: c.onSurfaceVariant, marginBottom: space[2] };
  return (
    <Screen header={header}>
      <Title testID="report-title">{date ? t('reports.report.title', { type, date }) : t('reports.report.titleUndated', { type })}</Title>
      <Body testID="report-person">{t('reports.person', { name: v.person })}</Body>
      <Text testID="report-added-by" style={small}>{addedBy({ adder: v.adder, person: v.person, addedOn: added }, (k, o) => t(k, o ?? {}))}</Text>
      <Pill icon={'\u25A3'} testID="report-type">{type}</Pill>
      <Body testID="report-date">{date ? t('reports.report.date', { date }) : t('reports.report.dateNone')}</Body>
      {r.lab ? <Body testID="report-lab">{t('reports.report.lab', { name: r.lab })}</Body> : null}
      {r.doctor ? <Body testID="report-doctor">{t('reports.report.doctor', { name: r.doctor })}</Body> : null}
      {r.notOptimised ? <Pill icon={'\u2022'} testID="report-chip-not-optimised">{t('reports.report.notOptimised')}</Pill> : null}
      {r.notOptimised ? <Body testID="report-not-optimised-line" muted>{t('reports.report.notOptimisedLine')}</Body> : null}
      {r.handwritten ? <Pill icon={'\u270E'} testID="report-chip-handwritten">{t('reports.report.handwritten')}</Pill> : null}
      {r.pageCount !== null ? <Body testID="report-pages">{t('common.pages', { count: r.pageCount })}</Body> : null}
      {r.removedPageCount > 0 ? <Body testID="report-removed-pages">{t('reports.report.removed', { count: r.removedPageCount })}</Body> : null}
      <View style={{ flexDirection: 'row', gap: space[2], padding: space[3], borderRadius: 12, backgroundColor: c.surfaceContainer, marginBottom: space[4] }}>
        <Text importantForAccessibility="no" accessibilityElementsHidden style={[sc.body, { color: c.onSurface }]}>{'\u2139'}</Text>
        <Text testID="report-values-line" style={[sc.body, { flex: 1, color: c.onSurface }]}>{lineText}</Text>
      </View>
      {v.trashDays !== null ? <Body testID="report-in-trash">{'\u2715 '}{t('reports.report.inTrash', { count: v.trashDays })}</Body> : null}
      <DisclaimerFooter mode={sc.calm ? 'calm' : 'standard'} />
    </Screen>
  );
}
