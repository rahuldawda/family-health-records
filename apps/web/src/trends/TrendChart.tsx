import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  CHART_SIZES, bandLabel, convertedBandLabel, bandSteps, dashArrayOf, dayMonthYear, layoutChart, pointLabel, pointSentence, seriesStyle, statusWord, summaryLine, unitWords as unitWordsOf, fitYearSlot,
  chartNotes, isSigned, keepSign, latestOf, resultsOf, signedOf, signedRange, signedSentence, spokenSigned, unreadWords,
  type Layout, type PlacedPoint, type Point, type Result, type Series,
} from '@fhr/core';
import { newestLineTexts, notDrawnText } from '@fhr/ui';
import { SummaryIcon } from '../summary/Icons.tsx';
import { SignButton } from '../SignButton.tsx';
import { Spoken } from '../Spoken.tsx';
import { RangeStatus, StatusChip } from '../RangeStatus.tsx';
import { wholeUnits } from '../Units.tsx';
import { useWidth } from './useSize.ts';
import { useTableFit } from './useTableFit.ts';
import { usePointWords } from './words.ts';

// The link_off icon (Material Symbols, as in RangeStatus), drawn at 16 px beside a point whose source was deleted.
const LINK_OFF = 'M17 7h-4v1.9h4c1.71 0 3.1 1.39 3.1 3.1 0 1.43-.98 2.63-2.31 2.98l1.46 1.46C20.88 15.61 22 13.95 22 12c0-2.76-2.24-5-5-5zm-1 4h-2.19l2 2H16v-2zM2 4.27l3.11 3.11C3.29 8.12 2 9.91 2 12c0 2.76 2.24 5 5 5h4v-1.9H7c-1.71 0-3.1-1.39-3.1-3.1 0-1.52 1.1-2.79 2.55-3.05L8.73 11H8v2h2.73L13 15.27V17h1.73l4.01 4L20 19.74 3.27 3 2 4.27z';

export const shapeText = (p: Pick<PlacedPoint, 'kind' | 'hollow' | 'badge'>): string => [p.kind, p.hollow ? 'hollow' : 'solid', ...(p.badge ? ['badge'] : [])].join(' ');

/**
 * The tooltip after the pointer leaves the chart: that of the point that has the focus, if one has it. The pointer also "leaves" when the page scrolls or
 * reflows under a mouse nobody is touching (Tab to a point does that), so leaving must not close what focus shows. A tooltip closed with Escape stays closed.
 */
export const tipAfterPointerLeaves = (tip: string | null, focusedPoint: string | null): string | null => (tip === null ? null : focusedPoint);

/** The path of one marker shape centred on (x, y), `s` wide. */
export function markerPath(kind: PlacedPoint['kind'], x: number, y: number, s: number): string {
  const h = s / 2;
  if (kind === 'triangle-up') return `M${x} ${y - h}L${x + h} ${y + h}L${x - h} ${y + h}Z`;
  if (kind === 'triangle-down') return `M${x} ${y + h}L${x + h} ${y - h}L${x - h} ${y - h}Z`;
  if (kind === 'diamond') return `M${x} ${y - h - 1}L${x + h + 1} ${y}L${x} ${y + h + 1}L${x - h - 1} ${y}Z`;
  return `M${x - h} ${y}a${h} ${h} 0 1 0 ${s} 0a${h} ${h} 0 1 0 ${-s} 0Z`;
}


