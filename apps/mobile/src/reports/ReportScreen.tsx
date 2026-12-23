import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { valuesLine, type ReportScreenData } from '@fhr/core';
import { formatDate } from '@fhr/i18n';
import { REPORT_TYPE_WORD_KEY, space } from '@fhr/ui';
import { DisclaimerFooter } from '../DisclaimerFooter.tsx';
import { BackButton, Body, Button, Screen, Title, useColors, useScale } from '../kit.tsx';
import { IconLine } from './IconLine.tsx';
import { Pill } from './Pill.tsx';

// Decorative marks; the words beside them carry the meaning.
const CROSS = '\u2715';
const CLOUD = '\u2601';
const INFO = '\u2139';

export interface ReportScreenProps {
  report: ReportScreenData;
  status?: 'idle' | 'loading' | 'error' | 'offline' | 'gone';
  online?: boolean;
  /** STORY-114 AC15: the person may change this report, so the line on how to have it removed is shown. */
  mayChange?: boolean;
  onBack: () => void;
  onRetry: () => void;
}

/**
 * DF-3 Report on Android (S5-B9): the header, "Added by", labels, pages and the values line. "Open file" is not here: it arrives with the in-app page view of S5-B10 (team lead
 * decision 22 Dec 2026), so there is no `report-open`, no note about it and no "Needs a connection to open". No edit, no page strip, no value list.
 */
export function ReportScreen(p: ReportScreenProps) {
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const status = p.status ?? 'idle';
  const header = <BackButton testID="report-back" onPress={p.onBack} />;
  if (status === 'loading') return <Screen header={header}><Body testID="report-loading" live>{t('reports.report.loading')}</Body></Screen>;
  if (status === 'gone') return <Screen header={header}><View accessibilityRole="alert"><Body testID="report-gone">{t('reports.report.gone')}</Body></View></Screen>;
  if (status === 'error' || status === 'offline') {
    return (
      <Screen header={header}>
        {status === 'error'
          ? <View testID="report-error" accessibilityRole="alert"><Body>{t('common.loadFailed')}</Body></View>
          : <View testID="report-offline" accessibilityLiveRegion="polite"><IconLine icon={CLOUD} style={[sc.body, { color: c.onSurface, fontWeight: '700' }]}>{t('family.needsConnection')}</IconLine><Body>{t('person.offlineHelp')}</Body></View>}
        <Button kind="primary" testID="report-retry" label={t('common.tryAgain')} onPress={p.onRetry} />
      </Screen>
    );
  }
  const r = p.report;
  const contact = process.env.EXPO_PUBLIC_PRIVACY_CONTACT_NAME?.trim();
  const type = t(REPORT_TYPE_WORD_KEY[r.type as keyof typeof REPORT_TYPE_WORD_KEY] ?? REPORT_TYPE_WORD_KEY.other);
  const date = r.documentDate ? formatDate(r.documentDate) : null;
  const who = r.adder.kind === 'member' ? r.adder.name : r.adder.kind === 'you' ? t('reports.addedBy.you') : t('reports.addedBy.former');
  const line = valuesLine(r.values, !r.photo);
  const lineText = {
    readNoneChecked: t('reports.report.valuesRead', { count: line.n }),
    someChecked: [t('reports.report.valuesAll', { count: line.c }), t('reports.report.valuesWaiting', { count: line.w })].join(' '),
    allChecked: t('reports.report.valuesAll', { count: line.c }),
    noneReadPdf: t('reports.report.valuesNonePdf'),
    notRead: t('reports.report.valuesNotRead'),
  }[line.key];
  const small = { fontSize: sc.body.fontSize - 2, lineHeight: sc.body.lineHeight - 2, color: c.onSurfaceVariant, marginBottom: space[2] };
  return (
    <Screen header={header}>
      <Title testID="report-title">{date ? t('reports.report.title', { type, date }) : t('reports.report.titleUndated', { type })}</Title>
      <Body testID="report-person">{t('reports.person', { name: r.personName })}</Body>
      <Text testID="report-added-by" style={small}>{t('reports.addedBy.line', { who, person: r.personName, date: formatDate(r.addedOn) })}</Text>
      <Pill icon={'\u25A3'} testID="report-type">{type}</Pill>
      <Body testID="report-date">{date ? t('reports.report.date', { date }) : t('reports.report.dateNone')}</Body>
      {r.lab ? <Body testID="report-lab">{t('reports.report.lab', { name: r.lab })}</Body> : null}
      {r.doctor ? <Body testID="report-doctor">{t('reports.report.doctor', { name: r.doctor })}</Body> : null}
      {r.labels.includes('not_optimised') ? <Pill icon={'\u2022'} testID="report-chip-not-optimised">{t('reports.report.notOptimised')}</Pill> : null}
      {r.labels.includes('not_optimised') ? <Body testID="report-not-optimised-line" muted>{t('reports.report.notOptimisedLine')}</Body> : null}
      {r.handwritten ? <Pill icon={'\u270E'} testID="report-chip-handwritten">{t('reports.report.handwritten')}</Pill> : null}
      {r.pages !== null ? <Body testID="report-pages">{t('common.pages', { count: r.pages })}</Body> : null}
      {r.removedPages > 0 ? <Body testID="report-removed-pages">{t('reports.report.removed', { count: r.removedPages })}</Body> : null}
      <View style={{ flexDirection: 'row', gap: space[2], padding: space[3], borderRadius: 12, backgroundColor: c.surfaceContainer, marginBottom: space[4] }}>
        <Text importantForAccessibility="no" accessibilityElementsHidden style={[sc.body, { color: c.onSurface }]}>{INFO}</Text>
        <Text testID="report-values-line" style={[sc.body, { flex: 1, color: c.onSurface }]}>{lineText}</Text>
      </View>
      {r.inTrash ? <IconLine icon={CROSS} testID="report-in-trash" style={[sc.body, { color: c.onSurface }]}>{t('reports.report.inTrash', { count: r.inTrash.daysLeft })}</IconLine> : null}
      {p.mayChange ? (
        <View testID="report-remove-ask" style={{ flexDirection: 'row', gap: space[2], marginBottom: space[4] }}>
          <Text importantForAccessibility="no" accessibilityElementsHidden style={[sc.body, { color: c.onSurface }]}>{INFO}</Text>
          <Text style={[sc.body, { flex: 1, color: c.onSurface }]}>{contact ? t('changes.reportRemoveAskNamed', { name: contact }) : t('changes.reportRemoveAsk')}</Text>
        </View>
      ) : null}
      <DisclaimerFooter mode={sc.calm ? 'calm' : 'standard'} />
    </Screen>
  );
}
