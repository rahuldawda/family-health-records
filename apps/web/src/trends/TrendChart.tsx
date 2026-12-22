import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { CHART_SIZES, dashArrayOf, layoutChart, seriesStyle, yearSlot, type Layout, type PlacedPoint, type PointInfo, type Series } from '@fhr/core';
import { useWidth } from './useSize.ts';

// The link_off icon (Material Symbols, as in RangeStatus), drawn at 16 px beside a point whose source was deleted.
const LINK_OFF = 'M17 7h-4v1.9h4c1.71 0 3.1 1.39 3.1 3.1 0 1.43-.98 2.63-2.31 2.98l1.46 1.46C20.88 15.61 22 13.95 22 12c0-2.76-2.24-5-5-5zm-1 4h-2.19l2 2H16v-2zM2 4.27l3.11 3.11C3.29 8.12 2 9.91 2 12c0 2.76 2.24 5 5 5h4v-1.9H7c-1.71 0-3.1-1.39-3.1-3.1 0-1.52 1.1-2.79 2.55-3.05L8.73 11H8v2h2.73L13 15.27V17h1.73l4.01 4L20 19.74 3.27 3 2 4.27z';

export const shapeText = (p: Pick<PlacedPoint, 'kind' | 'hollow' | 'badge'>): string => [p.kind, p.hollow ? 'hollow' : 'solid', ...(p.badge ? ['badge'] : [])].join(' ');

/** The path of one marker shape centred on (x, y), `s` wide. */
export function markerPath(kind: PlacedPoint['kind'], x: number, y: number, s: number): string {
  const h = s / 2;
  if (kind === 'triangle-up') return `M${x} ${y - h}L${x + h} ${y + h}L${x - h} ${y + h}Z`;
  if (kind === 'triangle-down') return `M${x} ${y + h}L${x + h} ${y - h}L${x - h} ${y - h}Z`;
  if (kind === 'diamond') return `M${x} ${y - h - 1}L${x + h + 1} ${y}L${x} ${y + h + 1}L${x - h - 1} ${y}Z`;
  return `M${x - h} ${y}a${h} ${h} 0 1 0 ${s} 0a${h} ${h} 0 1 0 ${-s} 0Z`;
}

export interface TrendChartProps {
  n: number; series: Series[]; selected: string | null; personId: string; calm: boolean; noRangeWord: string;
  infos: Map<string, PointInfo>; sentences: Map<string, string>; names: Map<string, string>; summaryId: string;
  /** Opens the details for these points (a stack opens all of its points); `focusId` is the point focus returns to. */
  onOpen: (ids: string[], focusId: string) => void;
  /** Where focus goes back to after the details close. */
  returnFocusId?: string | null;
}

const sIndex = (i: number): number => (i % 8) + 1;

