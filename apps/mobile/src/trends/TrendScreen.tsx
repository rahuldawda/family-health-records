import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Modal, View, useWindowDimensions } from 'react-native';
import { Text } from '../text.tsx';
import { useTranslation } from 'react-i18next';
import { keepSign, PRESETS, addSeries, log, buildSeries, chartOfTest, chartsOfPreset, dayMonthYear, findSeries, isSigned, resultsOf, rowsById, selectBand, seriesInfo, seriesName, spokenSigned, testGroups, unitWords, unreadWords, type Chart, type ChartReadResult, type ChartRow, type DocumentInfo, type PointInfo, type PresetKey, type Reread, type Series } from '@fhr/core';
import { space, typeCalm } from '@fhr/ui';
import { DisclaimerFooter } from '../DisclaimerFooter.tsx';
import { RangeStatus, StatusChip } from '../RangeStatus.tsx';
import { BackButton, Body, Button, Group, Heading, Title, useColors } from '../kit.tsx';
import { CorrectionSheet } from '../corrections/CorrectionSheet.tsx';
import { RereadFailed } from '../corrections/RereadFailed.tsx';
import { AddTest } from './AddTest.tsx';
import { PointDetails, type DetailCard } from './PointDetails.tsx';
import { LookTest } from './LookTest.tsx';
import { useLook } from '../look.ts';
import { TrendChart } from './TrendChart.tsx';
import { presetLabel } from './labels.ts';
import { usePointWords } from './words.ts';
import { useWordCut } from '../text-scale.tsx';
import { asText, useRegular, useRadius } from '../regular-sizes.tsx';
import { LoadState } from '../LoadState.tsx';

export type TrendPlan = { kind: 'test'; code: string } | { kind: 'preset'; key: PresetKey };

export interface TrendScreenProps {
  plan: TrendPlan;
  /** Every test of the person with results (from the tab): what "Add a test" offers. */
  series: Series[]; rows: ChartRow[]; personId: string;
  /** One read of the values of these tests for this person (`rpc/chart_values` by POST). */
  read: (markers: string[]) => Promise<ChartReadResult>;
  person: { name: string; isYou: boolean } | null;
  /** The look: the button that says whose test this is and changes the person. */ whose?: ReactNode;
  calm: boolean; online: boolean;
  waiting?: { count: number; canConfirm: boolean; onCheck?: () => void };
  onBack: () => void; onOpenOwn: (code: string) => void;
  /** Reads the lab and date of the reports behind the values (point details); returns nothing when it cannot. */
  loadDocs?: (documentIds: string[]) => Promise<DocumentInfo[]>;
  /** Opens the report page at the value (S5-B10 supplies it). */
  onSee?: (p: PointInfo, node?: unknown) => void;
  /** STORY-114: correcting a value. `may` is the role's answer for this person; `corrected` are the values that carry the mark, for everyone. */
  /** A value was corrected and the new values are being read, or could not be. */
  reread?: Reread | undefined;
  onReread?: () => void;
  /** `onSaved`: a value was corrected; the page reads the values again, and the mark comes with the new number, never before it. */
  correct?: { may: boolean; corrected: ReadonlySet<string>; reload?: () => void; token: () => Promise<string | null>; personName: string; onSaved: (valueId: string) => void; onRefused: () => void };
  /** STORY-134: the values that were typed in by hand. */
  typed?: ReadonlySet<string>;
}

type Loaded = { k: 'loading' } | { k: 'error' } | { k: 'offline' } | { k: 'ready'; series: Series[]; rows: ChartRow[] };

