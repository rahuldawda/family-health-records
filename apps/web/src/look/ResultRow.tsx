import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { hasRangeLine, rangeLineLayout } from '@fhr/core';
import { RangeLine, type RangeLineProps } from '../RangeLine.tsx';
import { Spoken } from '../Spoken.tsx';
import { wholeUnits } from '../Units.tsx';
import { Glyph } from './Mark.tsx';

export interface ResultRowProps {
  /** The short name; what stands under it is `status` and `notes`. */
  name: string; value: string; unit: string;
  /** The bar, where there is one, and the range in words for where its numbers have no room. */
  bar: RangeLineProps | null; range: string;
  /** "High", "Low", "In range" or why there is none; with the sign of High and Low. Empty where a heading says it. */
  status: string; side: 'high' | 'low' | null; /** The word, where nobody has checked it; empty also where the heading says it of every row. */ unverified: string; /** Nobody has checked it: the mark is hollow. */ hollow?: boolean; notes: readonly string[];
  /** "Report: 5.8 mmol/L", where the number is converted, and a sentence under the whole row. Both are in `more` in words, so they are seen here and not read twice. */
  paper?: string | null; under?: string | null;
  /** What a listener needs after the words that stand in the row: the unit in words, the report's range, the date. Read, not seen, so the row is named by its own text (WCAG 2.5.3). */
  more: string;
  /** The value with its sign in words ("under 50"), where it has one. */ said?: string | null;
  /** In range on Home: a small bar without numbers, and the value in the text size. */
  small?: boolean;
  /** Test ids: `<prefix>-name-<id>` and so on. */
  ids: (part: string) => string;
}

// between the parts, so that the row's own text reads as words
const SP = ' ';
const COMMA = ', ';

/**
 * Whether the bar needs a line of its own: beside its name and number there is less room than core needs to draw it. A result with a range never loses its bar (components.md section 9), so it then stands under them,
 * as wide as the row. The name's width is the one the style sheet gives it, not what it has now: the answer does not change with the place of the bar.
 */
type Box = RefObject<HTMLSpanElement | null>;
function useUnder(row: Box, name: Box, value: Box, bar: RangeLineProps | null): boolean {
  const [under, setUnder] = useState(false);
  useLayoutEffect(() => {
    const el = row.current;
    if (!el || !bar || !hasRangeLine(bar)) return undefined;
    const read = () => {
      if (!name.current || !value.current) return;
      const all = el.getBoundingClientRect().width; const own = parseFloat(getComputedStyle(name.current).flexBasis) || 0;
      if (all > 0) setUnder(rangeLineLayout(bar, Math.floor(all - (own > all - 1 ? 0 : own) - value.current.getBoundingClientRect().width), 'table') === null);
    };
    read();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(read);
    for (const e of [el, value.current]) if (e) ro.observe(e);
    return () => ro.disconnect();
  }, [row, name, value, bar]);
  return under && hasRangeLine(bar);
}

/** One result on a phone (STORY-133; components.md section 9): name, bar and number side by side; with large text they stand under each other (phone.css). The bar is for the eye only. */
export function ResultRow(p: ResultRowProps) {
  const row = useRef<HTMLSpanElement>(null); const name = useRef<HTMLSpanElement>(null); const value = useRef<HTMLSpanElement>(null);
  const under = useUnder(row, name, value, p.small ? null : p.bar);
  return (
    <span ref={row} className={['look-result', p.small ? 'look-result--small' : '', under ? 'look-result--under' : ''].filter(Boolean).join(' ')}>
      <span ref={name} className="look-result__name">
        <span data-testid={p.ids('name')}>{p.name}</span>{SP}
        {p.status || p.unverified ? <span className="look-result__state">{p.status ? <span className={`look-mark look-status--${p.side ?? 'none'}`} data-testid={p.ids('status')}>{p.side ? <Glyph status={p.side} hollow={p.hollow ?? p.unverified !== ''} /> : null}{p.status}</span> : null}{SP}{p.unverified ? <span data-testid={p.ids('unverified')}>{p.unverified}</span> : null}</span> : null}{SP}
        {p.paper ? <span className="look-result__note" aria-hidden="true" data-testid={p.ids('report')}>{wholeUnits(p.paper)}</span> : null}
        {p.notes.map((n) => <span key={n} className="look-result__note">{n}{SP}</span>)}
      </span>
      <span className="look-result__bar">{p.bar ? <RangeLine {...p.bar} look={p.small ? 'small' : 'table'} limits={p.small ? undefined : p.range} width={p.small ? 96 : 128} /> : p.range && !p.small ? <span className="look-result__words" data-testid={p.ids('range')}>{p.range}</span> : null}</span>{SP}
      <span ref={value} className="look-result__value"><span data-testid={p.ids('value')}><Spoken spoken={p.said ?? null}>{p.value}</Spoken></span> <span className="look-result__unit" data-testid={p.ids('unit')}>{wholeUnits(p.unit)}</span></span>
      {p.under ? <span className="look-result__under" aria-hidden="true" data-testid={p.ids('newer')}>{wholeUnits(p.under)}</span> : null}
      <span className="visually-hidden">{COMMA}{p.more}</span>
    </span>
  );
}
