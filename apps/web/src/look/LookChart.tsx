import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { grouped, lookChart, type LookChartPoint, type Point } from '@fhr/core';
import { formatDate } from '@fhr/i18n';
import { typeLook } from '@fhr/ui';

function Mark({ p }: { p: LookChartPoint }) {
  const { x, y, kind, last } = p;
  const r = last ? 6 : 4.5; const h = last ? 5 : 4;
  const up = kind === 'triangle-up' ? 1 : -1;
  const round = kind === 'circle';
  return (
    <g className="look-chart__mark" data-kind={kind} data-hollow={p.hollow ? 'true' : undefined} data-testid="look-chart-point">
      <circle className="look-chart__halo" cx={x} cy={y} r={round ? (last ? 7 : 4.5) : last ? 8.5 : 6.5} />
      {round ? <circle cx={x} cy={y} r={last ? 4.5 : 2.5} />
        : kind === 'diamond' ? <path d={`M${x} ${y - h}L${x + h} ${y}L${x} ${y + h}L${x - h} ${y}Z`} />
          : <path d={`M${x - r} ${y + up * h}H${x + r}L${x} ${y - up * h}Z`} />}
    </g>
  );
}

/** The results whose numbers do not touch each other, the newest always among them; all numbers are in the list beside the chart. */
function apart(points: readonly LookChartPoint[], text: number): LookChartPoint[] {
  const kept: LookChartPoint[] = [];
  for (const p of [...points].reverse()) if (kept.every((k) => Math.abs(k.x - p.x) > (String(k.point.value).length + String(p.point.value).length) * text * 0.32 + 6)) kept.push(p);
  return kept;
}

/** One test over time (STORY-133; core's `lookChart` decides where everything stands). It fills its box; the same results are read out as one sentence, and are listed on the test's own page. */
export function LookChart({ name, points, testId, numbers = false }: { name: string; points: readonly Point[]; testId?: string; /** Each result's number above its mark (the test's own page). */ numbers?: boolean }) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ width: 392, height: 232, text: typeLook.quiet.size as number });
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const read = () => {
      const width = Math.floor(el.clientWidth); const height = Math.floor(el.clientHeight); const text = parseFloat(getComputedStyle(el).fontSize) || typeLook.quiet.size;
      if (width > 0 && height > 0) setBox((b) => (b.width === width && b.height === height && b.text === text ? b : { width, height, text }));
    };
    read();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const room = numbers ? Math.ceil(box.text * 1.5) : 0; // for the number above the highest result
  const c = lookChart(points, { ...box, height: box.height - room });
  if (!c) return null;
  /** A number stands over its mark; where a limit would run through it, under the mark, or over the limit where there is no room under it. */
  const numberY = (p: LookChartPoint): number => {
    const over = p.y - 13; const under = p.y + 13 + box.text * 0.75;
    const at = c.points.indexOf(p); const beside = [c.points[at - 1], c.points[at + 1]].filter((q) => q !== undefined);
    const free = (y: number) => c.limits.every((l) => l.y < y - box.text - 1 || l.y > y + 3);
    // at a low point the line goes up on both sides, through a number over the mark
    if (beside.length > 0 && beside.every((q) => q.y < p.y - 4) && free(under) && under <= c.height - box.text * 1.75) return under;
    if (free(over)) return over;
    if (free(under) && under <= c.height - box.text * 1.75) return under;
    return Math.min(over, ...c.limits.filter((l) => l.y >= over - box.text - 1 && l.y <= over + 3).map((l) => l.y - 4));
  };
  const word = (p: Point) => (p.status === 'high' ? t('status.high') : p.status === 'low' ? t('status.low') : p.status === 'in_range' ? t('status.inRange') : p.status === 'unclear' ? t('look.notSure') : t('look.noRange'));
  const results = points.map((p) => [formatDate(p.date), p.value, word(p), p.verified ? '' : t('status.unverified')].filter((x) => x !== '').join(' ')).join(', ');
  return (
    <div ref={ref} className="look-chart" data-testid={testId}>
      <svg width={c.width} height={box.height} viewBox={`0 ${-room} ${c.width} ${box.height}`} role="img" aria-label={t('look.chart', { test: name, results })}>
        {c.bands.map((b) => <rect key={b.x} className="look-chart__range" data-testid="look-chart-band" x={b.x} y={b.top} width={b.width} height={Math.max(0, b.bottom - b.top)} />)}
        {c.limits.map((l) => <path key={`${l.x1} ${l.y}`} className="look-chart__limit" d={`M${l.x1} ${l.y}H${l.x2}`} />)}
        {c.limits.map((l) => (l.label === null ? null : <text key={`${l.x1} ${l.y}`} x={l.x2 + 10} y={l.y + box.text * 0.35}>{l.label}</text>))}
        {c.years.map((y) => <text key={y.year} x={y.x} y={c.height - 2}>{y.year}</text>)}
        {c.line ? <path className="look-chart__line" d={c.line} /> : null}
        {c.points.map((p) => <Mark key={p.id} p={p} />)}
        {numbers ? apart(c.points, box.text).map((p) => <text key={p.id} className="look-chart__number" x={p.x} y={numberY(p)} textAnchor={p.x < 14 ? 'start' : 'middle'}>{grouped(String(p.point.value))}</text>) : null}
      </svg>
    </div>
  );
}

/** The same as a small line in a list (components.md section 9, Trends): the range behind it between its limits, and a mark at the newest result. The words beside it say the same, so it is hidden from screen readers. */
export function Spark({ points, from, to }: { points: readonly Point[]; from: string; to: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [width, setWidth] = useState(187);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => { const w = Math.floor(el.clientWidth); if (w > 0) setWidth(w); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const c = lookChart(points, { width, height: 28, text: 13, small: { from, to } });
  const last = c?.points[c.points.length - 1];
  return (
    <span ref={ref} className="look-chart look-chart--small" aria-hidden="true">
      {c && last ? (
        <svg width={c.width} height={c.height} viewBox={`0 0 ${c.width} ${c.height}`} focusable="false">
          {c.bands.map((b) => <rect key={b.x} className="look-chart__range" x={b.x} y={b.top} width={b.width} height={Math.max(0, b.bottom - b.top)} />)}
          {c.limits.map((l) => <path key={`${l.x1} ${l.y}`} className="look-chart__limit" d={`M${l.x1} ${l.y}H${l.x2}`} />)}
          {c.line ? <path className="look-chart__line" d={c.line} /> : null}
          <Mark p={{ ...last, last: false }} />
        </svg>
      ) : null}
    </span>
  );
}
