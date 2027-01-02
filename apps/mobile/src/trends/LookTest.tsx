// STORY-132 AC6: one test on its own page (docs/design/look/components.md sections 2, 4, 9): the value in the largest size, its status, range and date, the chart, and every other result under it, newest first. A press on a result,
// in the chart or in the list, opens its details (the lab, what the report printed, "See on report", "Correct"). More than one test in a chart keeps the other chart (TrendChart).
import { useCallback, useEffect, useRef, type ReactNode } from 'react';
import { AccessibilityInfo, findNodeHandle, Pressable, useWindowDimensions, View, type ViewStyle } from 'react-native';
import { useTranslation } from 'react-i18next';
import { cardForRow, chartNotes, dayMonthYear, grouped, isSigned, keepSign, latestOf, lookChart, ownRange, pointSentence, resultsOf, seriesName, signedSentence, unitWords, unreadWords, type ChartRow, type LookChartPoint, type PointInfo, type Result, type Series } from '@fhr/core';
import { size, space, typeLook } from '@fhr/ui';
import { Body, useColors, useScale } from '../kit.tsx';
import { partsWords, rangeWords, useStacked, useSide } from '../look.ts';
import { asText } from '../regular-sizes.tsx';
import { RangeStatus, StatusChip } from '../RangeStatus.tsx';
import { SeeLink } from '../SeeLink.tsx';
import { Text } from '../text.tsx';
import { focusNode } from '../upload/focus.ts';
import { isCorrected, isTyped } from '../corrections/marked.ts';
import { LookChartView } from './LookChartView.tsx';
import { usePointWords } from './words.ts';

export interface LookTestProps {
  series: Series; info: ReadonlyMap<string, PointInfo>; rows: ReadonlyMap<string, ChartRow>;
  /** One result, or all the results of a day that was pressed in the chart (STORY-026 AC-4). */
  onOpen: (...ids: string[]) => void;
  /** To the page of the report a result was read from, its row framed. */
  onSee?: (id: string, node: unknown) => void;
  /** Under the list: "Add a test". */
  actions?: ReactNode;
  /** Where TalkBack goes back to when the sheet of a correction closes; each new `seq` moves it. */
  returnFocus?: { id: string; seq: number } | null;
}

