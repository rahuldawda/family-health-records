import { View } from 'react-native';
import { Text } from '../text.tsx';
import { useTranslation } from 'react-i18next';
import type { ReactNode } from 'react';
import { contactName, valuesParts, type ReportScreenData, type ValuesPartKey } from '@fhr/core';
import { formatDate } from '@fhr/i18n';
import { REPORT_TYPE_WORD_KEY, space } from '@fhr/ui';
import { DisclaimerFooter } from '../DisclaimerFooter.tsx';
import { DocumentUpdateApp } from '../DocumentUpdateApp.tsx';
import { BackButton, Banner, Body, Button, Screen, Title, useColors, useScale } from '../kit.tsx';
import { IconLine } from './IconLine.tsx';
import { PageEntries } from './PageEntries.tsx';
import { Pill } from './Pill.tsx';
import { LoadingRows, LoadState } from '../LoadState.tsx';

// Decorative marks; the words beside them carry the meaning.
const CROSS = '\u2715';
const CLOUD = '\u2601';
const INFO = '\u2139';

export interface ReportScreenProps {
  report: ReportScreenData;
  status?: 'idle' | 'loading' | 'error' | 'offline' | 'gone';
  online?: boolean;
  onBack: () => void;
  onRetry: () => void;
  /** "Values in this report" (S5-B10): drawn around the values line; left out, the line stands alone. */
  values?: (line: ReactNode) => ReactNode;
  /** Opens one stored page (S5-B10): with it, each page has its own entry under "Pages". `node` is the entry pressed. */
  onPage?: (pageNo: number, node: unknown) => void;
  /** "Check values": given only when values of this report wait and the reader may check them. */
  onCheck?: () => void;
}

/**
 * DF-3 Report on Android (S5-B9, S5-B10): the header, "Added by", labels, pages with one entry each, and the values. No "Open file": the page entries are the way to the pages. No edit.
 */
