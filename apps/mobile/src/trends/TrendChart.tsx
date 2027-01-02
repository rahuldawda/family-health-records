import { useEffect, useMemo, useRef, type ComponentRef, type ReactNode } from 'react';
import { findNodeHandle, AccessibilityInfo, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { Text } from '../text.tsx';
import { isCorrected, isTyped } from '../corrections/marked.ts';
import { CorrectButton } from '../corrections/CorrectButton.tsx';
import { focusNode } from '../upload/focus.ts';
import { G, Path, Rect, Svg, Text as SvgText } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import {
  CHART_SIZES, bandLabel, convertedBandLabel, bandSteps, dashArrayOf, dayMonthYear, layoutChart, pointLabel, pointSentence, statusWord, summaryLine, unitWords as unitWordsOf, fitYearSlot,
  chartNotes, keepSign, unreadWords, isSigned, latestOf, resultsOf, signedRange, signedSentence, spokenSigned,
  type Layout, type PlacedPoint, type Point, type Result, type Series,
} from '@fhr/core';
import { newestLineTexts, notDrawnText, space } from '@fhr/ui';
import { useRadius } from '../regular-sizes.tsx';
import { SummaryGlyph } from '../summary/Glyph.tsx';
import { RangeStatus, StatusChip } from '../RangeStatus.tsx';
import { Button, useColors, useScale } from '../kit.tsx';
import { usePointWords } from './words.ts';
import { MarkerName } from '../MarkerName.tsx';

const SERIES_ROLES = ['chartSeries1', 'chartSeries2', 'chartSeries3', 'chartSeries4', 'chartSeries5', 'chartSeries6', 'chartSeries7', 'chartSeries8'] as const;
export const seriesColor = (c: ReturnType<typeof useColors>, i: number): string => c[SERIES_ROLES[i % 8]!];

export const shapeText = (p: Pick<PlacedPoint, 'kind' | 'hollow' | 'badge'>): string => [p.kind, p.hollow ? 'hollow' : 'solid', ...(p.badge ? ['badge'] : [])].join(' ');

/** The path of one marker shape centred on (x, y), `s` wide (the same shapes as the web). */
export function markerPath(kind: PlacedPoint['kind'], x: number, y: number, s: number): string {
  const h = s / 2;
  if (kind === 'triangle-up') return `M${x} ${y - h}L${x + h} ${y + h}L${x - h} ${y + h}Z`;
  if (kind === 'triangle-down') return `M${x} ${y + h}L${x + h} ${y - h}L${x - h} ${y - h}Z`;
  if (kind === 'diamond') return `M${x} ${y - h - 1}L${x + h + 1} ${y}L${x} ${y + h + 1}L${x - h - 1} ${y}Z`;
  return `M${x - h} ${y}a${h} ${h} 0 1 0 ${s} 0a${h} ${h} 0 1 0 ${-s} 0Z`;
}
const LINK_OFF = 'M17 7h-4v1.9h4c1.71 0 3.1 1.39 3.1 3.1 0 1.43-.98 2.63-2.31 2.98l1.46 1.46C20.88 15.61 22 13.95 22 12c0-2.76-2.24-5-5-5zm-1 4h-2.19l2 2H16v-2zM2 4.27l3.11 3.11C3.29 8.12 2 9.91 2 12c0 2.76 2.24 5 5 5h4v-1.9H7c-1.71 0-3.1-1.39-3.1-3.1 0-1.52 1.1-2.79 2.55-3.05L8.73 11H8v2h2.73L13 15.27V17h1.73l4.01 4L20 19.74 3.27 3 2 4.27z';
const dashOf = (i: number): string | undefined => dashArrayOf(i) ?? undefined;

export interface TrendChartProps {
  n: number; personName: string | null; series: Series[];
  names: Record<string, string>; valueTexts: Record<string, string>; unitWords: Record<string, string>;
  selected: string; view: string; scale: string; width: number;
  onSelect: (code: string) => void; onOpen: (ids: string[]) => void; onToggleView: () => void;
  /** After the toggle button (the host's "Add a test"). */
  actions?: ReactNode;
  online?: boolean; onSee?: (pointId: string, node?: unknown) => void;
  /** STORY-114: "Correct" on each row of the list, for a person who may. */
  onCorrect?: (pointId: string) => void;
  /** Where TalkBack focus goes back to when the sheet of a correction closes; each new `seq` moves it. */
  returnFocus?: { id: string; seq: number } | null;
  printed?: Record<string, { text: string; unit: string; approx?: string | null }>;
}

function Swatch({ index }: { index: number }) {
  const c = useColors();
  return (
    <Svg width={28} height={12} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Path d="M1 6H27" stroke={seriesColor(c, index)} strokeWidth={3} strokeDasharray={dashOf(index)} />
    </Svg>
  );
}

function KeyRow({ n }: { n: number }) {
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const word = { color: c.onSurface, fontSize: sc.body.fontSize, lineHeight: sc.body.lineHeight, flex: 1, marginLeft: space[2] } as const;
  const icon = (d: string, hollow = false) => (
    <Svg width={16} height={16} viewBox="0 0 16 16" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Path d={d} fill={hollow ? 'none' : c.onSurface} stroke={c.onSurface} strokeWidth={hollow ? 1.5 : 0} />
    </Svg>
  );
  const rows: Array<[string, string, boolean]> = [
    [t('trends.key.circle'), 'M8 2a6 6 0 1 0 0.01 0Z', false], [t('trends.key.triangleUp'), 'M8 2L14 14L2 14Z', false], [t('trends.key.triangleDown'), 'M8 14L14 2L2 2Z', false],
    [t('trends.key.diamond'), 'M8 1L15 8L8 15L1 8Z', false], [t('trends.key.hollow'), 'M8 2a6 6 0 1 0 0.01 0Z', true],
  ];
  return (
    <View testID={`trend-key-${n}`} accessibilityRole="list" accessibilityLabel={t('trends.key.label')} style={{ marginVertical: space[2] }}>
      {rows.map(([label, d, hollow]) => <View key={label} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 28 }}>{icon(d, hollow)}<Text style={word}>{label}</Text></View>)}
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 28 }}>
        <Svg width={16} height={16} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><Path d={LINK_OFF} fill={c.statusSourceDeleted} /></Svg>
        <Text style={word}>{t('trends.key.deleted')}</Text>
      </View>
    </View>
  );
}