export interface TrendChartProps {
  /** The chart's number (ids end in it). */
  n: number;
  /** The person's name when two or more people can be chosen (the summary starts with it); null otherwise. */
  personName: string | null;
  series: Series[];
  /** Marker code to test name. */
  names: Record<string, string>;
  /** Point id to the text of its value as shown ("142"). */
  valueTexts: Record<string, string>;
  /** Unit to words ("mg/dL" to "milligrams per decilitre"). */
  unitWords: Record<string, string>;
  /** The series that owns the band. */
  selected: string;
  view: string;
  scale: string;
  /** Width of the chart area in px. */
  width: number;
  onSelect: (code: string) => void;
  /** One id, or every id of a stack. */
  onOpen: (ids: string[]) => void;
  onToggleView: () => void;
  /** After the toggle button (the host's "Add a test"). */
  actions?: ReactNode;
  /** Under the legend (the point details panel at 1280). */
  panel?: ReactNode;
  /** The point focus goes back to after the details close. */
  returnFocusId?: string | null;
  online?: boolean;
  onSee?: (pointId: string) => void;
  /** STORY-114: the values that were corrected. */
  corrected?: ReadonlySet<string>;
  /** STORY-127: the values that were typed in by hand. */
  typed?: ReadonlySet<string>;
  /** STORY-114: "Correct" on each row of the list, with its spoken name. Only for a person who may correct. */
  onCorrect?: (pointId: string) => void;
  correctLabel?: (pointId: string) => string;
  /** The printed range when the report's unit differed, by point id (the band label then says so). */
  printed?: Record<string, { text: string; unit: string; approx?: string | null }>;
  /** "Reported as 3.7 mmol/L" (and the printed range) by point id, for the tooltip. */
  reportedTexts?: Record<string, string>;
}

const sIndex = (i: number): number => (i % 8) + 1;

function Swatch({ index }: { index: number }) {
  const dash = dashArrayOf(index) ?? undefined;
  return (
    <svg className={`trend-swatch-line trend-s${sIndex(index)}`} width="28" height="12" aria-hidden="true" focusable="false"><line x1="1" x2="27" y1="6" y2="6" strokeWidth="3" strokeDasharray={dash} /></svg>
  );
}

function KeyRow({ n }: { n: number }) {
  const { t } = useTranslation();
  const shape = (d: string, hollow = false) => <svg className="trend-key-icon" width={16} height={16} viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d={d} className={hollow ? 'trend-hollow' : 'trend-solid'} /></svg>;
  return (
    <ul className="trend-key" data-testid={`trend-key-${n}`} aria-label={t('trends.key.label')}>
      <li>{shape('M8 2a6 6 0 1 0 0.01 0Z')}<span>{t('trends.key.circle')}</span></li>
      <li>{shape('M8 2L14 14L2 14Z')}<span>{t('trends.key.triangleUp')}</span></li>
      <li>{shape('M8 14L14 2L2 2Z')}<span>{t('trends.key.triangleDown')}</span></li>
      <li>{shape('M8 1L15 8L8 15L1 8Z')}<span>{t('trends.key.diamond')}</span></li>
      <li>{shape('M8 2a6 6 0 1 0 0.01 0Z', true)}<span>{t('trends.key.hollow')}</span></li>
      <li><svg className="trend-key-icon trend-badge" width={16} height={16} viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d={LINK_OFF} /></svg><span>{t('trends.key.deleted')}</span></li>
    </ul>
  );
}

/** A line-end name that larger text makes wider than the plot would be cut at its left; the legend under the chart names the line, so it is left out. At the default size every name is drawn. */
const endLabelFits = (name: string, textPx: number, basePx: number, plotWidth: number): boolean => textPx <= basePx || name.length * textPx * 0.6 + 20 <= plotWidth;

/**
 * One chart of a trend (ADR-011 option A): the summary line, the chart as one SVG (real text, real focus, no canvas, no animation, no inline style) or its table alternative, the legend,
 * the key row and the band label. Geometry is core's; this only draws it.
 */
