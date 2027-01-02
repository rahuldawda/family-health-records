import { Pressable, useWindowDimensions, View } from 'react-native';
import { Text, TextInput } from '../text.tsx';
import { useTranslation } from 'react-i18next';
import { keepSign, cardForRow, dayMonthYear, isSigned, rangeLine, rowsById, grouped, lookChart, PRESETS, presetsWithResults, signedOf, spokenSigned, testGroups, unitWords, type ChartRow, type PresetKey, type Series, type TestEntry } from '@fhr/core';
import { size, space } from '@fhr/ui';
import { EndArrow } from '../Icon.tsx';
import { AddReportFab } from '../home/AddReportFab.tsx';
import { RangeStatus, StatusChip } from '../RangeStatus.tsx';
import { useTextEnv } from '../summary/SummaryCard.tsx';
import { Body, Button, Group, Heading, NavRow, useColors, useScale } from '../kit.tsx';
import { groupLabel, presetLabel } from './labels.ts';
import { usePointWords } from './words.ts';
import type { RowRef } from './scroll.ts';
import { MarkerName } from '../MarkerName.tsx';
import { ScrollOverField } from '../scroll-over-field.ts';
import { useLook, useStacked } from '../look.ts';
import { stillPress } from '../still-press.ts';
import { LookChartView } from './LookChartView.tsx';
import { asText, useRegular, useRadius } from '../regular-sizes.tsx';
import { fieldBox, fieldLabel } from '../look-forms.ts';
import { CheckLine, EmptyPage } from '../LoadState.tsx';

/** What the host's "Add a report" flow hands a page (the same as the Home entry). */
export interface TrendsAddReport { canAdd: boolean; unavailable?: boolean; onOpen: () => void; focusKey?: number }

export interface WaitingInfo { count: number; by: string | null; canConfirm: boolean; onCheck?: () => void }

export interface TrendsTabProps {
  calm: boolean; series: Series[];
  /** The chart rows behind the series: each test's range words come from its newest one. */
  rows?: ChartRow[];
  query: string; onQuery: (q: string) => void; onOpenTest: (code: string) => void; onOpenPreset: (key: PresetKey) => void; onMore: () => void;
  waiting?: WaitingInfo; emptyKind: 'none' | 'read' | 'not_shown'; addReport?: TrendsAddReport;
  /** Lets the page return to the pressed row or button on Back. */
  rowRef?: RowRef;
  onOpenReports?: () => void;
}

function Row({ e, calm, look, series, row, onOpen, focusRef }: { e: TestEntry; calm: boolean; look: boolean; series: Series | undefined; row: ChartRow | undefined; onOpen: () => void; focusRef: ((node: unknown) => void) | undefined }) {
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const line = { color: c.onSurface, fontSize: sc.body.fontSize, lineHeight: sc.body.lineHeight } as const;
  const dim = { ...line, color: c.onSurfaceVariant } as const;
  const { name } = e; // the dictionary's, or the own name of a test that is not in it
  const word = e.status === 'high' ? t('status.high') : e.status === 'low' ? t('status.low') : e.status === 'in_range' ? t('status.inRange') : e.status === 'unclear' ? t('status.unclear') : t('status.noRange');
  const words = usePointWords();
  const env = useTextEnv();
  const card = row ? cardForRow(row) : null;
  const range = card ? keepSign(rangeLine(card, env) ?? '') || null : null;
  const size = calm ? 'calm' : 'standard';
  // a sign is said in words
  const latestSaid = isSigned(e.latest) ? spokenSigned(e.latestText, words, unitWords(e.unit)) : t('trends.row.latest', { value: e.latestText, unit: e.unit });
  const label = [name, t('trends.row.count', { count: e.count }), latestSaid, ...(e.unread ? [] : [word]), ...(e.latest.sourceDeleted ? [t('status.sourceDeleted')] : []), ...(e.verified ? [] : [t('status.unverified')]), ...(range !== null ? [range] : []), t('trends.row.last', { date: dayMonthYear(e.lastDate) })].join('. ');
  if (look) return <LookRow e={e} series={series} label={label} printed={e.unread ? range : null} onOpen={onOpen} focusRef={focusRef} />;
  return (
    <NavRow testID={`trends-row-${e.code}`} onPress={onOpen} {...(focusRef ? { focusRef } : {})} accessibilityLabel={label}>
      <MarkerName name={name} style={{ ...line, fontWeight: '700' }} />
      <Text testID={`trends-row-latest-${e.code}`} style={[sc.heading, { color: c.onSurface, fontWeight: '700', fontVariant: ['tabular-nums'] }]}>{t('trends.row.latest', { value: e.latestText, unit: e.unit })}</Text>
      {e.verified
        ? <RangeStatus none={!!e.unread} state={e.status} size={size} testId={`trends-row-status-${e.code}`} sourceDeleted={e.latest.sourceDeleted} />
        : <View testID={`trends-row-status-${e.code}`} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}><RangeStatus none={!!e.unread} hollow state={e.status} size={size} testId={`trends-row-pill-${e.code}`} sourceDeleted={e.latest.sourceDeleted} /><StatusChip kind="unverified" size={size} testId={`trends-row-${e.code}`} /></View>}
      {range !== null ? <Text testID={`trends-row-range-${e.code}`} style={line}>{range}</Text> : null}
      <Text testID={`trends-row-last-${e.code}`} style={dim}>{dayMonthYear(e.lastDate)}</Text>
    </NavRow>
  );
}