function bandText(pt: Point, w: ReturnType<typeof usePointWords>): string {
  const b = pt.band;
  if (!b) return '';
  if (b.low !== null && b.high !== null) return `${b.low} ${w.to} ${b.high}`;
  if (b.high !== null) return `${w.under} ${b.high}`;
  return b.low !== null ? `${w.over} ${b.low}` : '';
}

/** A line-end name that larger text makes wider than the plot would be cut at its left; the legend under the chart names the line, so it is left out. At the default size every name is drawn. */
const endLabelFits = (name: string, textPx: number, basePx: number, plotWidth: number): boolean => textPx <= basePx || name.length * textPx * 0.6 + 20 <= plotWidth;

/** A line about results the chart does not draw: the info icon and plain body text. `spoken` is what TalkBack reads when the line holds a sign. */
function Note({ testID, text, spoken, calm }: { testID: string; text: string; spoken?: string; calm: boolean }) {
  const c = useColors();
  const sc = useScale();
  return (
    <View testID={testID} accessible accessibilityLabel={spoken ?? text} style={{ flexDirection: 'row', alignItems: 'flex-start', marginBottom: space[2] }}>
      <View style={{ marginRight: space[2] }}><SummaryGlyph name="info" color={c.onSurface} size={calm ? 32 : 24} testID={`${testID}-icon-info`} /></View>
      <Text importantForAccessibility="no" style={{ flex: 1, color: c.onSurface, fontSize: sc.body.fontSize, lineHeight: sc.body.lineHeight }}>{text}</Text>
      {spoken ? <Text importantForAccessibility="no" accessibilityElementsHidden style={{ position: 'absolute', width: 1, height: 1, opacity: 0, fontSize: 1 }}>{spoken}</Text> : null}
    </View>
  );
}

