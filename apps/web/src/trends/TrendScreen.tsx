import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  addSeries, bandLabel, chartOfTest, chartsOfPreset, dashArrayOf, dayMonthYear, layoutChart, markerName, pointSentence, rowsById, selectBand, seriesInfo,
  summaryLine, unitWords, type Chart, type ChartRow, type PointInfo, type PresetKey, type Series,
} from '@fhr/core';
import { DisclaimerFooter } from '../DisclaimerFooter.tsx';
import { PageTitle } from '../Heading.tsx';
import { AddTest } from './AddTest.tsx';
import { PointDetails } from './PointDetails.tsx';
import { TrendChart } from './TrendChart.tsx';
import { TrendTable } from './TrendTable.tsx';
import { presetLabel } from './labels.ts';
import { usePointWords } from './words.ts';

export type TrendPlan = { kind: 'test'; code: string } | { kind: 'preset'; key: PresetKey };

export interface TrendScreenProps {
  plan: TrendPlan; series: Series[]; rows: ChartRow[]; personId: string;
  /** "For Ravi" (own person: "For Asha (you)"); null with one person. The summary line starts with the name only then. */
  person: { name: string; isYou: boolean } | null;
  calm: boolean; online: boolean; wide: boolean;
  /** Values that wait to be checked, for this test or preset; the S5-A11 flow supplies the button. */
  waiting?: { count: number; canConfirm: boolean; onCheck?: () => void };
  onBack: () => void; onOpenOwn: (code: string) => void; onSee?: (p: PointInfo) => void;
  status: 'ready' | 'loading' | 'error' | 'offline'; onRetry: () => void;
}

const PATTERN_CLASS = ['trend-s1', 'trend-s2', 'trend-s3', 'trend-s4', 'trend-s5', 'trend-s6', 'trend-s7', 'trend-s8'];

function Swatch({ index }: { index: number }) {
  const dash = dashArrayOf(index) ?? undefined;
  return (
    <svg className={`trend-swatch-line ${PATTERN_CLASS[index % 8]}`} width="28" height="12" aria-hidden="true" focusable="false"><line x1="1" x2="27" y1="6" y2="6" strokeWidth="3" strokeDasharray={dash} /></svg>
  );
}

function KeyRow({ n }: { n: number }) {
  const { t } = useTranslation();
  const s = 16;
  const shape = (d: string, hollow = false) => <svg className="trend-key-icon" width={s} height={s} viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d={d} className={hollow ? 'trend-hollow' : 'trend-solid'} /></svg>;
  return (
    <ul className="trend-key" data-testid={`trend-key-${n}`} aria-label={t('trends.key.label')}>
      <li>{shape('M8 2a6 6 0 1 0 0.01 0Z')}<span>{t('trends.key.circle')}</span></li>
      <li>{shape('M8 2L14 14L2 14Z')}<span>{t('trends.key.triangleUp')}</span></li>
      <li>{shape('M8 14L14 2L2 2Z')}<span>{t('trends.key.triangleDown')}</span></li>
      <li>{shape('M8 1L15 8L8 15L1 8Z')}<span>{t('trends.key.diamond')}</span></li>
      <li>{shape('M8 2a6 6 0 1 0 0.01 0Z', true)}<span>{t('trends.key.hollow')}</span></li>
      <li><svg className="trend-key-icon trend-badge" width={s} height={s} viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M17 7h-4v1.9h4c1.71 0 3.1 1.39 3.1 3.1 0 1.43-.98 2.63-2.31 2.98l1.46 1.46C20.88 15.61 22 13.95 22 12c0-2.76-2.24-5-5-5zm-1 4h-2.19l2 2H16v-2zM2 4.27l3.11 3.11C3.29 8.12 2 9.91 2 12c0 2.76 2.24 5 5 5h4v-1.9H7c-1.71 0-3.1-1.39-3.1-3.1 0-1.52 1.1-2.79 2.55-3.05L8.73 11H8v2h2.73L13 15.27V17h1.73l4.01 4L20 19.74 3.27 3 2 4.27z" /></svg><span>{t('trends.key.deleted')}</span></li>
    </ul>
  );
}