export function LookTest(p: LookTestProps) {
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const words = usePointWords();
  const stacked = useStacked();
  const { width: windowWidth, fontScale } = useWindowDimensions();
  const side = useSide();
  const s = p.series;
  // newest first; at the top the one that is the newest everywhere else (of one day a High or Low first)
  const top = latestOf(s);
  const results = [top, ...[...resultsOf(s)].reverse().filter((r) => r.id !== top.id)];
  const newest = results[0];
  const valueOf = (r: Result): string => (isSigned(r) ? r.text : grouped(p.info.get(r.id)?.valueText ?? String(r.value)));
  const sentence = (r: Result): string => [said(r), isTyped(r) ? t('checkAll.typed') : ''].filter(Boolean).join(' ');
  const said = (r: Result): string => (isSigned(r) ? signedSentence(r, { unitWords: unitWords(r.unit), words }) : pointSentence(r, { valueText: p.info.get(r.id)?.valueText ?? String(r.value), unitWords: unitWords(r.unit), words }));
  const row = newest ? p.rows.get(newest.id) : undefined;
  const card = row ? cardForRow(row) : null;
  // what the report printed where its range decides nothing; of a converted value the words are still the report's
  const range = !card ? null : card.unread ? keepSign(t('trends.details.range', { range: unreadWords(card.unread, t('trends.words.asPrinted')) })) : rangeWords(t, card);
  /** The range of an older result, where its report printed another one than the latest (clinical decision of 2 January 2027). */
  const ownWords = (r: Result): string | null => {
    const mine = p.rows.get(r.id);
    const own = mine && row ? ownRange(mine, row) : null;
    if (!own) return null;
    if (own.parts === null) return r.status === 'no_range' ? null : t('status.noRange'); // without a status of its own the row says so already
    return keepSign([partsWords(t, own.parts), own.unit, own.asPrinted ? t('trends.words.asPrinted') : null].filter(Boolean).join(' '));
  };
  /** What the report printed, where the app shows the number in another unit: read without it, a converted number can be taken for the paper's. */
  const reportedAs = (r: Result): string | null => { const x = isSigned(r) ? null : p.info.get(r.id)?.reported; return x ? keepSign(t('trends.details.reported', { value: x.text, unit: x.unit })) : null; };
  const hasNote = (r: Result): boolean => reportedAs(r) !== null || ownWords(r) !== null;
  const spokenRow = (r: Result): string => [sentence(r), reportedAs(r), ownWords(r) === t('status.noRange') ? ownWords(r) : null].filter(Boolean).join(', ');
  const text = typeLook.quiet.size * Math.min(fontScale || 1, 1.6);
  const width = windowWidth - 2 * side;
  const chart = s.points.length > 0 ? lookChart(s.points, { width, height: Math.round(220 + 2 * text), text }) : null;
  const notes = chartNotes([s]);
  // one button for a day: results of the same day stand on one line, so a button for each would cover the others (STORY-026 AC-4). A day with one result is drawn last, over a tall one beside it.
  const days = new Map<string, LookChartPoint[]>();
  for (const q of chart?.points ?? []) days.set(q.point.date, [...(days.get(q.point.date) ?? []), q]);
  const presses = [...days.entries()].sort((a, b) => b[1].length - a[1].length);
  const nodes = useRef(new Map<string, unknown>());
  const keep = useCallback((id: string) => (node: unknown) => { if (node) nodes.current.set(id, node); else nodes.current.delete(id); }, []);
  const { returnFocus } = p;
  useEffect(() => {
    if (!returnFocus) return;
    const timer = setTimeout(() => focusNode({ handleOf: (n) => findNodeHandle(n as never) ?? null, setFocus: (h) => AccessibilityInfo.setAccessibilityFocus(h) }, nodes.current.get(returnFocus.id) ?? null), 0);
    return () => clearTimeout(timer);
  }, [returnFocus]);
  if (!newest) return null;
  const status = (r: Result, id: string) => <RangeStatus large none={!isSigned(r) && !!r.unread} hollow={!r.verified} state={r.status} testId={id} sourceDeleted={r.sourceDeleted} />;
  const marks = (r: Result, id: string) => (
    <>
      {r.verified ? null : <StatusChip large kind="unverified" testId={id} />}
      {(isSigned(r) ? r.corrected : isCorrected(r)) ? <StatusChip large kind="corrected" testId={`${id}-corrected`} /> : null}
      {isTyped(r) ? <StatusChip large kind="typed" testId={id} /> : null}
    </>
  );
  const quiet = { ...sc.body, color: c.ink2 } as const;
  const test = seriesName(s);
  const date = (r: Result, id: string, box?: ViewStyle) => <SeeLink testID={id} style={quiet} box={box} spoken={t('reports.values.seeName', { test, date: dayMonthYear(r.date) })} onPress={p.onSee && !r.sourceDeleted ? (node) => p.onSee?.(r.id, node) : undefined}>{dayMonthYear(r.date)}</SeeLink>;
  const hit = size.target;
  const anyNote = results.slice(1).some(hasNote);
  return (
    <View testID="trend-chart-1">
      <View style={stacked ? null : { flexDirection: 'row', alignItems: 'flex-end', columnGap: space[3] }}>
      <View style={stacked ? null : { flexGrow: 1, flexShrink: 1 }}>
      <Pressable ref={keep(newest.id) as never} testID="trend-latest" accessibilityRole="button" accessibilityLabel={spokenRow(newest)} onPress={() => p.onOpen(newest.id)}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: space[2] }}>
          <Text testID="trend-latest-value" style={{ ...asText(typeLook.hero), color: c.ink, fontVariant: ['tabular-nums'] }}>{valueOf(newest)}</Text>
          <Text style={quiet}>{newest.unit}</Text>
        </View>
        <View style={{ flexDirection: stacked ? 'column' : 'row', flexWrap: 'wrap', alignItems: stacked ? 'flex-start' : 'center', columnGap: space[4], rowGap: space[1], marginTop: space[3] }}>
          {status(newest, 'trend-latest-status')}
          {marks(newest, 'trend-latest-status')}
          {range !== null ? <Text testID="trend-latest-range" style={quiet}>{range}</Text> : null}
        </View>
        {reportedAs(newest) === null ? null : <Text testID="trend-latest-reported" style={{ ...sc.small, color: c.ink2, marginTop: space[1] }}>{reportedAs(newest)}</Text>}
      </Pressable>
      </View>
      {/* its own stop, beside the value's: the way to the paper */}
      {date(newest, 'trend-latest-date', stacked ? undefined : { marginBottom: -14 })}
      </View>
      {chart ? (
        <View style={{ height: chart.height, marginTop: space[6], marginBottom: space[5] }}>
          <LookChartView chart={chart} text={text} />
          {presses.map(([date, qs]) => {
            const ys = qs.map((q) => q.y);
            const one = qs.length === 1;
            return (
              <Pressable
                key={date} testID={one ? `trend-point-${qs[0]!.id}` : `trend-stack-1-${date}`} accessibilityRole="button" accessibilityLabel={qs.map((q) => sentence(q.point)).join('. ')} onPress={() => p.onOpen(...qs.map((q) => q.id))}
                style={{ position: 'absolute', left: qs[0]!.x - hit / 2, top: Math.min(...ys) - hit / 2, width: hit, height: Math.max(...ys) - Math.min(...ys) + hit }}
              />
            );
          })}
        </View>
      ) : <Body testID="trend-nochart-1">{t('trends.notDrawn.all')}</Body>}
      {notes.notDrawn ? <Body testID="trend-notdrawn-1" muted>{t('trends.table.notDrawn')}</Body> : null}
      <View testID="trend-table-1" accessibilityRole="list">
        {results.slice(1).map((r) => {
          const note = hasNote(r);
          return (
          // a line under one row gives every row its room, so they keep one height
          <View key={r.id} style={stacked || !anyNote ? null : { minHeight: size.target + typeLook.quiet.lineHeight }}>
          <View style={stacked ? { paddingVertical: space[1] } : { flexDirection: 'row', alignItems: 'center' }}>
          {date(r, `trend-row-date-${r.id}`, stacked ? undefined : { flexShrink: 0, paddingRight: space[3] })}
          <Pressable ref={keep(r.id) as never} testID={`trend-row-${r.id}`} accessibilityRole="button" accessibilityLabel={spokenRow(r)} onPress={() => p.onOpen(r.id)} style={{ minHeight: size.target, flexGrow: 1, flexShrink: 1, flexDirection: stacked ? 'column' : 'row', justifyContent: stacked ? 'flex-start' : 'flex-end', alignItems: stacked ? 'flex-start' : 'center', paddingVertical: stacked ? 0 : space[1] }}>
            <Text style={{ ...sc.label, color: c.ink, fontWeight: '500', minWidth: 72, textAlign: stacked ? 'left' : 'right', marginRight: stacked ? 0 : space[6], fontVariant: ['tabular-nums'] }}>{valueOf(r)}</Text>
            <View style={{ width: stacked ? undefined : 112 }}>{status(r, `trend-table-status-${r.id}`)}{marks(r, `trend-table-status-${r.id}`)}</View>
          </Pressable>
          </View>
          {/* under the date. TalkBack skips it: the sentence of the row says every range of its own report */}
          {note ? (
            <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space[3], marginTop: stacked ? 0 : -space[2], marginBottom: space[2] }}>
              {reportedAs(r) === null ? null : <Text testID={`trend-row-reported-${r.id}`} style={{ ...sc.small, color: c.ink2 }}>{reportedAs(r)}</Text>}
              {ownWords(r) === null ? null : <Text testID={`trend-row-range-${r.id}`} importantForAccessibility="no" style={{ ...sc.small, color: c.ink3 }}>{ownWords(r)}</Text>}
            </View>
          ) : null}
          </View>
          );
        })}
      </View>
      {p.actions ? <View style={{ marginTop: space[4] }}>{p.actions}</View> : null}
    </View>
  );
}