/** The chart as one SVG (ADR-011 option A): real text, real focus, no canvas, no animation, no inline style. Geometry is core's; this only draws it. */
export function TrendChart(p: TrendChartProps) {
  const { t } = useTranslation();
  const [wrapRef, wrapWidth, winWidth] = useWidth<HTMLDivElement>();
  const sizes = CHART_SIZES[p.calm ? 'calm' : 'standard'];
  const height = p.calm ? (winWidth < 768 ? 320 : 360) : winWidth >= 1280 ? 420 : winWidth >= 768 ? 360 : 280;
  const axisWidth = Math.ceil(6 * sizes.text * 0.6) + 8;
  const available = Math.max(120, wrapWidth - axisWidth);
  const years = useMemo(() => layoutChart(p.series, { width: available, height, pxPerYear: 56, scale: p.calm ? 'calm' : 'standard', personId: p.personId, selected: p.selected }).years.length, [p.series, available, height, p.calm, p.personId, p.selected]);
  const slot = yearSlot(available, years);
  // Calm at 1280 keeps one column; the slot rule is the same.
  const layout: Layout = useMemo(() => layoutChart(p.series, { width: available, height, pxPerYear: slot, scale: p.calm ? 'calm' : 'standard', personId: p.personId, selected: p.selected }), [p.series, available, height, slot, p.calm, p.personId, p.selected]);
  const scrolls = layout.scrollWidth > available + 0.5;
  const scrollRef = useRef<HTMLDivElement | null>(null);
  // opens at the latest results
  useLayoutEffect(() => { const el = scrollRef.current; if (el && scrolls) el.scrollLeft = el.scrollWidth; }, [scrolls, layout.scrollWidth, p.series]);
  const move = (dir: -1 | 1) => { const el = scrollRef.current; if (el) el.scrollBy({ left: dir * Math.max(120, el.clientWidth - 56), behavior: 'auto' }); };

  // roving tabindex: one Tab stop for the whole chart
  const order = useMemo(() => layout.points.slice().sort((a, b) => a.seriesIndex - b.seriesIndex || (a.date < b.date ? -1 : a.date > b.date ? 1 : a.offset - b.offset)), [layout.points]);
  const latestOfFirst = useMemo(() => { const own = order.filter((q) => q.seriesIndex === 0); return own[own.length - 1]?.id ?? order[0]?.id ?? null; }, [order]);
  const [activeRaw, setActive] = useState<string | null>(null);
  const active = activeRaw && order.some((q) => q.id === activeRaw) ? activeRaw : latestOfFirst;
  const [tip, setTip] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const focusPoint = (id: string) => { setActive(id); svgRef.current?.querySelector<SVGElement>(`[data-point="${CSS.escape(id)}"]`)?.focus(); };
  useEffect(() => { if (p.returnFocusId) svgRef.current?.querySelector<SVGElement>(`[data-point="${CSS.escape(p.returnFocusId)}"]`)?.focus(); }, [p.returnFocusId]);
  const stackOf = (q: PlacedPoint) => layout.stacks.find((s) => s.ids.includes(q.id));
  const open = (q: PlacedPoint) => { const st = stackOf(q); p.onOpen(st ? st.ids : [q.id], q.id); };

  const onKey = (e: ReactKeyboardEvent<SVGGElement>, q: PlacedPoint) => {
    const own = order.filter((x) => x.seriesIndex === q.seriesIndex);
    const at = own.findIndex((x) => x.id === q.id);
    let target: PlacedPoint | undefined;
    if (e.key === 'ArrowRight') target = own[Math.min(own.length - 1, at + 1)];
    else if (e.key === 'ArrowLeft') target = own[Math.max(0, at - 1)];
    else if (e.key === 'Home') target = own[0];
    else if (e.key === 'End') target = own[own.length - 1];
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      const otherIdx = [...new Set(order.map((x) => x.seriesIndex))].sort((a, b) => a - b);
      const k = otherIdx.indexOf(q.seriesIndex) + (e.key === 'ArrowDown' ? 1 : -1);
      const si = otherIdx[k];
      if (si !== undefined) target = order.filter((x) => x.seriesIndex === si).sort((a, b) => Math.abs(a.x - q.x) - Math.abs(b.x - q.x))[0];
    } else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(q); return; }
    else if (e.key === 'Escape') { setTip(null); return; }
    else return;
    e.preventDefault();
    if (target) { focusPoint(target.id); setTip(target.id); }
  };

  const tipPoint = tip ? layout.points.find((q) => q.id === tip) : undefined;
  const tipText = tip ? p.sentences.get(tip) : undefined;
  const dash = (i: number) => dashArrayOf(i) ?? undefined;
  const bandSelected = layout.bands.filter((b) => b.low !== null || b.high !== null);

  return (
    <div className="trend-chart" data-testid={`trend-chart-${p.n}`} role="group" aria-labelledby={p.summaryId} ref={wrapRef} onMouseLeave={() => setTip(null)}>
      {scrolls ? (
        <div className="trend-moves">
          <button type="button" className="btn btn-outlined trend-move" data-testid={`trend-earlier-${p.n}`} onClick={() => move(-1)}>{t('trends.chart.earlier')}</button>
          <button type="button" className="btn btn-outlined trend-move" data-testid={`trend-later-${p.n}`} onClick={() => move(1)}>{t('trends.chart.later')}</button>
        </div>
      ) : null}
      <div className="trend-plot">
        <svg className="trend-axis" width={layout.axis.width} height={height} aria-hidden="true" focusable="false">
          {layout.axis.ticks.map((tk) => (
            <text key={tk.value} className="trend-text" x={layout.axis.width - 4} y={tk.y} textAnchor="end" dominantBaseline="middle" fontSize={sizes.text}>{tk.value}</text>
          ))}
        </svg>
        <div className="trend-scroll-wrap">
          <div
            className="trend-scroll" ref={scrollRef} data-testid={`trend-scroll-${p.n}`}
            {...(scrolls ? { role: 'region', 'aria-label': t('trends.chart.scroll'), tabIndex: 0 } : {})}
          >
            <svg ref={svgRef} className="trend-svg" width={layout.scrollWidth} height={height} viewBox={`0 0 ${layout.scrollWidth} ${height}`} focusable="false">
              {layout.axis.ticks.map((tk) => <line key={tk.value} className="trend-grid" x1={0} x2={layout.scrollWidth} y1={tk.y} y2={tk.y} />)}
              {layout.yearTicks.map((y) => (
                <g key={y.year}>
                  <line className="trend-grid" x1={y.x} x2={y.x} y1={layout.plot.top} y2={layout.plot.bottom} />
                  <text className="trend-text" data-testid={`trend-year-${p.n}-${y.year}`} x={y.center} y={layout.plot.bottom + sizes.text + 6} textAnchor="middle" fontSize={sizes.text}>{y.year}</text>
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
                    <path className="trend-line" data-testid={`trend-line-${p.n}-${s.markerCode}`} d={solid} strokeWidth={sizes.line} strokeDasharray={dash(si)} fill="none" />
                    <path className="trend-line trend-line-unverified" data-testid={`trend-line-unverified-${p.n}-${s.markerCode}`} d={hollow} strokeWidth={sizes.line} strokeDasharray="3 3" fill="none" />
                  </g>
                );
              })}
              {layout.stacks.map((st) => (
                <rect key={st.date} className="trend-stack" data-testid={`trend-stack-${p.n}-${st.date}`} role="presentation" x={st.x} y={st.y} width={st.w} height={st.h}
                  onClick={() => p.onOpen(st.ids, st.ids[0]!)} />
              ))}
              {order.map((q) => {
                const sentence = p.sentences.get(q.id) ?? '';
                const stacked = stackOf(q) !== undefined;
                const half = sizes.marker / 2;
                return (
                  <g
                    key={q.id} className={`trend-point trend-s${sIndex(q.seriesIndex)}${q.kind === 'diamond' ? ' trend-noRange' : ''}`} data-testid={`trend-point-${q.id}`} data-point={q.id}
                    role="button" tabIndex={active === q.id ? 0 : -1} aria-label={sentence}
                    onKeyDown={(e) => onKey(e, q)} onFocus={() => { setActive(q.id); setTip(q.id); }} onMouseEnter={() => setTip(q.id)}
                    onClick={() => open(q)}
                  >
                    <rect className="trend-hit" x={q.hit.x} y={q.hit.y} width={q.hit.w} height={q.hit.h} pointerEvents={stacked ? 'none' : 'all'} />
                    <path className={q.hollow ? 'trend-marker trend-hollow' : 'trend-marker trend-solid'} d={markerPath(q.kind, q.x, q.y, sizes.marker)} />
                    {q.badge ? <g className="trend-badge" transform={`translate(${q.x + half - 2} ${q.y - half - 14}) scale(${sizes.badge / 24})`}><path d={LINK_OFF} /></g> : null}
                    {q.kind === 'diamond' ? <text className="trend-text trend-norange" data-testid={`trend-norange-${q.id}`} x={q.x + half + 6} y={q.y + sizes.text / 3} fontSize={sizes.text}>{p.noRangeWord}</text> : null}
                    <text className="trend-shape" data-testid={`trend-shape-${q.id}`} aria-hidden="true" x={q.x} y={q.y}>{shapeText(q)}</text>
                  </g>
                );
              })}
              {layout.endLabels.map((l) => (
                <g key={l.seriesKey} className={`trend-s${sIndex(l.seriesIndex)}`}>
                  <rect className="trend-swatch" x={l.x + 8} y={l.y - 5} width={10} height={10} />
                  <text className="trend-text" data-testid={`trend-endlabel-${p.n}-${l.seriesKey}`} x={l.x + 4} y={l.y} textAnchor="end" dominantBaseline="middle" fontSize={sizes.text}>{p.names.get(l.seriesKey)}</text>
                </g>
              ))}
            </svg>
            {tipPoint && tipText ? (
              <div className="trend-tooltip" role="tooltip" data-testid="trend-tooltip" style={{ left: Math.min(tipPoint.x + 12, Math.max(0, layout.scrollWidth - 220)), top: Math.max(0, tipPoint.y + sizes.marker + 4) }}>{tipText}</div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
