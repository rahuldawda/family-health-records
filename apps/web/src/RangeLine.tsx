import { useEffect, useRef, useState } from 'react';
import { RANGE_LINE_SIZES, hasRangeLine, rangeLineLayout, rangeLineLimits, rangeLineShapes, type RangeLineRow, type RangeLineSize } from '@fhr/core';
import { type, typeCalm } from '@fhr/ui';

/** `standard` is a card on its own, `table` a row with the range text beside the bar, `small` a result in range on Home (its range is the tip), `calm` Calm at every width. */
export type RangeLineLook = 'standard' | 'calm' | 'table' | 'small';
export type RangeLineProps = RangeLineRow & { unverified?: boolean; look?: RangeLineLook; /** In a row on a phone (STORY-133): the limits stand under the bar; these words instead where there is one limit, or no room for two numbers. */ limits?: string | undefined; width?: number; testId?: string };

const SIZE: Record<RangeLineLook, RangeLineSize> = { standard: 'card', calm: 'calm', table: 'table', small: 'small' };

/**
 * A value against its own report's range (STORY-130, tokens.md 4.3). It adds nothing the words do not say, so it is hidden from screen readers and is not a target.
 * Core decides whether there is a bar, where everything stands and how it is drawn; nothing is drawn when it says no.
 */
export function RangeLine(p: RangeLineProps) {
  return hasRangeLine(p) ? <Line {...p} /> : null;
}

function Line(p: RangeLineProps) {
  const look = p.look ?? 'standard';
  const [ref, width, fontSize] = useBox(p.width ?? 320, (look === 'calm' ? typeCalm : type).bodySmall.size);
  // on a phone a long number leaves less room than the large bar needs: the small one then
  const size = p.limits !== undefined && width < 320 && !rangeLineLayout(p, width, SIZE[look]) ? 'small' : SIZE[look];
  const { height } = RANGE_LINE_SIZES[size];
  // null only where there is no room for a bar: the box stays, so that it is measured again
  const at = rangeLineLayout(p, width, size);
  const shapes = at ? rangeLineShapes(at, width, size, p.status, p.unverified) : null;
  const limits = at && (look === 'standard' || look === 'calm' || p.limits !== undefined) ? rangeLineLimits(p, at, width, fontSize) : [];
  const words = p.limits !== undefined && limits.length < 2 ? p.limits : '';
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
      {words && at ? <span className="range-line__words" data-testid={id('words')}>{words}</span> : limits.length > 0 ? (
        // drawn from the attribute: they repeat the range in words beside the bar, so they are no part of what a card says (its name begins with the words that stand in it, WCAG 2.5.3)
        <span className="range-line__limits" data-testid={id('limits')} aria-hidden="true">
          {limits.map((l) => <span key={l.side} className="range-line__limit" data-testid={id(`limit-${l.side}`)} data-limit={l.text} ref={(el) => { if (el) el.style.left = `${l.x}px`; }}><span className="range-line__limit-text">{l.text}</span></span>)}
        </span>
      ) : null}
    </span>
  );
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
