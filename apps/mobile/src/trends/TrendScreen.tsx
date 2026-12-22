import { useMemo, useState } from 'react';
import { Modal, Pressable, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import {
  addSeries, bandLabel, chartOfTest, chartsOfPreset, dashArrayOf, dayMonthYear, layoutChart, markerName, pointSentence, rowsById, selectBand, seriesInfo, summaryLine, unitWords,
  type Chart, type ChartRow, type PointInfo, type PresetKey, type Series,
} from '@fhr/core';
import { radius, space } from '@fhr/ui';
import { DisclaimerFooter } from '../DisclaimerFooter.tsx';
import { BackButton, Body, Button, Heading, Title, useColors, useScale } from '../kit.tsx';
import { AddTest } from './AddTest.tsx';
import { PointDetails } from './PointDetails.tsx';
import { TrendChart, seriesColor } from './TrendChart.tsx';
import { TrendTable } from './TrendTable.tsx';
import { presetLabel } from './labels.ts';
import { usePointWords } from './words.ts';

export type TrendPlan = { kind: 'test'; code: string } | { kind: 'preset'; key: PresetKey };

export interface TrendScreenProps {
  plan: TrendPlan; series: Series[]; rows: ChartRow[]; personId: string;
  person: { name: string; isYou: boolean } | null;
  calm: boolean; online: boolean;
  waiting?: { count: number; canConfirm: boolean; onCheck?: () => void };
  onBack: () => void; onOpenOwn: (code: string) => void; onSee?: (p: PointInfo) => void;
}

function Swatch({ index }: { index: number }) {
  const c = useColors();
  return (
    <Svg width={28} height={12} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Path d="M1 6H27" stroke={seriesColor(c, index)} strokeWidth={3} strokeDasharray={dashArrayOf(index) ?? undefined} />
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
        <Svg width={16} height={16} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><Path d="M17 7h-4v1.9h4c1.71 0 3.1 1.39 3.1 3.1 0 1.43-.98 2.63-2.31 2.98l1.46 1.46C20.88 15.61 22 13.95 22 12c0-2.76-2.24-5-5-5zm-1 4h-2.19l2 2H16v-2zM2 4.27l3.11 3.11C3.29 8.12 2 9.91 2 12c0 2.76 2.24 5 5 5h4v-1.9H7c-1.71 0-3.1-1.39-3.1-3.1 0-1.52 1.1-2.79 2.55-3.05L8.73 11H8v2h2.73L13 15.27V17h1.73l4.01 4L20 19.74 3.27 3 2 4.27z" fill={c.statusSourceDeleted} /></Svg>
        <Text style={word}>{t('trends.key.deleted')}</Text>
      </View>
    </View>
  );
}

/** TR-2 on Android: one chart per unit, the summary, legend, key, band label, the table alternative and the footer last. */
export function TrendScreen(p: TrendScreenProps) {
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const words = usePointWords();
  const { width: winWidth } = useWindowDimensions();
  const initial = useMemo<Chart[]>(() => (p.plan.kind === 'preset' ? chartsOfPreset(p.plan.key, p.series) : [chartOfTest(p.plan.code, p.series)].filter((x): x is Chart => x !== null)), [p.plan, p.series]);
  const [charts, setCharts] = useState<Chart[]>(initial);
  const [table, setTable] = useState<Record<number, boolean>>({});
  const [details, setDetails] = useState<{ ids: string[]; n: number } | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const byId = useMemo(() => rowsById(p.rows), [p.rows]);
  const current = useMemo(() => charts.map((ch) => ({ ...ch, series: ch.series.map((s) => p.series.find((x) => x.markerCode === s.markerCode) ?? s) })), [charts, p.series]);
  const title = p.plan.kind === 'preset' ? presetLabel(t, p.plan.key) : markerName(p.plan.code);
  const personLine = p.person ? (p.person.isYou ? t('trends.personYou', { name: p.person.name }) : t('trends.person', { name: p.person.name })) : null;
  const allInfos = useMemo(() => { const m = new Map<string, PointInfo>(); for (const ch of current) for (const s of ch.series) for (const [k, v] of seriesInfo(s, byId)) m.set(k, v); return m; }, [current, byId]);
  const tick = t('common.iconTick');
  const chartWidth = Math.max(240, winWidth - 2 * space[4]);

  const addTest = (code: string) => {
    const target = current[0]; const s = p.series.find((x) => x.markerCode === code);
    if (target && s) { const r = addSeries(target, s); if (r.ok) setCharts((cs) => [r.chart, ...cs.slice(1)]); }
    setAddOpen(false);
  };
  const body = { color: c.onSurface, fontSize: sc.body.fontSize, lineHeight: sc.body.lineHeight, marginBottom: space[2] } as const;

  return (
    <>
      <BackButton testID="trend-back" onPress={p.onBack} />
      <Title testID="trend-title">{title}</Title>
      {personLine ? <Body muted testID="trend-person">{personLine}</Body> : null}
      {current.length === 0 ? <Body testID="trend-empty">{t('trends.chart.empty', { test: title })}</Body> : null}
      {current.map((chart, idx) => {
        const n = idx + 1;
        const infos = new Map<string, PointInfo>(); for (const s of chart.series) for (const [k, v] of seriesInfo(s, byId)) infos.set(k, v);
        const sentences = new Map<string, string>();
        for (const s of chart.series) for (const pt of s.points) { const i = infos.get(pt.id); if (i) sentences.set(pt.id, pointSentence(pt, { valueText: i.valueText, unitWords: unitWords(i.unit), words })); }
        const names = new Map(chart.series.map((s) => [s.markerCode, markerName(s.markerCode)] as const));
        const selected = chart.selectedBandOf ?? chart.series[0]?.markerCode ?? null;
        const sel = chart.series.find((s) => s.markerCode === selected);
        const lastPt = sel?.points[sel.points.length - 1];
        const selLabel = sel && lastPt ? (() => {
          const row = byId.get(lastPt.id); const info = infos.get(lastPt.id);
          const printed = info?.printedRange && row ? { band: { low: row.ref_low, high: row.ref_high }, unit: info.printedRange.unit } : null;
          return bandLabel({ markerName: markerName(sel.markerCode), band: lastPt.band, unit: sel.unit, printed, words }) ?? '';
        })() : '';
        const steps = layoutChart(chart.series, { width: 300, height: 300, pxPerYear: 56, scale: 'standard', personId: p.personId, selected }).bandSteps;
        const changed = steps.length > 1 ? steps[steps.length - 1] : undefined;
        const summary = chart.series.map((s, si) => {
          const latest = s.points[s.points.length - 1]!; const i = infos.get(latest.id);
          return summaryLine({ personName: si === 0 ? p.person?.name ?? null : null, markerName: markerName(s.markerCode), count: s.points.length, latest: i?.valueText ?? String(latest.value), unit: i?.unit ?? s.unit, statusWord: i?.statusWord ?? '', words });
        }).join('; ');
        const showTable = table[n] === true;
        return (
          <View key={n}>
            {current.length > 1 ? <Heading testID={`trend-heading-${n}`}>{chart.series.map((s) => names.get(s.markerCode)).join(', ')}</Heading> : null}
            <Text testID={`trend-summary-${n}`} style={body}>{summary}</Text>
            <Text testID={`trend-axis-unit-${n}`} style={{ ...body, color: c.onSurfaceVariant }}>{chart.unit ?? ''}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[3] }}>
              <View style={{ flex: 1, minWidth: 140 }}><Button kind="outlined" testID={`trend-list-toggle-${n}`} label={p.calm ? t('trends.chart.listToggleCalm') : t('trends.chart.listToggle')} onPress={() => setTable((tb) => ({ ...tb, [n]: !showTable }))} /></View>
              {n === 1 ? <View style={{ flex: 1, minWidth: 140 }}>{p.calm
                ? <Button kind="outlined" testID="trend-more" label={t('trends.chart.moreMenu')} onPress={() => setMoreOpen(true)} />
                : <Button kind="outlined" testID="trend-add" label={t('trends.chart.add')} onPress={() => setAddOpen(true)} />}</View> : null}
            </View>
            {showTable
              ? <TrendTable n={n} test={chart.series.map((s) => markerName(s.markerCode)).join(', ')} points={chart.series.flatMap((s) => s.points.map((pt) => infos.get(pt.id)!).filter(Boolean))} sentences={sentences} calm={p.calm} online={p.online} onSee={p.onSee} />
              : <TrendChart n={n} series={chart.series} selected={selected} personId={p.personId} calm={p.calm} width={chartWidth} noRangeWord={words.noRange} infos={infos} sentences={sentences} names={names} summary={summary} onOpen={(ids) => setDetails({ ids, n })} />}
            <View testID={`trend-legend-${n}`} accessibilityRole="list" accessibilityLabel={t('trends.chart.legend')} style={{ marginVertical: space[2] }}>
              {chart.series.map((s, si) => (
                <Pressable
                  key={s.markerCode} testID={`trend-legend-${n}-${s.markerCode}`} accessibilityRole="button" accessibilityState={{ selected: selected === s.markerCode }} accessibilityLabel={names.get(s.markerCode)}
                  onPress={() => setCharts((cs) => cs.map((ch, ci) => (ci === idx ? selectBand(ch, s.markerCode) : ch)))}
                  style={{ minHeight: p.calm ? 56 : 48, flexDirection: 'row', alignItems: 'center', gap: space[2], paddingHorizontal: space[3], marginBottom: space[1], borderWidth: 1, borderColor: selected === s.markerCode ? c.primary : c.outline, borderRadius: radius.md, backgroundColor: selected === s.markerCode ? c.primaryContainer : 'transparent' }}
                >
                  <Swatch index={si} />
                  <Text style={{ ...body, marginBottom: 0, flex: 1, fontWeight: selected === s.markerCode ? '700' : '400' }}>{selected === s.markerCode ? [tick, names.get(s.markerCode) ?? ''].join(' ') : names.get(s.markerCode) ?? ''}</Text>
                </Pressable>
              ))}
            </View>
            <KeyRow n={n} />
            {p.waiting && p.waiting.count > 0 ? <Text testID={`trend-waiting-${n}`} accessibilityLiveRegion="polite" style={body}>{t('trends.chart.waitingMore', { count: p.waiting.count })}</Text> : null}
            {selLabel ? <Text testID={`trend-band-${n}`} style={{ ...body, color: c.onSurfaceVariant }}>{selLabel}</Text> : null}
            {changed ? <Text testID={`trend-band-changed-${n}`} style={{ ...body, color: c.onSurfaceVariant }}>{t('trends.chart.bandChanged', { date: dayMonthYear(changed.fromDate) })}</Text> : null}
          </View>
        );
      })}
      <DisclaimerFooter mode={p.calm ? 'calm' : 'standard'} />
      {details ? <PointDetails points={details.ids.map((id) => allInfos.get(id)).filter((x): x is PointInfo => x !== undefined)} calm={p.calm} online={p.online} onClose={() => setDetails(null)} onSee={p.onSee} /> : null}
      {addOpen && current[0] ? <AddTest chart={current[0]} series={p.series} online={p.online} onAdd={addTest} onClose={() => setAddOpen(false)} onOpenOwn={(code) => { setAddOpen(false); p.onOpenOwn(code); }} /> : null}
      {moreOpen ? (
        <Modal transparent animationType="slide" visible onRequestClose={() => setMoreOpen(false)}>
          <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' }}>
            <View testID="trend-more-sheet" accessibilityViewIsModal style={{ backgroundColor: c.surface, padding: space[4], borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg }}>
              <Heading>{t('trends.chart.moreMenu')}</Heading>
              <Button kind="outlined" testID="trend-add" label={t('trends.chart.add')} onPress={() => { setMoreOpen(false); setAddOpen(true); }} />
              <Button kind="text" testID="trend-more-close" label={t('trends.details.close')} onPress={() => setMoreOpen(false)} />
            </View>
          </View>
        </Modal>
      ) : null}
    </>
  );
}