/** TR-2 (and TR-3 and TR-4 from it): one chart per unit, with the summary, legend, key, band label, the table alternative and the footer last. */
export function TrendScreen(p: TrendScreenProps) {
  const { t } = useTranslation();
  const words = usePointWords();
  const initial = useMemo<Chart[]>(() => (p.plan.kind === 'preset' ? chartsOfPreset(p.plan.key, p.series) : [chartOfTest(p.plan.code, p.series)].filter((c): c is Chart => c !== null)), [p.plan, p.series]);
  const [charts, setCharts] = useState<Chart[]>(initial);
  const [table, setTable] = useState<Record<number, boolean>>({});
  const [details, setDetails] = useState<{ ids: string[]; n: number } | null>(null);
  const [returnFocus, setReturnFocus] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const tableRefs = useRef<Record<number, HTMLTableElement | null>>({});
  const byId = useMemo(() => rowsById(p.rows), [p.rows]);
  // the charts follow the data when it is read again (Try again)
  const current = useMemo(() => charts.map((c) => ({ ...c, series: c.series.map((s) => p.series.find((x) => x.markerCode === s.markerCode) ?? s) })), [charts, p.series]);
  const title = p.plan.kind === 'preset' ? presetLabel(t, p.plan.key) : markerName(p.plan.code);
  const personLine = p.person ? (p.person.isYou ? t('trends.personYou', { name: p.person.name }) : t('trends.person', { name: p.person.name })) : null;
  const first = current[0];
  const openDetails = useCallback((ids: string[], focusId: string, n: number) => { setReturnFocus(null); setDetails({ ids, n }); void focusId; }, []);
  const closeDetails = (focusId: string | null) => { setDetails(null); setReturnFocus(focusId); };
  const lastFocus = useRef<string | null>(null);

  const infoOf = (n: number): Map<string, PointInfo> => {
    const m = new Map<string, PointInfo>();
    for (const s of current[n - 1]?.series ?? []) for (const [k, v] of seriesInfo(s, byId)) m.set(k, v);
    return m;
  };
  const allInfos = useMemo(() => { const m = new Map<string, PointInfo>(); for (const c of current) for (const s of c.series) for (const [k, v] of seriesInfo(s, byId)) m.set(k, v); return m; }, [current, byId]);
  const sentenceOf = (i: PointInfo, s: Series) => {
    const pt = s.points.find((x) => x.id === i.id);
    return pt ? pointSentence(pt, { valueText: i.valueText, unitWords: unitWords(i.unit), words }) : '';
  };

  const addTest = (code: string) => {
    const target = current[0];
    const s = p.series.find((x) => x.markerCode === code);
    if (!target || !s) return;
    const r = addSeries(target, s);
    if (r.ok) setCharts((cs) => [r.chart, ...cs.slice(1)]);
    setAddOpen(false);
  };

  const status = p.status;
  const body: ReactNode = status === 'loading' ? <p data-testid="trend-loading">{t('trends.loading')}</p> : status === 'error' || status === 'offline' ? (
    <div>
      <p data-testid={status === 'offline' ? 'trend-offline' : 'trend-error'} role={status === 'offline' ? undefined : 'alert'}>{status === 'offline' ? t('trends.offline') : t('common.loadFailed')}</p>
      <button type="button" className="btn btn-primary" data-testid="trend-retry" onClick={p.onRetry}>{t('common.tryAgain')}</button>
    </div>
  ) : current.length === 0 ? (
    <p data-testid="trend-empty">{t('trends.chart.empty', { test: title })}</p>
  ) : (
    current.map((chart, idx) => {
      const n = idx + 1;
      const infos = infoOf(n);
      const sentences = new Map<string, string>(); for (const s of chart.series) for (const pt of s.points) { const i = infos.get(pt.id); if (i) sentences.set(pt.id, sentenceOf(i, s)); }
      const names = new Map(chart.series.map((s) => [s.markerCode, markerName(s.markerCode)] as const));
      const selected = chart.selectedBandOf ?? chart.series[0]?.markerCode ?? null;
      const sel = chart.series.find((s) => s.markerCode === selected);
      const lastPt = sel?.points[sel.points.length - 1];
      const selLabel = sel && lastPt ? ((): string => {
        const row = byId.get(lastPt.id);
        const info = infos.get(lastPt.id);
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
      const detailPts = details && details.n === n ? details.ids.map((id) => allInfos.get(id)).filter((x): x is PointInfo => x !== undefined) : [];
      return (
        <section key={n} className="trend-block" aria-labelledby={`trend-heading-${n}`}>
          {current.length > 1 ? <h2 id={`trend-heading-${n}`} data-testid={`trend-heading-${n}`}>{chart.series.map((s) => names.get(s.markerCode)).join(', ')}</h2> : null}
          <p className="trend-summary" id={`trend-summary-${n}`} data-testid={`trend-summary-${n}`}>{summary}</p>
          <p className="note trend-axis-unit" data-testid={`trend-axis-unit-${n}`}>{chart.unit}</p>
          <div className="trend-layout">
            <div className="trend-main">
              <div className="trend-buttons">
                <button
                  type="button" className="btn btn-outlined" data-testid={`trend-list-toggle-${n}`} aria-pressed={showTable}
                  onClick={() => { setTable((tb) => ({ ...tb, [n]: !showTable })); setTimeout(() => { if (!showTable) tableRefs.current[n]?.focus(); else document.querySelector<HTMLElement>(`[data-testid="trend-list-toggle-${n}"]`)?.focus(); }, 0); }}
                >{p.calm ? t('trends.chart.listToggleCalm') : t('trends.chart.listToggle')}</button>
                {n === 1 ? (p.calm
                  ? <button type="button" className="btn btn-outlined" data-testid="trend-more" onClick={() => setMoreOpen(true)}>{t('trends.chart.moreMenu')}</button>
                  : <button type="button" className="btn btn-outlined" data-testid="trend-add" onClick={() => setAddOpen(true)}>{t('trends.chart.add')}</button>) : null}
              </div>
              {showTable
                ? <TrendTable ref={(el) => { tableRefs.current[n] = el; }} n={n} test={chart.series.map((s) => markerName(s.markerCode)).join(', ')} points={chart.series.flatMap((s) => s.points.map((pt) => infos.get(pt.id)!).filter(Boolean))} sentences={sentences} calm={p.calm} online={p.online} onSee={p.onSee} />
                : <TrendChart
                    n={n} series={chart.series} selected={selected} personId={p.personId} calm={p.calm} noRangeWord={words.noRange} infos={infos} sentences={sentences} names={names} summaryId={`trend-summary-${n}`}
                    returnFocusId={returnFocus}
                    onOpen={(ids, focusId) => { lastFocus.current = focusId; openDetails(ids, focusId, n); }}
                  />}
            </div>
            <div className="trend-side">
              <div className="trend-legend" data-testid={`trend-legend-${n}`} role="group" aria-label={t('trends.chart.legend')}>
                {chart.series.map((s, si) => (
                  <button
                    key={s.markerCode} type="button" className="trend-legend-entry" data-testid={`trend-legend-${n}-${s.markerCode}`} aria-pressed={selected === s.markerCode}
                    onClick={() => setCharts((cs) => cs.map((c, ci) => (ci === idx ? selectBand(c, s.markerCode) : c)))}
                  >
                    <Swatch index={si} /><span>{names.get(s.markerCode)}</span>
                  </button>
                ))}
              </div>
              <KeyRow n={n} />
              {p.waiting && p.waiting.count > 0 ? <p className="trend-waiting" data-testid={`trend-waiting-${n}`}>{t('trends.chart.waitingMore', { count: p.waiting.count })}</p> : null}
              {detailPts.length > 0 && p.wide && !p.calm ? (
                <PointDetails points={detailPts} calm={p.calm} online={p.online} panel onClose={() => closeDetails(lastFocus.current)} onSee={p.onSee} />
              ) : null}
            </div>
          </div>
          {selLabel ? <p className="trend-band-label" data-testid={`trend-band-${n}`}>{selLabel}</p> : null}
          {changed ? <p className="note" data-testid={`trend-band-changed-${n}`}>{t('trends.chart.bandChanged', { date: dayMonthYear(changed.fromDate) })}</p> : null}
          {detailPts.length > 0 && !(p.wide && !p.calm) ? <PointDetails points={detailPts} calm={p.calm} online={p.online} panel={false} onClose={() => closeDetails(lastFocus.current)} onSee={p.onSee} /> : null}
        </section>
      );
    })
  );

  return (
    <>
      <button type="button" className="btn btn-outlined btn-back trend-back" data-testid="trend-back" onClick={p.onBack}>{t('common.back')}</button>
      <PageTitle testId="trend-title">{title}</PageTitle>
      {personLine ? <p className="note" data-testid="trend-person">{personLine}</p> : null}
      {body}
      {p.waiting && p.waiting.count > 0 && current.length === 0 ? <p data-testid="trend-waiting-1">{t('trends.chart.waitingOnly', { count: p.waiting.count, test: title })}</p> : null}
      <DisclaimerFooter mode={p.calm ? 'calm' : 'standard'} />
      {addOpen && first ? <AddTest chart={first} series={p.series} online={p.online} onAdd={addTest} onClose={() => setAddOpen(false)} onOpenOwn={(code) => { setAddOpen(false); p.onOpenOwn(code); }} /> : null}
      {moreOpen ? (
        <dialog className="trend-add-sheet" data-testid="trend-more-sheet" ref={(d) => { if (d && !d.open) d.showModal(); }} aria-label={t('trends.chart.moreMenu')} onCancel={(e) => { e.preventDefault(); setMoreOpen(false); }}>
          <div className="trend-details-head">
            <h2>{t('trends.chart.moreMenu')}</h2>
            <button type="button" className="btn btn-outlined trend-close" data-testid="trend-more-close" onClick={() => setMoreOpen(false)}>{t('trends.details.close')}</button>
          </div>
          <button type="button" className="btn btn-outlined" data-testid="trend-add" onClick={() => { setMoreOpen(false); setAddOpen(true); }}>{t('trends.chart.add')}</button>
        </dialog>
      ) : null}
    </>
  );
}
