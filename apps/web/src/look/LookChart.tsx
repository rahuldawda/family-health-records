import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { lookChart, type LookChartPoint, type Point } from '@fhr/core';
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

/** One test over time (STORY-133; core's `lookChart` decides where everything stands). It fills its box; the same results are read out as one sentence, and are listed on the test's own page. */
export function LookChart({ name, points, testId }: { name: string; points: readonly Point[]; testId?: string }) {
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
  const c = lookChart(points, box);
  if (!c) return null;
  const word = (p: Point) => (p.status === 'high' ? t('status.high') : p.status === 'low' ? t('status.low') : p.status === 'in_range' ? t('status.inRange') : p.status === 'unclear' ? t('look.notSure') : t('look.noRange'));
  const results = points.map((p) => [formatDate(p.date), p.value, word(p), p.verified ? '' : t('status.unverified')].filter((x) => x !== '').join(' ')).join(', ');
  return (
    <div ref={ref} className="look-chart" data-testid={testId}>
      <svg width={c.width} height={c.height} viewBox={`0 0 ${c.width} ${c.height}`} role="img" aria-label={t('look.chart', { test: name, results })}>
        {c.bands.map((b) => <rect key={b.x} className="look-chart__range" data-testid="look-chart-band" x={b.x} y={b.top} width={b.width} height={Math.max(0, b.bottom - b.top)} />)}
        {c.limits.map((l) => <path key={`${l.x1} ${l.y}`} className="look-chart__limit" d={`M${l.x1} ${l.y}H${l.x2}`} />)}
        {c.limits.map((l) => (l.label === null ? null : <text key={`${l.x1} ${l.y}`} x={l.x2 + 10} y={l.y + box.text * 0.35}>{l.label}</text>))}
        {c.years.map((y) => <text key={y.year} x={y.x} y={c.height - 2}>{y.year}</text>)}
        {c.line ? <path className="look-chart__line" d={c.line} /> : null}
        {c.points.map((p) => <Mark key={p.id} p={p} />)}
      </svg>
    </div>
  );
}