/** One chart of a trend on Android: react-native-svg draws the shapes; every point is a Pressable over it, so TalkBack reads each point's sentence and the touch target is 48 dp (Calm 56). Geometry is core's. */
export function TrendChart(p: TrendChartProps) {
  const radius = useRadius();
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const words = usePointWords();
  const calm = p.scale === 'calm';
  const scaleName: 'standard' | 'calm' = calm ? 'calm' : 'standard';
  const sizes = CHART_SIZES[scaleName];
  // react-native-svg text does not follow the system font size (it is drawn at density, not scaled density), so it is scaled here
  const { fontScale } = useWindowDimensions();
  const textPx = sizes.text * fontScale;
  const height = (calm ? 320 : 280) + Math.round((textPx - sizes.text) * 6);
  const pad = Math.ceil(sizes.hit / 2);
  // the years and the value ticks do not depend on the width of the plot
  const base = useMemo(() => layoutChart(p.series, { width: p.width, height, pxPerYear: 56, scale: scaleName, selected: p.selected }), [p.series, p.width, height, scaleName, p.selected]);
  // at larger text the value axis takes only what its longest number needs, so the plot keeps its room
  const axisChars = fontScale > 1 ? Math.max(...base.axis.ticks.map((tk) => String(tk.value).length)) + 1 : 6;
  const axisW = Math.ceil(axisChars * textPx * 0.6) + 8;
  const available = Math.max(120, p.width - axisW);
  const slot = fitYearSlot(available, base.years.length, pad, textPx);
  const layout: Layout = useMemo(() => layoutChart(p.series, { width: available, height, pxPerYear: slot, scale: scaleName, textScale: fontScale, selected: p.selected }), [p.series, available, height, slot, scaleName, fontScale, p.selected]);
  const fullWidth = layout.scrollWidth + 2 * pad;
  const scrolls = layout.years.length > 0 && fullWidth > available + 0.5;
  const ref = useRef<ComponentRef<typeof ScrollView>>(null);
  const pos = useRef(0);
  const seeNodes = useRef(new Map<string, unknown>()); // the pressed "See on report", for TalkBack focus on the way back
  // opens at the latest results
  useEffect(() => { if (scrolls) ref.current?.scrollToEnd({ animated: false }); }, [scrolls, fullWidth, p.view]);
  const move = (dir: -1 | 1) => { const next = Math.max(0, pos.current + dir * Math.max(slot, available - pad)); pos.current = next; ref.current?.scrollTo({ x: next, animated: false }); };
  const stackOf = (q: PlacedPoint) => layout.stacks.find((s) => s.markerCode === q.markerCode && s.ids.includes(q.id));
  const half = sizes.marker / 2;
  const text = c.onSurface;
  const many = p.series.length > 1;
  const pointById = useMemo(() => new Map(p.series.flatMap((s) => resultsOf(s).map((pt) => [pt.id, { pt, s }] as const))), [p.series]);
  const valueOf = (pt: Point): string => p.valueTexts[pt.id] ?? String(pt.value);
  const unitW = (u: string): string => p.unitWords[u] ?? unitWordsOf(u);
  // a printed range that decides nothing: "No range on report" would not be true beside its diamond (the point's sentence says the printed words)
  const unreadPoint = (id: string): boolean => { const e = pointById.get(id); return !!e && !isSigned(e.pt) && !!e.pt.unread; };
  const sentenceOf = (id: string): string => {
    const e = pointById.get(id);
    if (!e) return '';
    if (isSigned(e.pt)) return signedSentence(e.pt, { unitWords: unitW(e.pt.unit), words, ...(many ? { markerName: p.names[e.s.markerCode] ?? e.s.markerCode } : {}) });
    const pr = p.printed?.[e.pt.id];
    const o = { valueText: valueOf(e.pt), unitWords: unitW(e.pt.unit), words, ...(pr ? { converted: { printed: { text: pr.text, unit: pr.unit }, approx: pr.approx ?? null } } : {}) };
    return many ? pointLabel(e.pt, { ...o, markerName: p.names[e.s.markerCode] ?? e.s.markerCode }) : pointSentence(e.pt, o);
  };
  // the summary uses the newest result of each test, drawn or signed; `spoken` is the same with a sign said in words
  const summaryText = (spoken: boolean): string => p.series.map((s, si) => {
    const count = resultsOf(s).length;
    if (count === 0) return '';
    const latest: Result = latestOf(s);
    const value = !isSigned(latest) ? { latest: valueOf(latest), unit: s.unit } : spoken ? { latest: spokenSigned(latest.text, words, unitW(latest.unit)), unit: '' } : { latest: latest.text, unit: latest.unit };
    return summaryLine({ personName: si === 0 ? p.personName : null, markerName: p.names[s.markerCode] ?? s.markerCode, count, ...value, statusWord: !isSigned(latest) && latest.unread ? '' : statusWord(latest.status, words), words });
  }).join('; ');
  const summary = summaryText(false);
  const summarySpoken = p.series.some((s) => resultsOf(s).length > 0 && isSigned(latestOf(s))) ? summaryText(true) : null;
  const notes = chartNotes(p.series);
  const listName = calm ? t('trends.chart.listToggleCalm') : t('trends.chart.listToggle');
  const newestLines = notes.newest.map(({ markerCode, result }) => ({
    key: markerCode,
    ...newestLineTexts((key, vars) => t(key, vars), {
      key: markerCode, test: many ? p.names[markerCode] ?? markerCode : null, result: [result.text, result.unit].filter((x) => x !== '').join(' '),
      spoken: spokenSigned(result.text, words, unitW(result.unit)), date: dayMonthYear(result.date), status: statusWord(result.status, words),
    }),
  }));
  const sel = p.series.find((s) => s.markerCode === p.selected) ?? p.series[0];
  const lastPt = sel?.points[sel.points.length - 1];
  const lastPrinted = lastPt ? p.printed?.[lastPt.id] : undefined;
  const selLabel = sel && lastPt ? (lastPrinted && lastPt.status !== 'no_range' ? convertedBandLabel({ markerName: p.names[sel.markerCode] ?? sel.markerCode, printed: lastPrinted, approx: lastPrinted.approx ?? null, words }) : bandLabel({ markerName: p.names[sel.markerCode] ?? sel.markerCode, band: lastPt.band, unit: sel.unit, words, ...(lastPt.unread ? { unread: lastPt.unread } : {}) })) : '';
  const steps = bandSteps(sel);
  const changed = steps.length > 1 ? steps[steps.length - 1] : undefined;
  // with nothing to draw the table is the chart: no toggle, legend or key
  const showTable = p.view === 'table' || notes.nothingDrawn;
  // the point, or the row's words, that a closed correction sheet gives TalkBack focus back to
  const nodes = useRef(new Map<string, unknown>());
  const keep = (id: string) => (node: unknown) => { if (node) nodes.current.set(id, node); else nodes.current.delete(id); };
  useEffect(() => {
    if (!p.returnFocus) return;
    const id = p.returnFocus.id;
    const timer = setTimeout(() => focusNode({ handleOf: (n) => findNodeHandle(n as never) ?? null, setFocus: (h) => AccessibilityInfo.setAccessibilityFocus(h) }, nodes.current.get(id) ?? null), 0);
    return () => clearTimeout(timer);
  }, [p.returnFocus?.seq]); // eslint-disable-line react-hooks/exhaustive-deps
  // "Source" says where a value came from: it has something to say only with a way to the report (onSee, v1.1) or a deleted source
  const sourceColumn = !!p.onSee || p.series.some((s) => resultsOf(s).some((pt) => pt.sourceDeleted));
  const headers = [t('trends.table.date'), t('trends.table.value'), t('trends.table.unit'), t('trends.table.status'), t('trends.table.range'), ...(sourceColumn ? [t('trends.table.source')] : [])];
  const body = { color: c.onSurface, fontSize: sc.body.fontSize, lineHeight: sc.body.lineHeight, marginBottom: space[2] } as const;
  const kind = calm ? 'calm' : 'standard';

  return (
    <View>
      <Text testID={`trend-summary-${p.n}`} accessibilityLabel={summarySpoken ?? undefined} style={body}>{summary}</Text>
      {newestLines.map((l) => <Note key={l.key} testID={`trend-newest-${p.n}-${l.key}`} text={l.visible} spoken={l.spoken} calm={calm} />)}
      {notes.notDrawn && !showTable ? <Note testID={`trend-notdrawn-${p.n}`} text={notDrawnText((key, vars) => t(key, vars), { ...notes.notDrawn, list: listName })} calm={calm} /> : null}
      {notes.nothingDrawn
        ? <Note testID={`trend-nochart-${p.n}`} text={t('trends.notDrawn.all')} calm={calm} />
        : <Text testID={`trend-axis-unit-${p.n}`} style={{ ...body, color: c.onSurfaceVariant }}>{p.series[0]?.unit ?? ''}</Text>}
      {showTable && !notes.nothingDrawn ? (
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[3] }}>
        <Pressable
          testID={`trend-list-toggle-${p.n}`} accessibilityRole="button" accessibilityLabel={calm ? t('trends.chart.chartToggleCalm') : t('trends.chart.chartToggle')} onPress={p.onToggleView}
          style={{ flex: 1, minWidth: 140, minHeight: sc.buttonMin, justifyContent: 'center', alignItems: 'center', borderRadius: radius.lg, borderWidth: 2, borderColor: c.primary, paddingHorizontal: space[5], marginTop: space[4] }}
        >
          <Text style={{ color: c.primary, fontSize: sc.label.fontSize, lineHeight: sc.label.lineHeight, fontWeight: '500', textAlign: 'center' }}>{calm ? t('trends.chart.chartToggleCalm') : t('trends.chart.chartToggle')}</Text>
        </Pressable>
        {p.actions ? <View style={{ flex: 1, minWidth: 140 }}>{p.actions}</View> : null}
      </View>
      ) : null}
      {showTable ? (
        <View testID={`trend-table-${p.n}`} accessibilityRole="list" style={{ marginTop: space[3] }}>
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
            {headers.map((h) => <Text key={h} style={{ ...body, fontWeight: '700', marginBottom: 0 }}>{h}</Text>)}
          </View>
          {/* with a button in a row, the row is not one stop for TalkBack: its words are, and the button is the next */}
          {p.series.flatMap((s) => resultsOf(s).map((pt) => ({ pt, s, offer: p.onCorrect }))).map(({ pt, s, offer }) => (
            <View key={pt.id} testID={`trend-row-${pt.id}`} accessible={!offer} accessibilityLabel={offer ? undefined : sentenceOf(pt.id)} style={{ paddingVertical: space[2], borderBottomWidth: 1, borderBottomColor: c.outlineVariant }}>
              <View ref={keep(pt.id)} collapsable={false} accessible={!!offer} accessibilityLabel={offer ? sentenceOf(pt.id) : undefined}>
              <Text style={{ ...body, fontWeight: '700', marginBottom: 0 }}>{dayMonthYear(pt.date)}</Text>
              <Text style={{ ...body, marginBottom: 0 }}>{many ? [p.names[s.markerCode] ?? s.markerCode, isSigned(pt) ? pt.text : valueOf(pt)].join(' ') : isSigned(pt) ? pt.text : valueOf(pt)}</Text>
              {isSigned(pt) ? <Text testID={`trend-row-nochart-${pt.id}`} style={{ ...body, color: c.onSurfaceVariant, marginBottom: 0 }}>{t('trends.table.notDrawn')}</Text> : null}
              <Text style={{ ...body, marginBottom: 0 }}>{pt.unit}</Text>
              <RangeStatus none={!isSigned(pt) && !!pt.unread} hollow={!pt.verified} state={pt.status} size={kind} testId={`trend-table-status-${pt.id}`} sourceDeleted={pt.sourceDeleted} deletedIds={{ chip: `trend-table-source-${pt.id}-chip-sourceDeleted` }} />
              {!isSigned(pt) && pt.unread ? <Text style={{ ...body, marginBottom: 0 }}>{keepSign(unreadWords(pt.unread, words.asPrinted))}</Text> : pt.status !== 'no_range' ? <Text style={{ ...body, marginBottom: 0 }}>{isSigned(pt) ? signedRange(pt, words) : p.printed?.[pt.id] ? `${p.printed[pt.id]!.text} ${p.printed[pt.id]!.unit}` : bandText(pt, words)}</Text> : null}
              {!pt.verified ? <StatusChip kind="unverified" size={kind} testId={`trend-table-status-${pt.id}`} /> : null}
              {(isSigned(pt) ? pt.corrected : isCorrected(pt)) ? <StatusChip kind="corrected" size={kind} testId={`trend-table-corrected-${pt.id}`} /> : null}
              {isTyped(pt) ? <StatusChip kind="typed" size={kind} testId={`trend-table-status-${pt.id}`} /> : null}
              </View>
              {pt.sourceDeleted ? null : p.onSee ? <Button kind="outlined" label={p.online === false ? t('trends.offline') : t('trends.table.see')} disabled={p.online === false} testID={`trend-row-see-${pt.id}`} focusRef={(node) => { seeNodes.current.set(pt.id, node); }} onPress={() => p.onSee?.(pt.id, seeNodes.current.get(pt.id))} /> : null}
              {offer ? <CorrectButton id={pt.id} testID={`trend-row-change-${pt.id}`} test={p.names[s.markerCode] ?? s.markerCode} value={isSigned(pt) ? spokenSigned(pt.text, words, unitW(pt.unit)) : `${valueOf(pt)} ${pt.unit}`} date={dayMonthYear(pt.date)} online={p.online !== false} onPress={offer} /> : null}
            </View>
          ))}
        </View>
      ) : (
        <View testID={`trend-chart-${p.n}`} accessible={false} accessibilityLabel={summary}>
          <View style={{ flexDirection: 'row' }}>
            <Svg width={axisW} height={height} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              {layout.axis.ticks.map((tk) => <SvgText key={tk.value} x={axisW - 4} y={tk.y + textPx / 3} textAnchor="end" fontSize={textPx} fill={text}>{String(tk.value)}</SvgText>)}
            </Svg>
            <ScrollView
              ref={ref} horizontal testID={`trend-scroll-${p.n}`} accessibilityLabel={scrolls ? t('trends.chart.scroll') : undefined} showsHorizontalScrollIndicator={scrolls}
              scrollEnabled={scrolls} onScroll={(e) => { pos.current = e.nativeEvent.contentOffset.x; }} scrollEventThrottle={64} style={{ flex: 1 }}
            >
              <View style={{ width: fullWidth, height }}>
                <Svg width={fullWidth} height={height} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                  <G transform={`translate(${pad} 0)`}>
                    {layout.axis.ticks.map((tk) => <Rect key={tk.value} x={-pad} y={tk.y} width={fullWidth} height={1} fill={c.outlineVariant} />)}
                    {layout.bands.filter((b) => b.low !== null || b.high !== null).map((b, i) => (
                      <G key={b.fromDate}>
                        <Rect x={b.x} y={Math.min(b.top, b.bottom)} width={b.width} height={Math.abs(b.bottom - b.top)} fill={c.chartBandFill} testID={`trend-band-step-${p.n}-${i}`} />
                        {b.yHigh !== null ? <Path d={`M${b.x} ${b.yHigh}H${b.x + b.width}`} stroke={c.outline} strokeWidth={1} strokeDasharray="4 3" /> : null}
                        {b.yLow !== null ? <Path d={`M${b.x} ${b.yLow}H${b.x + b.width}`} stroke={c.outline} strokeWidth={1} strokeDasharray="4 3" /> : null}
                      </G>
                    ))}
                    {layout.yearTicks.map((y) => (
                      <G key={y.year}>
                        <Rect x={y.x} y={layout.plot.top} width={1} height={layout.plot.bottom - layout.plot.top} fill={c.outlineVariant} />
                        <SvgText x={y.center} y={layout.plot.bottom + textPx + 6} textAnchor="middle" fontSize={textPx} fill={text}>{String(y.year)}</SvgText>
                      </G>
                    ))}
                    {p.series.map((s, si) => {
                      const segs = layout.segments.filter((g) => g.seriesIndex === si);
                      const solid = segs.filter((g) => !g.dashed).map((g) => `M${g.x1} ${g.y1}L${g.x2} ${g.y2}`).join('');
                      const hollow = segs.filter((g) => g.dashed).map((g) => `M${g.x1} ${g.y1}L${g.x2} ${g.y2}`).join('');
                      return (
                        <G key={s.markerCode}>
                          <Path d={solid} stroke={seriesColor(c, si)} strokeWidth={sizes.line} strokeDasharray={dashOf(si)} fill="none" strokeLinecap="round" />
                          <Path d={hollow} stroke={seriesColor(c, si)} strokeWidth={sizes.line} strokeDasharray="3 3" fill="none" strokeLinecap="round" />
                        </G>
                      );
                    })}
                    {layout.points.map((q) => {
                      const col = q.kind === 'diamond' ? c.statusNoRange : seriesColor(c, q.seriesIndex);
                      return (
                        <G key={q.id}>
                          <Path d={markerPath(q.kind, q.x, q.y, sizes.marker)} fill={q.hollow ? c.surfaceContainer : col} stroke={q.hollow ? col : c.surfaceContainer} strokeWidth={2} />
                          {q.badge ? <G transform={`translate(${q.x + half - 2} ${q.y - half - 14}) scale(${sizes.badge / 24})`}><Path d={LINK_OFF} fill={c.statusSourceDeleted} /></G> : null}
                          {q.kind === 'diamond' && !unreadPoint(q.id) ? <SvgText x={q.x + half + 6} y={q.y + textPx / 3} fontSize={textPx} fill={text}>{words.noRange}</SvgText> : null}
                        </G>
                      );
                    })}
                    {layout.endLabels.filter((l) => endLabelFits(p.names[l.markerCode] ?? l.markerCode, textPx, sizes.text, available)).map((l) => (
                      <G key={l.markerCode}>
                        <Rect x={l.x + 8} y={l.y - 5} width={10} height={10} fill={seriesColor(c, l.seriesIndex)} />
                        <SvgText x={l.x + 4} y={l.y + textPx / 3} textAnchor="end" fontSize={textPx} fill={text}>{p.names[l.markerCode] ?? l.markerCode}</SvgText>
                      </G>
                    ))}
                  </G>
                </Svg>
                {layout.points.map((q) => (
                  <Pressable
                    key={q.id} ref={keep(q.id) as never} testID={`trend-point-${q.id}`} accessibilityRole="button" accessibilityLabel={sentenceOf(q.id)}
                    onPress={() => { const st = stackOf(q); p.onOpen(st ? st.ids : [q.id]); }}
                    style={{ position: 'absolute', left: q.hit.x + pad, top: q.hit.y, width: q.hit.w, height: q.hit.h }}
                  >
                    <Text testID={`trend-shape-${q.id}`} importantForAccessibility="no" accessibilityElementsHidden style={{ position: 'absolute', width: 1, height: 1, opacity: 0, fontSize: 1 }}>{shapeText(q)}</Text>
                    {q.kind === 'diamond' && !unreadPoint(q.id) ? <Text testID={`trend-norange-${q.id}`} importantForAccessibility="no" accessibilityElementsHidden style={{ position: 'absolute', width: 1, height: 1, opacity: 0, fontSize: 1 }}>{words.noRange}</Text> : null}
                  </Pressable>
                ))}
                {layout.stacks.map((st) => (
                  <Pressable
                    key={`${st.markerCode}-${st.date}`} testID={`trend-stack-${p.n}-${st.date}`} accessibilityRole="button" accessibilityLabel={st.ids.map((id) => sentenceOf(id)).join('. ')}
                    onPress={() => p.onOpen(st.ids)} style={{ position: 'absolute', left: st.hit.x + pad, top: st.hit.y, width: st.hit.w, height: st.hit.h }}
                  />
                ))}
              </View>
            </ScrollView>
          </View>
          {scrolls ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[3], marginVertical: space[2] }}>
              <View style={{ flex: 1, minWidth: 120 }}><Button kind="outlined" label={t('trends.chart.earlier')} onPress={() => move(-1)} testID={`trend-earlier-${p.n}`} /></View>
              <View style={{ flex: 1, minWidth: 120 }}><Button kind="outlined" label={t('trends.chart.later')} onPress={() => move(1)} testID={`trend-later-${p.n}`} /></View>
            </View>
          ) : null}
          {selLabel ? <Text testID={`trend-band-${p.n}`} style={{ ...body, color: c.onSurfaceVariant }}>{selLabel}</Text> : null}
          {changed ? <Text testID={`trend-band-changed-${p.n}`} style={{ ...body, color: c.onSurfaceVariant }}>{t('trends.chart.bandChanged', { date: dayMonthYear(changed.fromDate) })}</Text> : null}
        </View>
      )}
      {notes.nothingDrawn ? null : (
      <>
      <View testID={`trend-legend-${p.n}`} accessibilityRole="list" accessibilityLabel={t('trends.chart.legend')} style={{ marginVertical: space[2] }}>
        {p.series.map((s, si) => {
          const on = s.markerCode === (sel?.markerCode ?? '');
          const name = p.names[s.markerCode] ?? s.markerCode;
          return (
            <Pressable
              key={s.markerCode} testID={`trend-legend-${p.n}-${s.markerCode}`} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={name} onPress={() => p.onSelect(s.markerCode)}
              style={{ minHeight: calm ? 56 : 48, flexDirection: 'row', alignItems: 'center', gap: space[2], paddingHorizontal: space[3], marginBottom: space[1], borderWidth: 1, borderColor: on ? c.primary : c.outline, borderRadius: radius.md, backgroundColor: on ? c.primaryContainer : 'transparent' }}
            >
              <Swatch index={si} />
              <MarkerName name={on ? [t('common.iconTick'), name].join(' ') : name} style={{ ...body, marginBottom: 0, flex: 1, fontWeight: on ? '700' : '400' }} />
            </Pressable>
          );
        })}
      </View>
      {showTable ? null : (
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[3] }}>
        <Pressable
          testID={`trend-list-toggle-${p.n}`} accessibilityRole="button" accessibilityState={{ selected: showTable }} accessibilityLabel={calm ? t('trends.chart.listToggleCalm') : t('trends.chart.listToggle')} onPress={p.onToggleView}
          style={{ flex: 1, minWidth: 140, minHeight: sc.buttonMin, justifyContent: 'center', alignItems: 'center', borderRadius: radius.lg, borderWidth: 2, borderColor: c.primary, paddingHorizontal: space[5], marginTop: space[4], backgroundColor: showTable ? c.primaryContainer : 'transparent' }}
        >
          <Text style={{ color: c.primary, fontSize: sc.label.fontSize, lineHeight: sc.label.lineHeight, fontWeight: '500', textAlign: 'center' }}>{calm ? t('trends.chart.listToggleCalm') : t('trends.chart.listToggle')}</Text>
        </Pressable>
        {p.actions ? <View style={{ flex: 1, minWidth: 140 }}>{p.actions}</View> : null}
      </View>
      )}
      <KeyRow n={p.n} />
      </>
      )}
    </View>
  );
}