/** A test in the look: its name, status and date, a small chart of its results, and the newest value (docs/design/look/components.md section 9). TalkBack reads the same sentence as before. */
function LookRow({ e, series, label, printed, onOpen, focusRef }: { e: TestEntry; series: Series | undefined; label: string; /** What the report printed where its range decides nothing: it stands in place of a status. */ printed: string | null; onOpen: () => void; focusRef: ((node: unknown) => void) | undefined }) {
  const c = useColors();
  const sc = useScale();
  const stacked = useStacked();
  const { width } = useWindowDimensions();
  // one result is no trend: its room stays empty, so the numbers keep their column
  const wide = width < 390 ? 76 : 100;
  const chart = series && series.points.length > 1 ? lookChart(series.points, { width: wide, height: 28, text: 0, years: false }) : null;
  const quiet = { ...sc.small, color: c.ink3 } as const;
  return (
    <Pressable testID={`trends-row-${e.code}`} ref={focusRef} accessibilityRole="button" accessibilityLabel={label} {...stillPress(onOpen)} style={{ minHeight: 60, paddingVertical: space[2], flexDirection: stacked ? 'column' : 'row', alignItems: stacked ? 'flex-start' : 'center', columnGap: space[3], rowGap: space[1] }}>
      <View style={{ flexGrow: stacked ? 0 : 1, flexShrink: 1 }}>
        <MarkerName name={e.name} style={{ ...sc.body, color: c.ink }} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space[2] }}>
          {e.verified
            ? <RangeStatus none={!!e.unread} state={e.status} testId={`trends-row-status-${e.code}`} sourceDeleted={e.latest.sourceDeleted} />
            : <View testID={`trends-row-status-${e.code}`} style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space[2] }}><RangeStatus none={!!e.unread} hollow state={e.status} testId={`trends-row-pill-${e.code}`} sourceDeleted={e.latest.sourceDeleted} /><StatusChip kind="unverified" testId={`trends-row-status-${e.code}`} /></View>}
          {printed === null ? null : <Text testID={`trends-row-range-${e.code}`} style={quiet}>{printed}</Text>}
          <Text testID={`trends-row-last-${e.code}`} style={quiet}>{dayMonthYear(e.lastDate)}</Text>
        </View>
      </View>
      {chart ? <LookChartView chart={chart} text={0} small /> : stacked ? null : <View style={{ width: wide }} />}
      <View style={stacked ? { flexDirection: 'row', alignItems: 'baseline', gap: space[2] } : { minWidth: 64, alignItems: 'flex-end' }}>
        <Text testID={`trends-row-latest-${e.code}`} style={{ ...sc.body, color: c.ink, fontVariant: ['tabular-nums'] }}>{grouped(e.latestText)}</Text>
        <Text style={quiet}>{e.unit}</Text>
      </View>
    </Pressable>
  );
}

