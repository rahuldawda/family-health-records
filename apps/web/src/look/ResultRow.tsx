import { RangeLine, type RangeLineProps } from '../RangeLine.tsx';
import { wholeUnits } from '../Units.tsx';
import { Glyph } from './Mark.tsx';

export interface ResultRowProps {
  /** The short name; what stands under it is `status` and `notes`. */
  name: string; value: string; unit: string;
  /** The bar, where there is one, and the range in words for where its numbers have no room. */
  bar: RangeLineProps | null; range: string;
  /** "High", "Low", "In range" or why there is none; with the sign of High and Low. Empty where a heading says it. */
  status: string; side: 'high' | 'low' | null; /** The word, where nobody has checked it. */ unverified: string; notes: readonly string[];
  /** In range on Home: a small bar without numbers, and the value in the text size. */
  small?: boolean;
  /** Test ids: `<prefix>-name-<id>` and so on. */
  ids: (part: string) => string;
}

/** One result on a phone (STORY-133; components.md section 9): name, bar and number side by side; with large text they stand under each other (phone.css). Drawn for the eye: the button around it carries the sentence. */
export function ResultRow(p: ResultRowProps) {
  return (
    <span className={p.small ? 'look-result look-result--small' : 'look-result'} aria-hidden="true">
      <span className="look-result__name">
        <span data-testid={p.ids('name')}>{p.name}</span>
        {p.status || p.unverified ? <span className="look-result__state">{p.status ? <span className={`look-mark look-status--${p.side ?? 'none'}`} data-testid={p.ids('status')}>{p.side ? <Glyph status={p.side} hollow={p.unverified !== ''} /> : null}{p.status}</span> : null}{p.unverified ? <span data-testid={p.ids('unverified')}>{p.unverified}</span> : null}</span> : null}
        {p.notes.map((n) => <span key={n} className="look-result__note">{n}</span>)}
      </span>
      <span className="look-result__bar">{p.bar ? <RangeLine {...p.bar} look={p.small ? 'small' : 'table'} limits={p.small ? undefined : p.range} width={p.small ? 96 : 128} /> : p.range && !p.small ? <span className="look-result__words" data-testid={p.ids('range')}>{p.range}</span> : null}</span>
      <span className="look-result__value"><span data-testid={p.ids('value')}>{p.value}</span> <span className="look-result__unit" data-testid={p.ids('unit')}>{wholeUnits(p.unit)}</span></span>
    </span>
  );
}