export function ReportScreen(p: ReportScreenProps) {
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const status = p.status ?? 'idle';
  const header = <BackButton testID="report-back" onPress={p.onBack} />;
  if (status === 'loading') return <Screen header={header}><LoadingRows testID="report-loading" words={t('reports.report.loading')}><Body testID="report-loading" live>{t('reports.report.loading')}</Body></LoadingRows></Screen>;
  if (status === 'gone') return <Screen header={header}><View accessibilityRole="alert"><Body testID="report-gone">{t('reports.report.gone')}</Body></View></Screen>;
  if (status === 'error' || status === 'offline') {
    return (
      <Screen header={header}>
        {sc.look ? <LoadState offline={status === 'offline'} testID={status === 'offline' ? 'report-offline' : 'report-error'} retryTestID="report-retry" onRetry={p.onRetry} /> : <>
        {status === 'error'
          ? <View testID="report-error" accessibilityRole="alert"><Body>{t('common.loadFailed')}</Body></View>
          : <View testID="report-offline" accessibilityLiveRegion="polite"><IconLine icon={CLOUD} style={[sc.body, { color: c.onSurface, fontWeight: '700' }]}>{t('family.needsConnection')}</IconLine></View>}
        <Button kind="primary" testID="report-retry" label={t('common.tryAgain')} onPress={p.onRetry} />
        </>}
      </Screen>
    );
  }
  const r = p.report;
  const type = t(REPORT_TYPE_WORD_KEY[r.type as keyof typeof REPORT_TYPE_WORD_KEY] ?? REPORT_TYPE_WORD_KEY.other);
  const date = r.documentDate ? formatDate(r.documentDate) : null;
  const who = r.adder.kind === 'member' ? r.adder.name : r.adder.kind === 'you' ? t('reports.addedBy.you') : t('reports.addedBy.former');
  const title = <Title testID="report-title">{date ? t('reports.report.title', { type, date }) : t('reports.report.titleUndated', { type })}</Title>;
  // STORY-057 AC5: a file of a version this build cannot read. The report's own title stays; the message, with its own Back, takes the report's place.
  if (r.updateApp) return <Screen>{title}<DocumentUpdateApp onBack={p.onBack} /><DisclaimerFooter mode={sc.calm ? 'calm' : 'standard'} /></Screen>;
  const words: Record<ValuesPartKey, (count: number) => string> = {
    noneReadPdf: () => t('reports.report.valuesNonePdf'),
    notRead: () => t('reports.report.valuesNotRead'),
    read: (count) => t('reports.report.valuesRead', { count }),
    inTrends: (count) => t('reports.report.valuesAll', { count }),
    waiting: (count) => t('upload.values.waiting', { count }),
    notDrawn: (count) => t('reports.report.valuesNotDrawn', { count }),
    noDate: () => t('upload.values.noDate'),
  };
  // the look leaves out what the page shows by itself: that values are in Trends, and that some wait (the button, and "To check" on the rows). What nothing else says stays.
  const said = valuesParts(r.values, { isPdf: !r.photo, dated: !!r.documentDate }).filter((x) => !sc.look || !['read', 'inTrends', 'waiting'].includes(x.key));
  const lineText = said.map((x) => words[x.key](x.n)).join(' ');
  const askName = contactName(process.env.EXPO_PUBLIC_PRIVACY_CONTACT_NAME);
  const ask = !r.mayChange ? null : askName ? t('changes.reportRemoveAskNamed', { name: askName }) : t('changes.reportRemoveAsk');
  // "Check values" stands directly under the line, above the list, however long the list is (DF-3 region 3)
  const valuesLineEl = (
    <>
      <View style={{ flexDirection: 'row', gap: space[2], padding: space[3], borderRadius: 12, backgroundColor: c.surfaceContainer, marginBottom: space[4] }}>
        <Text importantForAccessibility="no" accessibilityElementsHidden style={[sc.body, { color: c.onSurface }]}>{INFO}</Text>
        <Text testID="report-values-line" style={[sc.body, { flex: 1, color: c.onSurface }]}>{lineText}</Text>
      </View>
      {p.onCheck && !r.inTrash ? <Button kind="primary" testID="report-check" label={t('reports.report.checkValues')} onPress={p.onCheck} /> : null}
    </>
  );
  // a report in Trash opens no page
  const entries = !!p.onPage && !r.inTrash && r.pages !== null && r.pages > 0;
  if (sc.look) {
    const quiet = { ...sc.body, color: c.ink2 };
    const note = { ...sc.small, color: c.ink2, marginTop: space[1] };
    const line = (
      <>
        {lineText === '' ? null : <Text testID="report-values-line" style={note}>{lineText}</Text>}
        {p.onCheck && !r.inTrash ? <Button kind="outlined" between testID="report-check" label={r.values.waiting > 0 ? t('look.phone.toCheck', { count: r.values.waiting }) : t('reports.report.checkValues')} onPress={p.onCheck} />
          // who may not check is still told that something waits
          : r.values.waiting > 0 ? <Text testID="report-values-waiting" style={{ ...sc.body, color: c.ink, marginTop: space[4] }}>{t('look.phone.toCheck', { count: r.values.waiting })}</Text> : null}
      </>
    );
    return (
      <Screen header={<BackButton testID="report-back" onPress={p.onBack} page={r.personName} />}>
        <Title testID="report-title">{type}</Title>
        <Text testID="report-date" style={{ ...sc.body, color: c.ink }}>{date ?? t('reports.report.dateNone')}</Text>
        {/* the names say what they are; TalkBack hears the labels (STORY-122) */}
        {r.lab ? <Text testID="report-lab" accessibilityLabel={t('reports.report.lab', { name: r.lab })} style={quiet}>{r.lab}</Text> : null}
        {r.doctor ? <Text testID="report-doctor" accessibilityLabel={t('reports.report.doctor', { name: r.doctor })} style={quiet}>{r.doctor}</Text> : null}
        {r.labels.includes('not_optimised') ? <><Text testID="report-chip-not-optimised" style={{ ...note, color: c.ink }}>{t('reports.report.notOptimised')}</Text><Text testID="report-not-optimised-line" style={note}>{t('reports.report.notOptimisedLine')}</Text></> : null}
        {r.handwritten ? <Text testID="report-chip-handwritten" style={{ ...note, color: c.ink }}>{t('reports.report.handwritten')}</Text> : null}
        <Text testID="report-added-by" style={note}>{t('reports.addedBy.line', { who, date: formatDate(r.addedOn) })}</Text>
        {r.inTrash ? <Banner testID="report-in-trash">{t('reports.report.inTrash', { count: r.inTrash.daysLeft })}</Banner> : null}
        {entries ? <PageEntries pages={r.pages!} onPage={p.onPage!} /> : null}
        {r.removedPages > 0 ? <Text testID="report-removed-pages" style={note}>{t('reports.report.removed', { count: r.removedPages })}</Text> : null}
        {p.values ? p.values(line) : line}
        {ask ? <Text testID="report-remove-ask" style={{ ...quiet, marginTop: sc.gap.section }}>{ask}</Text> : null}
        <DisclaimerFooter mode="standard" />
      </Screen>
    );
  }
  const small = { fontSize: sc.body.fontSize - 2, lineHeight: sc.body.lineHeight - 2, color: c.onSurfaceVariant, marginBottom: space[2] };
  return (
    <Screen header={header}>
      {title}
      {/* "Example Lab, Dr Example": the names say what they are; TalkBack hears the labels */}
      {r.lab || r.doctor ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: space[2] }}>
          {r.lab ? <Body tight testID="report-lab" spoken={t('reports.report.lab', { name: r.lab })}>{r.doctor ? `${r.lab}, ` : r.lab}</Body> : null}
          {r.doctor ? <Body tight testID="report-doctor" spoken={t('reports.report.doctor', { name: r.doctor })}>{r.doctor}</Body> : null}
        </View>
      ) : null}
      <Body testID="report-person">{t('reports.person', { name: r.personName })}</Body>
      {/* STORY-122: the title says the type and the date; only a missing date is said again */}
      {date ? null : <Body testID="report-date">{t('reports.report.dateNone')}</Body>}
      {r.labels.includes('not_optimised') ? <Pill icon={'\u2022'} testID="report-chip-not-optimised">{t('reports.report.notOptimised')}</Pill> : null}
      {r.labels.includes('not_optimised') ? <Body testID="report-not-optimised-line" muted>{t('reports.report.notOptimisedLine')}</Body> : null}
      {r.handwritten ? <Pill icon={'\u270E'} testID="report-chip-handwritten">{t('reports.report.handwritten')}</Pill> : null}
      <Text testID="report-added-by" style={small}>{t('reports.addedBy.line', { who, date: formatDate(r.addedOn) })}</Text>
      {entries ? <Text testID="report-pages-title" accessibilityRole="header" style={[sc.heading, { color: c.onSurface }]}>{t('reports.pages.title')}</Text> : null}
      {entries ? <PageEntries pages={r.pages!} onPage={p.onPage!} /> : null}
      {r.removedPages > 0 ? <Body testID="report-removed-pages">{t('reports.report.removed', { count: r.removedPages })}</Body> : null}
      {p.values ? p.values(valuesLineEl) : valuesLineEl}
      {r.inTrash ? <IconLine icon={CROSS} testID="report-in-trash" style={[sc.body, { color: c.onSurface }]}>{t('reports.report.inTrash', { count: r.inTrash.daysLeft })}</IconLine> : null}
      {ask ? (
        <View style={{ flexDirection: 'row', gap: space[2], marginBottom: space[4] }}>
          <Text importantForAccessibility="no" accessibilityElementsHidden style={[sc.body, { color: c.onSurface }]}>{INFO}</Text>
          <Text testID="report-remove-ask" style={[sc.body, { flex: 1, color: c.onSurface }]}>{ask}</Text>
        </View>
      ) : null}
      <DisclaimerFooter mode={sc.calm ? 'calm' : 'standard'} />
    </Screen>
  );
}