/** The heading of a group that has a chart of its own: a button as high as any, with the small arrow right after its words. 32 above the words and 8 below, as every heading. */
function GroupHead({ preset, words, testID, onPress, nodeRef }: { preset: PresetKey; words: string; testID: string; onPress: (key: PresetKey) => void; nodeRef?: (node: unknown) => void }) {
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const air = (size.target - sc.heading.lineHeight) / 2;
  return (
    <Pressable ref={nodeRef} testID={`trends-preset-${preset}`} accessibilityRole="button" accessibilityLabel={words} accessibilityHint={t('trends.presets')} {...stillPress(() => onPress(preset))} style={{ minHeight: size.target, marginTop: sc.gap.section - air, marginBottom: space[2] - air, flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start' }}>
      <Text testID={testID} style={{ ...sc.heading, color: c.ink, fontWeight: '500', flexShrink: 1 }}>{words}</Text>
      <EndArrow gap={0} />
    </Pressable>
  );
}

/** The grouped list of tests with results. */
export function TestList({ series, rows = [], query, calm, onOpenTest, onOpenPreset, rowRef }: { series: Series[]; rows?: ChartRow[]; query: string; calm: boolean; onOpenTest: (code: string) => void; /** The look: the heading of a group opens the chart of its tests. */ onOpenPreset?: (key: PresetKey) => void; rowRef?: RowRef }) {
  const { t } = useTranslation();
  const sc = useScale();
  const c = useColors();
  const look = useLook() && !calm;
  const byId = rowsById(rows);
  const groups = testGroups(series, query);
  // a heading leads to a chart when at least two of its tests are drawn there together
  const charted = onOpenPreset && look ? presetsWithResults(series, true).filter((k) => testGroups(series, '').find((g) => g.key === k)!.tests.filter((e) => PRESETS[k].includes(e.code)).length > 1) : [];
  if (groups.length === 0) return <Text testID="trends-no-match" style={{ color: c.onSurface, fontSize: sc.body.fontSize, lineHeight: sc.body.lineHeight }}>{t('trends.noMatch')}</Text>;
  return (
    <View testID="trends-list" accessibilityLabel={t('trends.tests')}>
      {groups.map((g) => (
        <View key={g.key}>
          {charted.find((k) => k === g.key)
            ? <GroupHead preset={charted.find((k) => k === g.key)!} testID={`trends-group-${g.key}`} words={groupLabel(t, g.key)} onPress={onOpenPreset!} nodeRef={rowRef?.(`trends-preset-${g.key}`)} />
            : <Heading testID={`trends-group-${g.key}`}>{groupLabel(t, g.key)}</Heading>}
          <Group tight={look}>{g.tests.map((e) => <Row key={e.code} e={e} calm={calm} look={look} series={series.find((s) => s.markerCode === e.code)} row={byId.get(e.latest.id)} onOpen={() => onOpenTest(e.code)} focusRef={rowRef?.(`trends-row-${e.code}`)} />)}</Group>
        </View>
      ))}
    </View>
  );
}

/** TR-1 content below the title: presets, the list (Standard), the waiting and empty states. Search arrives with S5-B9's shared search field. */
export function TrendsTab(p: TrendsTabProps) {
  const radius = useRadius();
  const { t } = useTranslation();
  const inLook = useLook();
  const c = useColors();
  const reg = useRegular(p.calm);
  const hasResults = p.series.some((s) => s.points.length > 0 || signedOf(s).length > 0);
  const presets = presetsWithResults(p.series, p.calm);
  const waitingPanel = p.waiting && p.waiting.count > 0 ? inLook && !p.calm ? (
    <View testID="trends-waiting" accessibilityLiveRegion="polite">
      {p.waiting.canConfirm && p.waiting.onCheck ? <CheckLine count={p.waiting.count} testID="trends-waiting-check" onPress={p.waiting.onCheck} /> : <Body>{t('trends.waiting', { count: p.waiting.count })}</Body>}
      {!p.waiting.canConfirm && p.waiting.by ? <Body testID="trends-waiting-by">{t('trends.waitingBy', { name: p.waiting.by })}</Body> : null}
    </View>
  ) : (
    <View testID="trends-waiting" accessibilityLiveRegion="polite" style={{ backgroundColor: c.surfaceContainer, borderRadius: radius.md, padding: space[3], marginVertical: space[3] }}>
      <Body>{t('trends.waiting', { count: p.waiting.count })}</Body>
      {p.waiting.canConfirm && p.waiting.onCheck ? <Button kind="primary" label={t('trends.check', { count: p.waiting.count })} testID="trends-waiting-check" onPress={p.waiting.onCheck} /> : null}
      {!p.waiting.canConfirm && p.waiting.by ? <Body testID="trends-waiting-by">{t('trends.waitingBy', { name: p.waiting.by })}</Body> : null}
    </View>
  ) : null;
  if (!hasResults) {
    return (
      <>
        {waitingPanel}
        {!waitingPanel && p.emptyKind === 'not_shown' ? <><Body testID="trends-empty-read">{t('summary.notShown')}</Body>{p.onOpenReports ? <Button kind="outlined" label={t('summary.openReports')} testID="trends-open-reports" onPress={p.onOpenReports} /> : null}</> : null}
        {!waitingPanel && p.emptyKind === 'read' ? <Body testID="trends-empty-read">{t('trends.emptyRead')}</Body> : null}
        {!waitingPanel && p.emptyKind === 'none' ? (
          <EmptyPage on={inLook && !p.calm} testID="trends-empty" title={t('calm.tab.noReports')} calm={<Body testID="trends-empty">{t('calm.tab.noReports')}</Body>} button>
            {p.addReport?.canAdd || p.addReport?.unavailable ? <View testID="trends-empty-add"><AddReportFab canAdd={p.addReport.canAdd} unavailable={p.addReport.unavailable} onOpen={p.addReport.onOpen} focusKey={p.addReport.focusKey} look={p.calm ? 'calm' : 'standard'} /></View> : null}
          </EmptyPage>
        ) : null}
      </>
    );
  }
  // the look has no row of buttons: each group's heading opens its chart
  const presetCards = presets.length > 0 && !(inLook && !p.calm) ? (
    <View testID="trends-presets" accessibilityLabel={t('trends.presets')} style={{ gap: space[3], marginVertical: space[3] }}>
      {presets.map((k) => <Button key={k} kind="outlined" label={presetLabel(t, k)} testID={`trends-preset-${k}`} onPress={() => p.onOpenPreset(k)} focusRef={p.rowRef?.(`trends-preset-${k}`)} />)}
    </View>
  ) : null;
  const more = p.waiting && p.waiting.count > 0 ? <View style={inLook && !p.calm ? { marginTop: space[5] } : null}><Body testID="trends-waiting-more" live>{t('trends.waitingMore', { count: p.waiting.count })}</Body></View> : null;
  if (p.calm) {
    return (<>{presetCards}<Button kind="outlined" label={t('trends.more')} testID="trends-more" onPress={p.onMore} focusRef={p.rowRef?.('trends-more')} />{more}</>);
  }
  const body = { color: c.onSurface, ...asText(reg.close.body) } as const;
  return (
    <>
      {presetCards}
      <Text style={inLook ? { ...fieldLabel(c), marginTop: space[2] } : { ...body, marginTop: space[3] }}>{t('trends.search')}</Text>
      <ScrollOverField>
        <TextInput testID="trends-search" accessibilityLabel={t('trends.search')} value={p.query} onChangeText={p.onQuery} autoCorrect={false} style={{ ...body, minHeight: reg.main, borderWidth: 2, borderColor: c.outline, borderRadius: radius.md, paddingHorizontal: space[3], marginBottom: space[2], ...(inLook ? fieldBox(c) : null) }} />
      </ScrollOverField>
      <TestList series={p.series} rows={p.rows} query={p.query} calm={false} onOpenTest={p.onOpenTest} onOpenPreset={p.onOpenPreset} rowRef={p.rowRef} />
      {more}
    </>
  );
}
