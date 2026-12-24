import { rangeLineLayout, type RangeLineRow } from '@fhr/core';
import { useWidth } from './trends/useSize.ts';

export type RangeLineProps = RangeLineRow & { unverified?: boolean; look?: 'standard' | 'calm'; width?: number; testId?: string };

const SIZE = { standard: { height: 24, segment: 12, marker: 20 }, calm: { height: 32, segment: 16, marker: 24 } } as const;
/** How far an open segment runs past the svg's edge, so that side has no edge line (the svg clips it). */
const OVER = 4;

/**
 * A value against its own report's range (STORY-107, tokens.md 4.3). It adds nothing the words do not say, so it is hidden from screen readers and is not a target.
 * Core decides whether there is a line and where the marker sits; nothing is drawn when it says no.
 */
export function RangeLine(p: RangeLineProps) {
  return rangeLineLayout(p, p.width ?? 320, SIZE[p.look ?? 'standard'].marker) ? <Line {...p} /> : null;
}

function Line(p: RangeLineProps) {
  const [ref, measured] = useWidth<SVGSVGElement & HTMLElement>(p.width ?? 320);
  const look = p.look ?? 'standard';
  const { height, segment, marker } = SIZE[look];
  const at = rangeLineLayout(p, measured, marker)!;
  const mid = height / 2;
  const half = marker / 2;
  const tall = half * 0.866;
  const x = at.markerX;
  const from = at.openStart ? -OVER : at.segmentStart;
  const to = at.openEnd ? measured + OVER : at.segmentEnd;
  const id = (part: string) => (p.testId ? `${p.testId}-${part}` : undefined);
  const mark = { className: `range-line__marker range-line__marker--${p.status}`, 'data-testid': id('marker'), 'data-hollow': p.unverified ? 'true' : undefined };
  return (
    <svg ref={ref} className={`range-line range-line--${look}`} data-testid={p.testId} width="100%" height={height} aria-hidden="true" focusable="false">
      <path className="range-line__track" data-testid={id('track')} d={`M0 ${mid}H${measured}`} />
      <rect className="range-line__segment" data-testid={id('segment')} x={from} y={mid - segment / 2} width={Math.max(0, to - from)} height={segment} />
      {p.status === 'in_range'
        ? <circle {...mark} data-shape="circle" cx={x} cy={mid} r={half} />
        : <path {...mark} data-shape={p.status === 'high' ? 'triangle-up' : 'triangle-down'} d={p.status === 'high' ? `M${x} ${mid - tall}L${x + half} ${mid + tall}H${x - half}Z` : `M${x - half} ${mid - tall}H${x + half}L${x} ${mid + tall}Z`} />}
    </svg>
  );
}
