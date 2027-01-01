import { Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { keepSign, cardForRow, dayMonthYear, isSigned, lineRowOf, markerName, rangeLine, rowsById, presetsWithResults, signedOf, spokenSigned, testGroups, unitWords, type ChartRow, type PresetKey, type Series, type TestEntry } from '@fhr/core';
import { radius, space } from '@fhr/ui';
import { AddReportFab } from '../home/AddReportFab.tsx';
import { RangeLine } from '../RangeLine.tsx';
import { RangeStatus, StatusChip } from '../RangeStatus.tsx';
import { useTextEnv } from '../summary/SummaryCard.tsx';
import { Body, Button, Group, Heading, NavRow, useColors, useScale } from '../kit.tsx';
import { groupLabel, presetLabel } from './labels.ts';
import { usePointWords } from './words.ts';
import type { RowRef } from './scroll.ts';
import { MarkerName } from '../MarkerName.tsx';
import { ScrollOverField } from '../scroll-over-field.ts';
import { asText, useRegular } from '../regular-sizes.tsx';

/** What the host's "Add a report" flow hands a page (the same as the Home entry). */
export interface TrendsAddReport { canAdd: boolean; unavailable?: boolean; onOpen: () => void; focusKey?: number }

export interface WaitingInfo { count: number; by: string | null; canConfirm: boolean; onCheck?: () => void }

export interface TrendsTabProps {
  calm: boolean; series: Series[];
  /** The chart rows behind the series: each test's range words and line come from its newest one. */
  rows?: ChartRow[];
  query: string; onQuery: (q: string) => void; onOpenTest: (code: string) => void; onOpenPreset: (key: PresetKey) => void; onMore: () => void;
  waiting?: WaitingInfo; emptyKind: 'none' | 'read' | 'not_shown'; addReport?: TrendsAddReport;
  /** Lets the page return to the pressed row or button on Back. */
  rowRef?: RowRef;
}

function Row({ e, calm, row, onOpen, focusRef }: { e: TestEntry; calm: boolean; row: ChartRow | undefined; onOpen: () => void; focusRef: ((node: unknown) => void) | undefined }) {
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const line = { color: c.onSurface, fontSize: sc.body.fontSize, lineHeight: sc.body.lineHeight } as const;
  const dim = { ...line, color: c.onSurfaceVariant } as const;
  const name = markerName(e.code);
  const word = e.status === 'high' ? t('status.high') : e.status === 'low' ? t('status.low') : e.status === 'in_range' ? t('status.inRange') : e.status === 'unclear' ? t('status.unclear') : t('status.noRange');
  const words = usePointWords();
  const env = useTextEnv();
  const card = row ? cardForRow(row) : null;
  const rangeRow = card ? lineRowOf(card) : null;
  const range = card ? keepSign(rangeLine(card, env) ?? '') || null : null;
  const size = calm ? 'calm' : 'standard';
  // a sign is said in words
  const latestSaid = isSigned(e.latest) ? spokenSigned(e.latestText, words, unitWords(e.unit)) : t('trends.row.latest', { value: e.latestText, unit: e.unit });
  return (
    <NavRow
      testID={`trends-row-${e.code}`} onPress={onOpen} {...(focusRef ? { focusRef } : {})}
      accessibilityLabel={[name, t('trends.row.count', { count: e.count }), latestSaid, ...(e.unread ? [] : [word]), ...(e.latest.sourceDeleted ? [t('status.sourceDeleted')] : []), ...(e.verified ? [] : [t('status.unverified')]), ...(range !== null ? [range] : []), t('trends.row.last', { date: dayMonthYear(e.lastDate) })].join('. ')}
    >
      <MarkerName name={name} style={{ ...line, fontWeight: '700' }} />
      <Text testID={`trends-row-latest-${e.code}`} style={[sc.heading, { color: c.onSurface, fontWeight: '700', fontVariant: ['tabular-nums'] }]}>{t('trends.row.latest', { value: e.latestText, unit: e.unit })}</Text>
      {e.verified
        ? <RangeStatus none={!!e.unread} state={e.status} size={size} testId={`trends-row-status-${e.code}`} sourceDeleted={e.latest.sourceDeleted} />
        : <View testID={`trends-row-status-${e.code}`} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}><RangeStatus none={!!e.unread} state={e.status} size={size} testId={`trends-row-pill-${e.code}`} sourceDeleted={e.latest.sourceDeleted} /><StatusChip kind="unverified" size={size} testId={`trends-row-${e.code}`} /></View>}
      {rangeRow ? <RangeLine {...rangeRow} unverified={!e.verified} look={size} testId={`trends-row-rangeline-${e.code}`} /> : null}
      {range !== null ? <Text testID={`trends-row-range-${e.code}`} style={line}>{range}</Text> : null}
      <Text testID={`trends-row-count-${e.code}`} style={dim}>{t('trends.row.count', { count: e.count })}</Text>
      <Text testID={`trends-row-last-${e.code}`} style={dim}>{t('trends.row.last', { date: dayMonthYear(e.lastDate) })}</Text>
    </NavRow>
  );
}