/** TR-2 on Android: the chart of one test or one preset, read for this person only; the footer is last. A failed or offline read says so and offers "Try again". */
export function TrendScreen(p: TrendScreenProps) {
  const { t } = useTranslation();
  const c = useColors();
  const reg = useRegular(p.calm);
  const look = useLook() && !p.calm;
  const [data, setData] = useState<Loaded>({ k: 'loading' });
  const markers = useMemo(() => (p.plan.kind === 'preset' ? PRESETS[p.plan.key].filter((m) => p.series.some((s) => s.markerCode === m)) : [p.plan.code]), [p.plan, p.series]);
  const { read, personId, online } = p;
  const run = useCallback(async () => {
    setData({ k: 'loading' });
    const r = await read(markers);
    if (!r.ok) { setData({ k: r.code === 'offline' || !online ? 'offline' : 'error' }); return; }
    const own = r.rows.filter((x) => x.profile_id === personId);
    if (own.length !== r.rows.length) log('trends_foreign_row');
    setData({ k: 'ready', series: buildSeries(own), rows: own });
  }, [read, markers, personId, online]);
  useEffect(() => { void run(); }, []); // eslint-disable-line react-hooks/exhaustive-deps, react-hooks/set-state-in-effect
  // STORY-114: after a correction the page reads every value of the person again, for its lists and for this chart. Until the new number is there the old one is not shown as a result; the charts stay mounted, so
  // the list view, an added test and the chosen band are as they were. Under the open sheet nothing moves.
  // the page's values are newer than this chart's own only when they were read again while it was open; a chart opened later has read the newest itself
  const [atOpen] = useState(p.series);
  const changed = p.series !== atOpen;
  const now = changed ? { series: p.series, rows: p.rows } : data.k === 'ready' ? data : null;
  const [sheet, setSheet] = useState<{ id: string; open: boolean; seq: number; /** On Back TalkBack goes to what opened the sheet: it is on the screen. */ back: boolean } | null>(null);
  const failed = p.reread === 'failed' || p.reread === 'offline';
  const hidden = failed || p.reread === 'again' || (p.reread === 'reading' && !sheet?.open);
  // what opened the sheet is not on the screen, or the value left this chart (another test): TalkBack then goes to the chart's title, and again after "Try again"; the words of a failed read take it themselves
  const left = !!sheet && !sheet.open && !failed && (!sheet.back || (!!now && !now.series.some((s) => s.points.some((pt) => pt.id === sheet.id))));
  const title = p.plan.kind === 'preset' ? presetLabel(t, p.plan.key) : seriesName(findSeries(now?.series ?? p.series, p.plan.code) ?? { markerCode: p.plan.code });
  const { cut, onTextLayout } = useWordCut(title); // a title the phone had to cut inside a word is drawn at the body size (design, sections 146 and 152)
  const personLine = p.person ? (p.person.isYou ? t('trends.personYou', { name: p.person.name }) : t('trends.person', { name: p.person.name })) : null;
  return (
    <>
      {look && p.whose ? (
        // whose test this is stands beside the arrow, and a press changes it, as on the list
        <View style={{ flexDirection: 'row', alignItems: 'center' }}><BackButton testID="trend-back" onPress={p.onBack} /><View style={{ flexShrink: 1 }}>{p.whose}</View></View>
      ) : <BackButton testID="trend-back" onPress={p.onBack} page={p.person?.name} />}
      {look ? <View style={{ height: space[2] }} /> : null}
      <Title testID="trend-title" focusKey={left ? sheet.seq : 0} tight={cut} onTextLayout={onTextLayout}>{title}</Title>
      {personLine && !look ? <Body muted testID="trend-person">{personLine}</Body> : null}
      {(data.k === 'loading' && !now) || (hidden && !failed) ? <Body testID="trend-loading" live>{t('trends.loading')}</Body> : null}
      {!now && (data.k === 'error' || data.k === 'offline') ? (
        <LoadState on={look} offline={data.k === 'offline'} noticeAbove={!p.online} wordsTestID={data.k === 'offline' ? 'trend-offline' : 'trend-error'} retryTestID="trend-retry" onRetry={() => { p.correct?.reload?.(); void run(); }}>
          <Text testID={data.k === 'offline' ? 'trend-offline' : 'trend-error'} accessibilityRole={data.k === 'offline' ? undefined : 'alert'} style={{ color: c.onSurface, ...asText(reg.close.body), marginBottom: space[3] }}>{data.k === 'offline' ? t('trends.offline') : t('common.loadFailed')}</Text>
          <Button kind="primary" label={t('common.tryAgain')} testID="trend-retry" onPress={() => { p.correct?.reload?.(); void run(); }} />
        </LoadState>
      ) : null}
      {failed ? <RereadFailed words={p.reread === 'offline' || !p.online ? t('trends.offline') : t('common.loadFailed')} covered={!!sheet?.open} onRetry={() => p.onReread?.()} testID={p.reread === 'offline' || !p.online ? 'trend-offline' : 'trend-error'} retryTestID="trend-retry" kind="primary" /> : null}
      {now ? (
        <View style={hidden ? { display: 'none' } : undefined}>
          <TrendCharts {...p} changed={changed} title={title} fresh={now.series} freshRows={now.rows} returnFocus={sheet && !sheet.open && sheet.back ? sheet : null} onCorrect={p.correct?.may ? (id) => setSheet((s) => ({ id, open: true, seq: s?.seq ?? 0, back: true })) : undefined} />
        </View>
      ) : null}
      {p.correct && sheet?.open ? (
        <CorrectionSheet
          valueId={sheet.id} personName={p.correct.personName} token={p.correct.token} online={p.online} corrected={p.correct.corrected.has(sheet.id)}
          onClose={() => setSheet((s) => (s ? { ...s, open: false, seq: s.seq + 1, back: p.reread === undefined } : s))} onRefused={p.correct.onRefused}
          onSaved={() => p.correct?.onSaved(sheet.id)}
        />
      ) : null}
      <DisclaimerFooter mode={p.calm ? 'calm' : 'standard'} />
    </>
  );
}