export function TrendChart(p: TrendChartProps) {
  const { t } = useTranslation();
  const words = usePointWords();
  const calm = p.scale === 'calm';
  const scaleName: 'standard' | 'calm' = calm ? 'calm' : 'standard';
  const sizes = CHART_SIZES[scaleName];
  const [mainRef, mainWidth] = useWidth<HTMLDivElement>(p.width);
  // the person's text size (1rem against the default 16 px): SVG text is in px, so it is scaled here
  const [remRef, rem] = useWidth<HTMLSpanElement>(16);
  const textScale = rem / 16;
  const textPx = sizes.text * textScale;
  const height = (calm ? (mainWidth < 700 ? 320 : 360) : mainWidth >= 900 ? 420 : mainWidth >= 680 ? 360 : 280) + Math.round((textPx - sizes.text) * 6);
  const pad = Math.ceil(sizes.hit / 2);
  // the years and the value ticks do not depend on the width of the plot
  const base = useMemo(() => layoutChart(p.series, { width: mainWidth, height, pxPerYear: 56, scale: scaleName, selected: p.selected }), [p.series, mainWidth, height, scaleName, p.selected]);
  // at larger text the value axis takes only what its longest number needs, so the plot keeps its room
  const axisChars = textScale > 1 ? Math.max(...base.axis.ticks.map((tk) => String(tk.value).length)) + 1 : 6;
  const axisWidth = Math.ceil(axisChars * textPx * 0.6) + 8;
  const available = Math.max(120, mainWidth - axisWidth);
  const slot = fitYearSlot(available, base.years.length, pad, textPx);
  const layout: Layout = useMemo(() => layoutChart(p.series, { width: available, height, pxPerYear: slot, scale: scaleName, textScale, selected: p.selected }), [p.series, available, height, slot, scaleName, textScale, p.selected]);
  const fullWidth = layout.scrollWidth + 2 * pad;
  const scrolls = layout.years.length > 0 && fullWidth > available + 0.5;
  const scrollRef = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => { const el = scrollRef.current; if (el && scrolls) el.scrollLeft = el.scrollWidth; }, [scrolls, fullWidth, p.series, p.view]);
  const move = (dir: -1 | 1) => { const el = scrollRef.current; if (el) el.scrollBy({ left: dir * Math.max(slot, el.clientWidth - pad), behavior: 'auto' }); };

  const many = p.series.length > 1;
  const pointById = useMemo(() => new Map(p.series.flatMap((s) => resultsOf(s).map((pt) => [pt.id, { pt, s }] as const))), [p.series]);
  const valueOf = (pt: Point): string => p.valueTexts[pt.id] ?? String(pt.value);
  const unitW = (u: string): string => p.unitWords[u] ?? unitWordsOf(u);
  // a printed range that decides nothing: "No range on report" would not be true beside its diamond (the point's sentence says the printed words)
  const unreadPoint = (id: string): boolean => { const e = pointById.get(id); return !!e && !isSigned(e.pt) && !!e.pt.unread; };
  const sentenceOf = (id: string): string => {
    const e = pointById.get(id);
    if (!e) return '';
    if (isSigned(e.pt)) return signedSentence({ ...e.pt, corrected: p.corrected?.has(id) === true }, { unitWords: unitW(e.pt.unit), words, ...(many ? { markerName: p.names[e.s.markerCode] ?? e.s.markerCode } : {}) });
    const pr = p.printed?.[e.pt.id];
    const o = { valueText: valueOf(e.pt), unitWords: unitW(e.pt.unit), words, ...(pr ? { converted: { printed: { text: pr.text, unit: pr.unit }, approx: pr.approx ?? null } } : {}) };
    const pt = { ...e.pt, corrected: p.corrected?.has(id) === true };
    return many ? pointLabel(pt, { ...o, markerName: p.names[e.s.markerCode] ?? e.s.markerCode }) : pointSentence(pt, o);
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

  // roving tabindex: one Tab stop for the whole chart
  const order = useMemo(() => layout.points.slice().sort((a, b) => a.seriesIndex - b.seriesIndex || (a.date < b.date ? -1 : a.date > b.date ? 1 : a.offset - b.offset)), [layout.points]);
  const latestOfFirst = useMemo(() => { const own = order.filter((q) => q.seriesIndex === 0); return own[own.length - 1]?.id ?? order[0]?.id ?? null; }, [order]);
  const [activeRaw, setActive] = useState<string | null>(null);
  const active = activeRaw && order.some((q) => q.id === activeRaw) ? activeRaw : latestOfFirst;
  const [tip, setTip] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const focusPoint = (id: string) => { setActive(id); svgRef.current?.querySelector<SVGElement>(`[data-point="${CSS.escape(id)}"]`)?.focus(); };
  useEffect(() => { if (p.returnFocusId) svgRef.current?.querySelector<SVGElement>(`[data-point="${CSS.escape(p.returnFocusId)}"]`)?.focus(); }, [p.returnFocusId]);
  const focusedPoint = (): string | null => (svgRef.current?.contains(document.activeElement) ? document.activeElement?.getAttribute('data-point') ?? null : null);
  const stackOf = (q: PlacedPoint) => layout.stacks.find((s) => s.markerCode === q.markerCode && s.ids.includes(q.id));
  const open = (q: PlacedPoint) => { const st = stackOf(q); p.onOpen(st ? st.ids : [q.id]); };
  const onKey = (e: ReactKeyboardEvent<SVGGElement>, q: PlacedPoint) => {
    const own = order.filter((x) => x.seriesIndex === q.seriesIndex);
    const at = own.findIndex((x) => x.id === q.id);
    let target: PlacedPoint | undefined;
    if (e.key === 'ArrowRight') target = own[Math.min(own.length - 1, at + 1)];
    else if (e.key === 'ArrowLeft') target = own[Math.max(0, at - 1)];
    else if (e.key === 'Home') target = own[0];
    else if (e.key === 'End') target = own[own.length - 1];
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      const idx = [...new Set(order.map((x) => x.seriesIndex))].sort((a, b) => a - b);
      const si = idx[idx.indexOf(q.seriesIndex) + (e.key === 'ArrowDown' ? 1 : -1)];
      if (si !== undefined) target = order.filter((x) => x.seriesIndex === si).sort((a, b) => Math.abs(a.x - q.x) - Math.abs(b.x - q.x))[0];
    } else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(q); return; }
    else if (e.key === 'Escape') { setTip(null); return; }
    else return;
    e.preventDefault();
    if (target) { focusPoint(target.id); setTip(target.id); }
  };
  useEffect(() => {
    if (!tip) return;
    const on = (e: KeyboardEvent) => { if (e.key === 'Escape') setTip(null); };
    document.addEventListener('keydown', on);
    return () => document.removeEventListener('keydown', on);
  }, [tip]);
  const tipRef = useRef<HTMLDivElement | null>(null);
  const tipPoint = tip ? layout.points.find((q) => q.id === tip) : undefined;
  // The tooltip sits under the chart, centred on its point, so it never hides a line or a value; kept inside the chart's width by its measured width.
  useLayoutEffect(() => {
    const el = tipRef.current; const box = scrollRef.current; const chart = el?.parentElement;
    if (!el || !box || !chart || !tipPoint) return;
    const x = box.getBoundingClientRect().left - chart.getBoundingClientRect().left + tipPoint.x + pad - box.scrollLeft;
    el.style.left = `${Math.max(0, Math.min(x - el.offsetWidth / 2, chart.clientWidth - el.offsetWidth))}px`;
  });
  const bandSelected = layout.bands.filter((b) => b.low !== null || b.high !== null);
  const tableRef = useRef<HTMLTableElement | null>(null);
  const toggleRef = useRef<HTMLButtonElement | null>(null);
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) { firstRender.current = false; return; }
    if (p.view === 'table') tableRef.current?.focus(); else toggleRef.current?.focus();
  }, [p.view]);
  // with nothing to draw the table is the chart: no toggle, legend or key
  const showTable = p.view === 'table' || notes.nothingDrawn;
  // "Source" says where a value came from: it has something to say only with a way to the report (onSee, v1.1) or a deleted source
  const sourceColumn = !!p.onSee || p.series.some((s) => resultsOf(s).some((pt) => pt.sourceDeleted));
  // STORY-114: "Correct" stands under "See on report" in the last column (CORRECTIONS section 2)
  const correctOf = (id: string) => (p.onCorrect ? (
    <>
      <button type="button" className="btn btn-outlined trend-correct" data-testid={`trend-row-change-${id}`} aria-label={p.correctLabel?.(id)} aria-disabled={p.online === false ? 'true' : undefined} onClick={() => { if (p.online !== false) p.onCorrect?.(id); }}>{t('changes.correct')}</button>
      {p.online === false ? <span className="note trend-correct-offline">{t('changes.offline')}</span> : null}
    </>
  ) : null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  useTableFit(wrapRef, showTable);

  return (
    <section className="trend-block">
      <span ref={remRef} className="trend-rem" aria-hidden="true" />
      <p className="trend-summary" id={`trend-summary-${p.n}`} data-testid={`trend-summary-${p.n}`}><Spoken spoken={summarySpoken}>{wholeUnits(summary)}</Spoken></p>
      {newestLines.map((l) => (
        <p key={l.key} className="trend-note" data-testid={`trend-newest-${p.n}-${l.key}`}><SummaryIcon name="info" id={`trend-newest-${p.n}-${l.key}-icon-info`} /><span><Spoken spoken={l.spoken}>{wholeUnits(l.visible)}</Spoken></span></p>
      ))}
      {notes.notDrawn && !showTable ? (
        <p className="trend-note" data-testid={`trend-notdrawn-${p.n}`}><SummaryIcon name="info" id={`trend-notdrawn-${p.n}-icon-info`} /><span>{notDrawnText((key, vars) => t(key, vars), notes.notDrawn)}</span></p>
      ) : null}
      {notes.nothingDrawn ? (
        <p className="trend-note" data-testid={`trend-nochart-${p.n}`}><SummaryIcon name="info" id={`trend-nochart-${p.n}-icon-info`} /><span>{t('trends.notDrawn.all')}</span></p>
      ) : <p className="note trend-axis-unit" data-testid={`trend-axis-unit-${p.n}`}>{wholeUnits(p.series[0]?.unit ?? '')}</p>}
      <div className="trend-layout">
        <div className="trend-main" ref={mainRef}>
          {showTable && !notes.nothingDrawn ? (
            <div className="trend-buttons">
              <button type="button" ref={toggleRef} className="btn btn-outlined" data-testid={`trend-list-toggle-${p.n}`} onClick={p.onToggleView}>{calm ? t('trends.chart.chartToggleCalm') : t('trends.chart.chartToggle')}</button>
              {p.actions}
          </div>
          ) : null}
          {showTable ? (
            <div className="trend-table-wrap" ref={wrapRef}>
              <table ref={tableRef} tabIndex={-1} className="trend-table" data-testid={`trend-table-${p.n}`}>
                <caption>{wholeUnits(t('trends.table.caption', { test: p.series.map((s) => p.names[s.markerCode] ?? s.markerCode).join(', ') }))}</caption>
                <thead>
                  <tr><th scope="col">{t('trends.table.date')}</th><th scope="col">{t('trends.table.value')}</th><th scope="col">{t('trends.table.unit')}</th><th scope="col">{t('trends.table.status')}</th><th scope="col">{t('trends.table.range')}</th>{sourceColumn ? <th scope="col">{t('trends.table.source')}</th> : p.onCorrect ? <th scope="col"><span className="visually-hidden">{t('changes.correct')}</span></th> : null}</tr>
                </thead>
                <tbody>
                  {p.series.flatMap((s) => resultsOf(s).map((pt) => ({ pt, s }))).map(({ pt, s }) => (
                    <tr key={pt.id} data-testid={`trend-row-${pt.id}`} aria-label={sentenceOf(pt.id)}>
                      <td data-label={t('trends.table.date')}>{dayMonthYear(pt.date)}</td>
                      <td className="trend-valuecell" data-label={t('trends.table.value')}>
                        {many ? <span className="note">{wholeUnits(p.names[s.markerCode] ?? s.markerCode)} </span> : null}
                        {isSigned(pt) ? (
                          <span className="trend-signed">
                            <Spoken spoken={spokenSigned(pt.text, words, unitW(pt.unit))}>{pt.text}</Spoken>
                            <span className="note trend-nochart-note" data-testid={`trend-row-nochart-${pt.id}`}>{t('trends.table.notDrawn')}</span>
                          </span>
                        ) : valueOf(pt)}
                      </td>
                      <td data-label={t('trends.table.unit')}>{wholeUnits(pt.unit)}</td>
                      <td className="trend-cell-may-be-empty" data-label={t('trends.table.status')}>
                        {!isSigned(pt) && pt.unread && !pt.sourceDeleted && pt.verified && !p.corrected?.has(pt.id) && !p.typed?.has(pt.id) ? null : <div className="trend-statuses">
                          <RangeStatus none={!isSigned(pt) && !!pt.unread} state={pt.status} size={calm ? 'calm' : 'standard'} testId={`trend-table-status-${pt.id}`} sourceDeleted={pt.sourceDeleted} deletedIds={{ chip: `trend-table-source-${pt.id}-chip-sourceDeleted` }} />
                          {!pt.verified ? <StatusChip kind="unverified" size={calm ? 'calm' : 'standard'} testId={`trend-table-status-${pt.id}`} /> : null}
                          {p.typed?.has(pt.id) ? <StatusChip kind="typed" size={calm ? 'calm' : 'standard'} testId={`trend-table-status-${pt.id}`} /> : null}
                          {p.corrected?.has(pt.id) ? <StatusChip kind="corrected" size={calm ? 'calm' : 'standard'} testId={`trend-table-status-${pt.id}`} /> : null}
                        </div>}
                      </td>
                      <td className="trend-cell-may-be-empty" data-label={t('trends.table.range')}>{!isSigned(pt) && pt.unread ? <span>{wholeUnits(keepSign(unreadWords(pt.unread, words.asPrinted)))}</span> : pt.status === 'no_range' ? null : <span>{wholeUnits(isSigned(pt) ? signedRange(pt, words) ?? '' : p.printed?.[pt.id] ? `${p.printed[pt.id]!.text} ${p.printed[pt.id]!.unit}` : bandText(pt, words))}</span>}</td>
                      {sourceColumn ? (
                        <td className="trend-source" data-label={t('trends.table.source')}>
                          {/* one box for both, so that in a card they stand under each other in the value's place */}
                          <div className="trend-source-acts">
                            {pt.sourceDeleted ? null : p.onSee ? <button type="button" className="btn btn-outlined trend-see" data-testid={`trend-row-see-${pt.id}`} aria-disabled={p.online === false ? 'true' : undefined} aria-label={p.online === false ? undefined : t('reports.values.seeName', { test: p.names[s.markerCode] ?? s.markerCode, date: dayMonthYear(pt.date) })} onClick={() => { if (p.online !== false) p.onSee?.(pt.id); }}>{p.online === false ? t('trends.offline') : t('trends.table.see')}</button> : null}
                            {correctOf(pt.id)}
                          </div>
                        </td>
                      ) : p.onCorrect ? <td className="trend-change">{correctOf(pt.id)}</td> : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <>
              <div className="trend-chart" data-testid={`trend-chart-${p.n}`} role="group" aria-labelledby={`trend-summary-${p.n}`} onMouseLeave={() => setTip((tip) => tipAfterPointerLeaves(tip, focusedPoint()))} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setTip(null); }}>
                <div className="trend-plot">
                  <svg className="trend-axis" width={axisWidth} height={height} aria-hidden="true" focusable="false">
                    {layout.axis.ticks.map((tk) => <text key={tk.value} className="trend-text" x={axisWidth - 4} y={tk.y} textAnchor="end" dominantBaseline="middle" fontSize={textPx}>{tk.value}</text>)}
                  </svg>
                  <div className="trend-scroll-wrap">
                    <div className="trend-scroll" ref={scrollRef} {...(scrolls ? { 'data-testid': `trend-scroll-${p.n}`, role: 'region', 'aria-label': t('trends.chart.scroll'), tabIndex: 0 } : {})}>
                      <svg ref={svgRef} className="trend-svg" width={fullWidth} height={height} viewBox={`0 0 ${fullWidth} ${height}`} focusable="false">
                        <g transform={`translate(${pad} 0)`}>
                          {layout.axis.ticks.map((tk) => <line key={tk.value} className="trend-grid" x1={-pad} x2={layout.scrollWidth + pad} y1={tk.y} y2={tk.y} />)}
                          {layout.yearTicks.map((y) => (
                            <g key={y.year}>
                              <line className="trend-grid" x1={y.x} x2={y.x} y1={layout.plot.top} y2={layout.plot.bottom} />
                              <text className="trend-text" x={y.center} y={layout.plot.bottom + textPx + 6} textAnchor="middle" fontSize={textPx}>{y.year}</text>
                            </g>
                          ))}
                          {bandSelected.map((b, i) => (
                            <g key={b.fromDate} data-testid={`trend-band-step-${p.n}-${i}`}>
                              <rect className="trend-band" x={b.x} y={Math.min(b.top, b.bottom)} width={b.width} height={Math.abs(b.bottom - b.top)} />
                              {b.yHigh !== null ? <line className="trend-band-edge" x1={b.x} x2={b.x + b.width} y1={b.yHigh} y2={b.yHigh} strokeDasharray="4 3" /> : null}
                              {b.yLow !== null ? <line className="trend-band-edge" x1={b.x} x2={b.x + b.width} y1={b.yLow} y2={b.yLow} strokeDasharray="4 3" /> : null}
                            </g>
                          ))}
                          {p.series.map((s, si) => {
                            const segs = layout.segments.filter((g) => g.seriesIndex === si);
                            const solid = segs.filter((g) => !g.dashed).map((g) => `M${g.x1} ${g.y1}L${g.x2} ${g.y2}`).join('');
                            const hollow = segs.filter((g) => g.dashed).map((g) => `M${g.x1} ${g.y1}L${g.x2} ${g.y2}`).join('');
                            return (
                              <g key={s.markerCode} className={`trend-s${sIndex(si)}`} data-pattern={seriesStyle(si).pattern}>
                                <path className="trend-line" data-testid={`trend-line-${p.n}-${s.markerCode}`} d={solid} strokeWidth={sizes.line} strokeDasharray={dashArrayOf(si) ?? undefined} fill="none" />
                                <path className="trend-line trend-line-unverified" data-testid={`trend-line-unverified-${p.n}-${s.markerCode}`} d={hollow} strokeWidth={sizes.line} strokeDasharray="3 3" fill="none" />
                              </g>
                            );
                          })}
                          {layout.stacks.map((st) => (
                            <rect key={`${st.markerCode}-${st.date}`} className="trend-stack" data-testid={`trend-stack-${p.n}-${st.date}`} role="presentation" x={st.hit.x} y={st.hit.y} width={st.hit.w} height={st.hit.h} onClick={() => p.onOpen(st.ids)} />
                          ))}
                          {order.map((q) => {
                            const stacked = stackOf(q) !== undefined;
                            const half = sizes.marker / 2;
                            return (
                              <g
                                key={q.id} className={`trend-point trend-s${sIndex(q.seriesIndex)}${q.kind === 'diamond' ? ' trend-noRange' : ''}`} data-testid={`trend-point-${q.id}`} data-point={q.id}
                                role="button" tabIndex={active === q.id ? 0 : -1} aria-label={sentenceOf(q.id)}
                                onKeyDown={(e) => onKey(e, q)} onFocus={() => { setActive(q.id); setTip(q.id); }} onMouseEnter={() => setTip(q.id)} onClick={() => open(q)}
                              >
                                <rect className="trend-hit" x={q.hit.x} y={q.hit.y} width={q.hit.w} height={q.hit.h} pointerEvents={stacked ? 'none' : 'all'} />
                                <path className={q.hollow ? 'trend-marker trend-hollow' : 'trend-marker trend-solid'} d={markerPath(q.kind, q.x, q.y, sizes.marker)} />
                                {q.badge ? <g className="trend-badge" transform={`translate(${q.x + half - 2} ${q.y - half - 14}) scale(${sizes.badge / 24})`}><path d={LINK_OFF} /></g> : null}
                                <text className="trend-shape" data-testid={`trend-shape-${q.id}`} aria-hidden="true" x={q.x} y={q.y}>{shapeText(q)}</text>
                              </g>
                            );
                          })}
                          {order.filter((q) => q.kind === 'diamond' && !unreadPoint(q.id)).map((q) => <text key={q.id} className="trend-text trend-norange" data-testid={`trend-norange-${q.id}`} x={q.x} y={q.y - sizes.marker - 8} textAnchor="middle" fontSize={textPx}>{words.noRange}</text>)}
                          {/* one line needs no name on it: its name is over the chart */ layout.endLabels.filter((l) => p.series.length > 1 && endLabelFits(p.names[l.markerCode] ?? l.markerCode, textPx, sizes.text, available)).map((l) => (
                            <g key={l.markerCode} className={`trend-s${sIndex(l.seriesIndex)}`}>
                              <rect className="trend-swatch" x={l.x + 8} y={l.y - 5} width={10} height={10} />
                              <text className="trend-text" data-testid={`trend-endlabel-${p.n}-${l.markerCode}`} x={l.x + 4} y={l.y} textAnchor="end" dominantBaseline="middle" fontSize={textPx}>{p.names[l.markerCode] ?? l.markerCode}</text>
                            </g>
                          ))}
                        </g>
                      </svg>
                    </div>
                  </div>
                </div>
                {tipPoint ? <div className="trend-tooltip" ref={tipRef} role="tooltip" data-testid="trend-tooltip">{wholeUnits(sentenceOf(tipPoint.id))}{p.reportedTexts?.[tipPoint.id] ? <><br />{wholeUnits(p.reportedTexts[tipPoint.id]!)}</> : null}</div> : null}
              </div>
              {scrolls ? (
                <div className="trend-moves">
                  <SignButton sign="back" name={t('trends.chart.earlier')} calm={calm} className="btn btn-outlined trend-move" testId={`trend-earlier-${p.n}`} onPress={() => move(-1)} />
                  <SignButton sign="on" name={t('trends.chart.later')} calm={calm} className="btn btn-outlined trend-move" testId={`trend-later-${p.n}`} onPress={() => move(1)} />
                </div>
              ) : null}
              {selLabel ? <p className="trend-band-label" data-testid={`trend-band-${p.n}`}>{wholeUnits(selLabel)}</p> : null}
              {changed ? <p className="note" data-testid={`trend-band-changed-${p.n}`}>{t('trends.chart.bandChanged', { date: dayMonthYear(changed.fromDate) })}</p> : null}
            </>
          )}
        </div>
        {notes.nothingDrawn ? null : (
        <div className="trend-side">
          <div className="trend-legend" data-testid={`trend-legend-${p.n}`} role="group" aria-label={t('trends.chart.legend')}>
            {p.series.map((s, si) => (
              <button key={s.markerCode} type="button" className="trend-legend-entry" data-testid={`trend-legend-${p.n}-${s.markerCode}`} aria-pressed={s.markerCode === (sel?.markerCode ?? '')} onClick={() => p.onSelect(s.markerCode)}>
                <Swatch index={si} /><span>{wholeUnits(p.names[s.markerCode] ?? s.markerCode)}</span>{s.points.length === 0 && signedOf(s).length === 0 ? <span>{t('trends.chart.noResults')}</span> : null}
              </button>
            ))}
          </div>
          {showTable ? null : (
            <div className="trend-buttons">
            <button type="button" ref={toggleRef} className="btn btn-outlined" data-testid={`trend-list-toggle-${p.n}`} aria-pressed={showTable} onClick={p.onToggleView}>{calm ? t('trends.chart.listToggleCalm') : t('trends.chart.listToggle')}</button>
            {p.actions}
          </div>
          )}
          {p.panel}
          <KeyRow n={p.n} />
        </div>
        )}
      </div>
    </section>
  );
}

function bandText(pt: Point, w: ReturnType<typeof usePointWords>): string {
  const b = pt.band;
  if (!b) return '';
  if (b.low !== null && b.high !== null) return `${b.low} ${w.to} ${b.high}`;
  if (b.high !== null) return `${w.under} ${b.high}`;
  return b.low !== null ? `${w.over} ${b.low}` : '';
}
