import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RANGE_LINE_SIZES, hasRangeLine, rangeLineLayout, rangeLineLimits, rangeLineShapes, type RangeLineRow, type RangeLineSize } from '@fhr/core';
import { type, typeCalm } from '@fhr/ui';

/** `standard` is a card on its own, `table` a row of 28 px with the range text beside the bar, `calm` Calm at every width. */
export type RangeLineLook = 'standard' | 'calm' | 'table';
export type RangeLineProps = RangeLineRow & { unverified?: boolean; look?: RangeLineLook; width?: number; testId?: string };

const SIZE: Record<RangeLineLook, RangeLineSize> = { standard: 'card', calm: 'calm', table: 'table' };

/**
 * A value against its own report's range (STORY-130, tokens.md 4.3). It adds nothing the words do not say, so it is hidden from screen readers and is not a target.
 * Core decides whether there is a bar, where everything stands and how it is drawn; nothing is drawn when it says no.
 */
export function RangeLine(p: RangeLineProps) {
  return hasRangeLine(p) ? <Line {...p} /> : null;
}

function Line(p: RangeLineProps) {
  const look = p.look ?? 'standard';
  const size = SIZE[look];
  const [ref, width, fontSize] = useBox(p.width ?? 320, (look === 'calm' ? typeCalm : type).bodySmall.size);
  const { height } = RANGE_LINE_SIZES[size];
  // null only where there is no room for a bar: the box stays, so that it is measured again
  const at = rangeLineLayout(p, width, size);
  const shapes = at ? rangeLineShapes(at, width, size, p.status, p.unverified) : null;
  const limits = at && look !== 'table' ? rangeLineLimits(p, at, width, fontSize) : [];
  const id = (part: string) => (p.testId ? `${p.testId}-${part}` : undefined);
  return (
    <span ref={ref} className={`range-line range-line--${look}`} aria-hidden="true">
      {at && shapes ? (
        <svg className="range-line__bar" data-testid={p.testId} width="100%" height={height} aria-hidden="true" focusable="false">
          <path className="range-line__track" data-testid={id('track')} d={shapes.track} />
          <path className="range-line__segment" data-testid={id('segment')} d={shapes.segment} />
          <path
            className={`range-line__marker range-line__marker--${p.status}`} data-testid={id('marker')} data-hollow={p.unverified ? 'true' : undefined}
            data-shape={p.status === 'high' ? 'triangle-up' : p.status === 'low' ? 'triangle-down' : 'upright'} d={shapes.marker} strokeWidth={shapes.markerLine}
          />
          {shapes.arrow ? <path className={`range-line__arrow range-line__arrow--${p.status}`} data-testid={id('beyond')} d={shapes.arrow} strokeWidth={shapes.arrowLine} /> : null}
        </svg>
      ) : null}
      {limits.length > 0 ? (
        <svg className="range-line__limits" data-testid={id('limits')} width="100%" aria-hidden="true" focusable="false">
          {limits.map((l) => <text key={l.side} data-testid={id(`limit-${l.side}`)} x={l.x} y="0.95em" textAnchor="middle">{l.text}</text>)}
        </svg>
      ) : null}
    </span>
  );
}

/** What the bar is, once per page that has one (docs/clinical/range-bar.md, point 2). `rows` are the rows the page can draw. */
export function RangeLineNote({ rows, className, testId }: { rows: readonly (RangeLineRow | null)[]; className?: string; testId: string }) {
  const { t } = useTranslation();
  return rows.some(hasRangeLine) ? <p className={className ? `range-line-note ${className}` : 'range-line-note'} data-testid={testId}>{t('status.barNote')}</p> : null;
}

/** The box's width and text size, measured again when either changes (the box's own height follows its text size, so a change of the text size alone is seen too). */
function useBox(width: number, fontSize: number) {
  const ref = useRef<HTMLSpanElement>(null);
  const [box, setBox] = useState({ width, fontSize });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => {
      const w = Math.floor(el.getBoundingClientRect().width);
      const f = parseFloat(getComputedStyle(el).fontSize);
      if (w > 0) setBox((b) => (b.width === w && b.fontSize === f ? b : { width: w, fontSize: f || b.fontSize }));
    };
    read();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, box.width, box.fontSize] as const;
}