/** The grouped list of tests with results. */
export function TestList({ series, rows = [], query, calm, onOpenTest, rowRef }: { series: Series[]; rows?: ChartRow[]; query: string; calm: boolean; onOpenTest: (code: string) => void; rowRef?: RowRef }) {
  const { t } = useTranslation();
  const sc = useScale();
  const c = useColors();
  const byId = rowsById(rows);
  const groups = testGroups(series, query);
  if (groups.length === 0) return <Text testID="trends-no-match" style={{ color: c.onSurface, fontSize: sc.body.fontSize, lineHeight: sc.body.lineHeight }}>{t('trends.noMatch')}</Text>;
  return (
    <View testID="trends-list" accessibilityLabel={t('trends.tests')}>
      {groups.map((g) => (
        <View key={g.key}>
          <Heading testID={`trends-group-${g.key}`}>{groupLabel(t, g.key)}</Heading>
          <Group>{g.tests.map((e) => <Row key={e.code} e={e} calm={calm} row={byId.get(e.latest.id)} onOpen={() => onOpenTest(e.code)} focusRef={rowRef?.(`trends-row-${e.code}`)} />)}</Group>
        </View>
      ))}
    </View>
  );
}

/** TR-1 content below the title: presets, the list (Standard), the waiting and empty states. Search arrives with S5-B9's shared search field. */
export function TrendsTab(p: TrendsTabProps) {
  const { t } = useTranslation();
  const c = useColors();
  const reg = useRegular(p.calm);
  const hasResults = p.series.some((s) => s.points.length > 0 || signedOf(s).length > 0);
  const presets = presetsWithResults(p.series, p.calm);
  const waitingPanel = p.waiting && p.waiting.count > 0 ? (
    <View testID="trends-waiting" accessibilityLiveRegion="polite" style={{ backgroundColor: c.surfaceContainer, borderRadius: radius.md, padding: space[3], marginVertical: space[3] }}>
      <Body>{t('trends.waiting', { count: p.waiting.count })}</Body>
      {p.waiting.canConfirm && p.waiting.onCheck ? <Button kind="primary" label={t('trends.check')} testID="trends-waiting-check" onPress={p.waiting.onCheck} /> : null}
      {!p.waiting.canConfirm && p.waiting.by ? <Body testID="trends-waiting-by">{t('trends.waitingBy', { name: p.waiting.by })}</Body> : null}
    </View>
  ) : null;
  if (!hasResults) {
    return (
      <>
        {waitingPanel}
        {!waitingPanel && p.emptyKind === 'not_shown' ? <Body testID="trends-empty-read">{t('summary.notShown')}</Body> : null}
        {!waitingPanel && p.emptyKind === 'read' ? <Body testID="trends-empty-read">{t('trends.emptyRead')}</Body> : null}
        {!waitingPanel && p.emptyKind === 'none' ? (
          <>
            <Body testID="trends-empty">{t('calm.tab.noReports')}</Body>
            {p.addReport?.canAdd || p.addReport?.unavailable ? <View testID="trends-empty-add"><AddReportFab canAdd={p.addReport.canAdd} unavailable={p.addReport.unavailable} onOpen={p.addReport.onOpen} focusKey={p.addReport.focusKey} look={p.calm ? 'calm' : 'standard'} /></View> : null}
          </>
        ) : null}
      </>
    );
  }
  const presetCards = presets.length > 0 ? (
    <View testID="trends-presets" accessibilityLabel={t('trends.presets')} style={{ gap: space[3], marginVertical: space[3] }}>
      {presets.map((k) => <Button key={k} kind="outlined" label={presetLabel(t, k)} testID={`trends-preset-${k}`} onPress={() => p.onOpenPreset(k)} focusRef={p.rowRef?.(`trends-preset-${k}`)} />)}
    </View>
  ) : null;
  const more = p.waiting && p.waiting.count > 0 ? <Body testID="trends-waiting-more" live>{t('trends.waitingMore', { count: p.waiting.count })}</Body> : null;
  if (p.calm) {
    return (<>{presetCards}<Button kind="outlined" label={t('trends.more')} testID="trends-more" onPress={p.onMore} focusRef={p.rowRef?.('trends-more')} />{more}</>);
  }
  const body = { color: c.onSurface, ...asText(reg.close.body) } as const;
  return (
    <>
      {presetCards}
      <Text style={{ ...body, marginTop: space[3] }}>{t('trends.search')}</Text>
      <ScrollOverField>
        <TextInput testID="trends-search" accessibilityLabel={t('trends.search')} value={p.query} onChangeText={p.onQuery} autoCorrect={false} style={{ ...body, minHeight: reg.main, borderWidth: 2, borderColor: c.outline, borderRadius: radius.md, paddingHorizontal: space[3], marginBottom: space[2] }} />
      </ScrollOverField>
      <TestList series={p.series} rows={p.rows} query={p.query} calm={false} onOpenTest={p.onOpenTest} rowRef={p.rowRef} />
      {more}
    </>
  );
}
