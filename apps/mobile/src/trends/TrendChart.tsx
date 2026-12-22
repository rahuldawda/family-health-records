import { useEffect, useMemo, useRef, type ComponentRef } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import Svg, { G, Path, Rect, Text as SvgText } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { CHART_SIZES, dashArrayOf, layoutChart, yearSlot, type Layout, type PlacedPoint, type PointInfo, type Series } from '@fhr/core';
import { space } from '@fhr/ui';
import { Button, useColors } from '../kit.tsx';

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
  n: number; series: Series[]; selected: string | null; personId: string; calm: boolean; width: number; noRangeWord: string;
  infos: Map<string, PointInfo>; sentences: Map<string, string>; names: Map<string, string>; summary: string;
  onOpen: (ids: string[], focusId: string) => void;
}

/** The chart (ADR-011 option A on Android): react-native-svg draws the shapes; every point is a Pressable over it, so TalkBack reads each point's sentence and the touch target is 48 dp (Calm 56). The chart is one group with the summary. */
export function TrendChart(p: TrendChartProps) {
  const { t } = useTranslation();
  const c = useColors();
  const sizes = CHART_SIZES[p.calm ? 'calm' : 'standard'];
  const height = p.calm ? 320 : 280;
  const axisW = Math.ceil(6 * sizes.text * 0.6) + 8;
  const available = Math.max(120, p.width - axisW);
  const years = useMemo(() => layoutChart(p.series, { width: available, height, pxPerYear: 56, scale: p.calm ? 'calm' : 'standard', personId: p.personId, selected: p.selected }).years.length, [p.series, available, height, p.calm, p.personId, p.selected]);
  const slot = yearSlot(available, years);
  const layout: Layout = useMemo(() => layoutChart(p.series, { width: available, height, pxPerYear: slot, scale: p.calm ? 'calm' : 'standard', personId: p.personId, selected: p.selected }), [p.series, available, height, slot, p.calm, p.personId, p.selected]);
  const scrolls = layout.scrollWidth > available + 0.5;
  const ref = useRef<ComponentRef<typeof ScrollView>>(null);
  const pos = useRef(0);
  // opens at the latest results
  useEffect(() => { if (scrolls) ref.current?.scrollToEnd({ animated: false }); }, [scrolls, layout.scrollWidth]);
  const move = (dir: -1 | 1) => { const next = Math.max(0, pos.current + dir * Math.max(120, available - 56)); pos.current = next; ref.current?.scrollTo({ x: next, animated: false }); };
  const stackOf = (q: PlacedPoint) => layout.stacks.find((s) => s.ids.includes(q.id));
  const half = sizes.marker / 2;
  const text = c.onSurface;

  return (
    <View testID={`trend-chart-${p.n}`} accessible={false} accessibilityLabel={p.summary}>
      {scrolls ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[3], marginVertical: space[2] }}>
          <View style={{ flex: 1, minWidth: 120 }}><Button kind="outlined" label={t('trends.chart.earlier')} onPress={() => move(-1)} testID={`trend-earlier-${p.n}`} /></View>
          <View style={{ flex: 1, minWidth: 120 }}><Button kind="outlined" label={t('trends.chart.later')} onPress={() => move(1)} testID={`trend-later-${p.n}`} /></View>
        </View>
      ) : null}
      <View style={{ flexDirection: 'row' }}>
        <Svg width={axisW} height={height} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {layout.axis.ticks.map((tk) => <SvgText key={tk.value} x={axisW - 4} y={tk.y + sizes.text / 3} textAnchor="end" fontSize={sizes.text} fill={text}>{String(tk.value)}</SvgText>)}
        </Svg>
        <ScrollView
          ref={ref} horizontal testID={`trend-scroll-${p.n}`} accessibilityLabel={scrolls ? t('trends.chart.scroll') : undefined} showsHorizontalScrollIndicator={scrolls}
          scrollEnabled={scrolls} onScroll={(e) => { pos.current = e.nativeEvent.contentOffset.x; }} scrollEventThrottle={64} style={{ flex: 1 }}
        >
          <View style={{ width: layout.scrollWidth, height }}>
            <Svg width={layout.scrollWidth} height={height} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              {layout.axis.ticks.map((tk) => <Rect key={tk.value} x={0} y={tk.y} width={layout.scrollWidth} height={1} fill={c.outlineVariant} />)}
              {layout.bands.filter((b) => b.low !== null || b.high !== null).map((b, i) => (
                <G key={b.fromDate}>
                  <Rect x={b.x} y={Math.min(b.top, b.bottom)} width={b.width} height={Math.abs(b.bottom - b.top)} fill={c.statusInRangeContainer} opacity={0.7} testID={`trend-band-step-${p.n}-${i}`} />
                  {b.yHigh !== null ? <Path d={`M${b.x} ${b.yHigh}H${b.x + b.width}`} stroke={c.outline} strokeWidth={1} strokeDasharray="4 3" /> : null}
                  {b.yLow !== null ? <Path d={`M${b.x} ${b.yLow}H${b.x + b.width}`} stroke={c.outline} strokeWidth={1} strokeDasharray="4 3" /> : null}
                </G>
              ))}
              {layout.yearTicks.map((y) => (
                <G key={y.year}>
                  <Rect x={y.x} y={layout.plot.top} width={1} height={layout.plot.bottom - layout.plot.top} fill={c.outlineVariant} />
                  <SvgText x={y.center} y={layout.plot.bottom + sizes.text + 6} textAnchor="middle" fontSize={sizes.text} fill={text}>{String(y.year)}</SvgText>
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
                    <Path d={markerPath(q.kind, q.x, q.y, sizes.marker)} fill={q.hollow ? c.surface : col} stroke={q.hollow ? col : c.surface} strokeWidth={2} />
                    {q.badge ? <G transform={`translate(${q.x + half - 2} ${q.y - half - 14}) scale(${sizes.badge / 24})`}><Path d={LINK_OFF} fill={c.statusSourceDeleted} /></G> : null}
                    {q.kind === 'diamond' ? <SvgText x={q.x + half + 6} y={q.y + sizes.text / 3} fontSize={sizes.text} fill={text}>{p.noRangeWord}</SvgText> : null}
                  </G>
                );
              })}
              {layout.endLabels.map((l) => (
                <G key={l.seriesKey}>
                  <Rect x={l.x + 8} y={l.y - 5} width={10} height={10} fill={seriesColor(c, l.seriesIndex)} />
                  <SvgText x={l.x + 4} y={l.y + sizes.text / 3} textAnchor="end" fontSize={sizes.text} fill={text}>{p.names.get(l.seriesKey) ?? ''}</SvgText>
                </G>
              ))}
            </Svg>
            {layout.points.map((q) => (
              <Pressable
                key={q.id} testID={`trend-point-${q.id}`} accessibilityRole="button" accessibilityLabel={p.sentences.get(q.id) ?? ''}
                onPress={() => { const st = stackOf(q); p.onOpen(st ? st.ids : [q.id], q.id); }}
                style={{ position: 'absolute', left: q.hit.x, top: q.hit.y, width: q.hit.w, height: q.hit.h }}
              >
                <Text testID={`trend-shape-${q.id}`} importantForAccessibility="no" accessibilityElementsHidden style={{ position: 'absolute', width: 1, height: 1, opacity: 0, fontSize: 1 }}>{shapeText(q)}</Text>
              </Pressable>
            ))}
            {layout.stacks.map((st) => (
              <Pressable
                key={st.date} testID={`trend-stack-${p.n}-${st.date}`} accessibilityRole="button" accessibilityLabel={st.ids.map((id) => p.sentences.get(id) ?? '').join('. ')}
                onPress={() => p.onOpen(st.ids, st.ids[0]!)} style={{ position: 'absolute', left: st.x, top: st.y, width: st.w, height: st.h }}
              />
            ))}
          </View>
        </ScrollView>
      </View>
    </View>
  );
}
