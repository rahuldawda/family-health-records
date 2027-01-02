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

/** One result on a phone (STORY-133; components.md section 9): name, bar and number side by side; with large text they stand under each other (phone.css). The bar is for the eye only. */
export function ResultRow(p: ResultRowProps) {
  return (
    <span className={p.small ? 'look-result look-result--small' : 'look-result'}>
      <span className="look-result__name">
        <span data-testid={p.ids('name')}>{p.name}</span>{SP}
        {p.status || p.unverified ? <span className="look-result__state">{p.status ? <span className={`look-mark look-status--${p.side ?? 'none'}`} data-testid={p.ids('status')}>{p.side ? <Glyph status={p.side} hollow={p.hollow ?? p.unverified !== ''} /> : null}{p.status}</span> : null}{SP}{p.unverified ? <span data-testid={p.ids('unverified')}>{p.unverified}</span> : null}</span> : null}{SP}
        {p.notes.map((n) => <span key={n} className="look-result__note">{n}{SP}</span>)}
      </span>
      <span className="look-result__bar">{p.bar ? <RangeLine {...p.bar} look={p.small ? 'small' : 'table'} limits={p.small ? undefined : p.range} width={p.small ? 96 : 128} /> : p.range && !p.small ? <span className="look-result__words" data-testid={p.ids('range')}>{p.range}</span> : null}</span>{SP}
      <span className="look-result__value"><span data-testid={p.ids('value')}><Spoken spoken={p.said ?? null}>{p.value}</Spoken></span> <span className="look-result__unit" data-testid={p.ids('unit')}>{wholeUnits(p.unit)}</span></span>
      <span className="visually-hidden">{COMMA}{p.more}</span>
    </span>
  );
}
