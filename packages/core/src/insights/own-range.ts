// The range of an older result beside the latest one (decision with the clinical specialist, 2 January 2027): on a test's page the numbers of a range stand at the latest result, and at an older one only where its
// own report printed another range. A status is always the one of the result's own report; this only says which range it was. Pure and the same for both apps; the words are the caller's.
import { foldUnit } from '../extraction/units.ts';
import { rangeParts, type RangeParts } from './home-groups.ts';
import { bandOf, type ChartRow } from './series.ts';
import { cardForRow } from './summary.ts';

export interface OwnRange {
  /** As the report prints it. Null: the report has no range, and the latest one has. */
  parts: RangeParts;
  /** The printed unit, where it is not the unit the latest result is shown in. */
  unit: string | null;
  /** The value is shown in another unit than the report printed, and the range is words: they say "as printed". */
  asPrinted: boolean;
}

type Printed = { k: 'none' } | { k: 'words'; text: string; converted: boolean } | { k: 'limits'; low: number | null; high: number | null; refText: string; unit: string };

const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
const fold = (s: string): string => s.toLowerCase().replace(/\s+/g, ' ').trim();

function printedRange(r: ChartRow): Printed {
  const unread = cardForRow(r)?.unread; // a printed range that decides nothing is words, whatever else was stored
  if (unread) return { k: 'words', text: unread.words, converted: unread.converted };
  const low = finite(r.ref_low) ? r.ref_low : null; const high = finite(r.ref_high) ? r.ref_high : null;
  const refText = r.ref_range_text?.trim() ?? '';
  if (low !== null || high !== null) return { k: 'limits', low, high, refText, unit: r.unit_original ?? '' };
  return refText === '' ? { k: 'none' } : { k: 'words', text: refText, converted: false };
}
const partsOf = (p: Printed): RangeParts => (p.k === 'none' ? null : p.k === 'words' ? { kind: 'words', text: p.text } : rangeParts({ low: p.low, high: p.high, refText: p.refText, unit: p.unit }));

/** The same limits, compared in one unit: as printed where both reports print the same one, else as the dictionary converts them. Limits that cannot be brought to one unit are not the same. */
function sameLimits(a: Extract<Printed, { k: 'limits' }>, ra: ChartRow, b: Extract<Printed, { k: 'limits' }>, rb: ChartRow): boolean {
  if (partsOf(a)!.kind !== partsOf(b)!.kind) return false; // a side is missing, or "under" against "up to"
  const printed = ra.unit_original === rb.unit_original || (ra.unit_original !== null && rb.unit_original !== null && foldUnit(ra.unit_original) === foldUnit(rb.unit_original));
  if (printed) return a.low === b.low && a.high === b.high;
  const unit = ra.unit_normalised ?? rb.unit_normalised;
  const x = bandOf({ ...ra, unit_normalised: unit }, a.low, a.high); const y = bandOf({ ...rb, unit_normalised: unit }, b.low, b.high);
  return x !== null && y !== null && x.low === y.low && x.high === y.high;
}

/** What an older result says of its own range; null where it is the same as the latest one's (also when neither report has one), so there is nothing to add. */
export function ownRange(row: ChartRow, latest: ChartRow): OwnRange | null {
  const own = printedRange(row); const top = printedRange(latest);
  const same = own.k === 'none' ? top.k === 'none'
    : own.k === 'words' ? top.k === 'words' && fold(own.text) === fold(top.text)
      : top.k === 'limits' && sameLimits(own, row, top, latest);
  if (same) return null;
  const shown = cardForRow(latest)?.unit ?? null;
  const unit = own.k === 'limits' && row.unit_original && (shown === null || foldUnit(row.unit_original) !== foldUnit(shown)) ? row.unit_original : null;
  return { parts: partsOf(own), unit, asPrinted: own.k === 'words' && own.converted };
}