function TrendCharts(p: TrendScreenProps & { title: string; /** `fresh` is every test of the person: a test that is not in it has no value left. */ changed: boolean; fresh: Series[]; freshRows: ChartRow[]; returnFocus: { id: string; seq: number } | null; onCorrect?: (pointId: string) => void }) {
  const radius = useRadius();
  const { t } = useTranslation();
  const c = useColors();
  const reg = useRegular(p.calm);
  const look = useLook() && !p.calm;
  const { width: winWidth } = useWindowDimensions();
  const initial = useMemo<Chart[]>(() => (p.plan.kind === 'preset' ? chartsOfPreset(p.plan.key, p.fresh) : [chartOfTest(p.plan.code, p.fresh)].filter((x): x is Chart => x !== null)), [p.plan, p.fresh]);
  const [charts, setCharts] = useState<Chart[]>(initial);
  const [table, setTable] = useState<Record<number, boolean>>({});
  const [details, setDetails] = useState<{ ids: string[]; n: number } | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [docs, setDocs] = useState<Record<string, DocumentInfo>>({});
  const byId = useMemo(() => rowsById([...p.rows, ...p.freshRows]), [p.rows, p.freshRows]);
  // STORY-114: a test whose last value was corrected to another test leaves its chart; each corrected point carries the mark
  const marked = p.correct?.corrected;
  const { typed } = p;
  const current = useMemo(() => {
    const flag = <T extends { id: string }>(x: T): T => (marked?.has(x.id) || typed?.has(x.id) ? { ...x, ...(marked?.has(x.id) ? { corrected: true } : {}), ...(typed?.has(x.id) ? { typed: true } : {}) } : x);
    const mark = (s: Series): Series => ((marked && marked.size > 0) || (typed && typed.size > 0) ? { ...s, points: s.points.map(flag), ...(s.signed ? { signed: s.signed.map(flag) } : {}) } : s);
    return charts
      .map((ch) => ({ ...ch, series: ch.series.flatMap((s) => { const now = findSeries(p.fresh, s.markerCode); if (!now && p.changed) return []; return [mark(now ?? findSeries(p.series, s.markerCode) ?? s)]; }) }))
      .filter((ch) => ch.series.length > 0);
  }, [charts, p.series, p.fresh, p.changed, marked, typed]);
  const infoById = useMemo(() => { const m = new Map<string, PointInfo>(); for (const ch of current) for (const s of ch.series) for (const [k, v] of seriesInfo(s, byId)) m.set(k, v); return m; }, [current, byId]);
  const chartWidth = Math.max(240, winWidth - 4 * space[4]);
  const words = usePointWords();
  const latest = p.plan.kind === 'test' ? testGroups(p.fresh, '').flatMap((g) => g.tests).find((e) => e.code === findSeries(p.fresh, (p.plan as { code: string }).code)?.markerCode) : undefined;
  const big = p.calm ? typeCalm : reg.type;
  const asPrintedWord = t('trends.words.asPrinted');
  const aboutWord = t('trends.words.about');
  const cardOf = (id: string): DetailCard | null => {
    const pt = current.flatMap((ch) => ch.series).flatMap((s) => resultsOf(s)).find((x) => x.id === id); const i = infoById.get(id);
    if (!pt || !i) return null;
    const d = i.documentId ? docs[i.documentId] : undefined;
    const lab = d ? [d.lab, d.docDate ? dayMonthYear(d.docDate) : null].filter((x): x is string => !!x).join(', ') : '';
    return { point: pt, markerName: i.seriesName, valueText: i.valueText, unit: i.unit, lab: lab || null, docDate: d?.docDate ?? null, reported: i.reported ? { text: i.reported.text, unit: i.reported.unit, printedRange: i.printedRange ? `${i.printedRange.text} ${i.printedRange.unit}` : null } : null, rangeText: isSigned(pt) ? (i.rangeText ? keepSign(t('trends.details.range', { range: pt.refLow === null && pt.refHigh === null ? i.rangeText : `${i.rangeText} ${i.unit}`.trim() })) : null) : pt.unread ? t('trends.details.range', { range: unreadWords(pt.unread, asPrintedWord) }) : i.printedRange && i.rangeText ? [t('trends.details.range', { range: [i.printedRange.text, i.printedRange.unit, asPrintedWord].join(' ') }), i.approxRange ? [aboutWord, i.approxRange].join(' ') : ''].filter(Boolean).join(', ') : i.rangeText ? t('trends.details.range', { range: `${i.rangeText} ${i.unit}` }) : null };
  };
  const wantDocs = (ids: string[]) => {
    const need = [...new Set(ids.map((id) => infoById.get(id)?.documentId).filter((x): x is string => !!x && !docs[x]))];
    if (need.length === 0 || !p.loadDocs) return;
    void p.loadDocs(need).then((list) => { if (list.length > 0) setDocs((d) => ({ ...d, ...Object.fromEntries(list.map((x) => [x.id, x])) })); });
  };
  // without a host that can open the report there is no "See on report" anywhere
  const see = p.onSee ? (id: string, node?: unknown) => { const i = infoById.get(id); if (i) p.onSee?.(i, node); } : undefined;
  // "Add a test" goes with the first chart that draws something: a chart that is only a list takes no other test
  const drawn = current.findIndex((ch) => ch.series.some((s) => s.points.length > 0));
  const addTest = (code: string) => {
    const target = current[drawn]; const s = p.series.find((x) => x.markerCode === code);
    if (target && s) { const r = addSeries(target, s); if (r.ok) setCharts((cs) => cs.map((x, i) => (i === drawn ? r.chart : x))); }
    setAddOpen(false);
  };

  // one test alone has the page of the look; with a second one added the chart needs its legend, its styles of line and its colours
  const one = look && p.plan.kind === 'test' && current.length === 1 && current[0]!.series.length === 1 ? current[0]!.series[0]! : null;
  const addButton = <Button kind="outlined" testID="trend-add" label={p.online ? t('trends.chart.add') : t('trends.offline')} disabled={!p.online} onPress={() => setAddOpen(true)} />;
  const waitingFor = (n: number) => (p.waiting && p.waiting.count > 0 ? <Body testID={`trend-waiting-${n}`} live>{t('trends.chart.waitingMore', { count: p.waiting.count })}</Body> : null);
  return (
    <>
      {one ? <><LookTest series={one} info={infoById} rows={byId} returnFocus={p.returnFocus} onSee={see} onOpen={(...ids) => { setDetails({ ids, n: 1 }); wantDocs(ids); }} actions={drawn === 0 ? addButton : undefined} />{waitingFor(1)}</> : null}
      {latest && !one ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space[2], marginBottom: space[2] }}>
          <View testID="trend-latest" accessible accessibilityLabel={isSigned(latest.latest) ? spokenSigned(latest.latestText, words, unitWords(latest.unit)) : `${latest.latestText} ${unitWords(latest.unit)}`} style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: space[2] }}>
            <Text style={{ color: c.onSurface, fontSize: big.hero.size, lineHeight: big.hero.lineHeight, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{latest.latestText}</Text>
            <Text style={{ color: c.onSurface, fontSize: big.title.size, lineHeight: big.title.lineHeight, fontWeight: '700' }}>{latest.unit}</Text>
          </View>
          {/* design 142: the same pills as this test's row on the list, outside the value's box so TalkBack reads each once; no range line */}
          {latest.verified
            ? <View style={{ flexShrink: 1, maxWidth: '100%' }}><RangeStatus none={!!latest.unread} state={latest.status} size={p.calm ? 'calm' : 'standard'} testId="trend-latest-status" sourceDeleted={latest.latest.sourceDeleted} /></View>
            : <View testID="trend-latest-status" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2], flexShrink: 1, maxWidth: '100%' }}><RangeStatus none={!!latest.unread} hollow state={latest.status} size={p.calm ? 'calm' : 'standard'} testId="trend-latest-pill" sourceDeleted={latest.latest.sourceDeleted} /><StatusChip kind="unverified" size={p.calm ? 'calm' : 'standard'} testId="trend-latest" /></View>}
          {latest.unread ? <Text testID="trend-latest-range" style={{ color: c.onSurface, fontSize: big.body.size, lineHeight: big.body.lineHeight, width: '100%' }}>{keepSign(t('trends.details.range', { range: unreadWords(latest.unread, asPrintedWord) }))}</Text> : null}
        </View>
      ) : null}
      {current.length === 0 ? <Body testID="trend-empty">{t('trends.chart.empty', { test: p.title })}</Body> : null}
      {one ? null : current.map((chart, idx) => {
        const n = idx + 1;
        const names: Record<string, string> = {}; const valueTexts: Record<string, string> = {}; const uw: Record<string, string> = {}; const printed: Record<string, { text: string; unit: string; approx: string | null }> = {};
        for (const s of chart.series) {
          names[s.markerCode] = seriesName(s); uw[s.unit] = unitWords(s.unit);
          for (const pt of s.points) { const i = infoById.get(pt.id); if (i) { valueTexts[pt.id] = i.valueText; if (i.printedRange) printed[pt.id] = { ...i.printedRange, approx: i.approxRange }; } }
        }
        return (
          <View key={n}>
            {current.length > 1 ? <Heading testID={`trend-heading-${n}`}>{chart.series.map((s) => names[s.markerCode]).join(', ')}</Heading> : null}
            <Group padded>
            <TrendChart
              n={n} personName={p.person?.name ?? null} series={chart.series} names={names} valueTexts={valueTexts} unitWords={uw} selected={chart.selectedBandOf ?? chart.series[0]?.markerCode ?? ''}
              view={table[n] ? 'table' : 'chart'} scale={p.calm ? 'calm' : 'standard'} width={chartWidth} online={p.online} printed={printed} onSee={see} onCorrect={p.onCorrect} returnFocus={p.returnFocus}
              onSelect={(code) => setCharts((cs) => cs.map((ch, ci) => (ci === idx ? selectBand(ch, code) : ch)))}
              onOpen={(ids) => { setDetails({ ids, n }); wantDocs(ids); }} onToggleView={() => setTable((tb) => ({ ...tb, [n]: !tb[n] }))}
              actions={idx === drawn ? (p.calm
                ? <Button kind="outlined" testID="trend-more" label={t('trends.chart.moreMenu')} onPress={() => setMoreOpen(true)} />
                : addButton) : undefined}
            />
            </Group>
            {waitingFor(n)}
          </View>
        );
      })}
      {details ? <PointDetails cards={details.ids.map(cardOf).filter((x): x is DetailCard => x !== null)} calm={p.calm} online={p.online} onClose={() => setDetails(null)} onSee={see}
        // the sheet takes the place of the point's details: the two are never on top of each other
        onCorrect={p.onCorrect ? (id) => { setDetails(null); p.onCorrect?.(id); } : undefined} /> : null}
      {addOpen && current[drawn] ? <AddTest chart={current[drawn]} series={p.series} online={p.online} onAdd={addTest} onClose={() => setAddOpen(false)} onOpenOwn={(code) => { setAddOpen(false); p.onOpenOwn(code); }} /> : null}
      {moreOpen ? (
        <Modal transparent animationType="slide" visible onRequestClose={() => setMoreOpen(false)}>
          <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: c.scrim }}>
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
