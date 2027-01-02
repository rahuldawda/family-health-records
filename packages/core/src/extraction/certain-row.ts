// STORY-124 (team lead, 1 Jan 2027): a row of born-digital text that proves itself. The look-alike, no-unit and no-possible-range holds were written for labels and numbers a camera can
// misread. In a text layer nothing is misread: what can still go wrong is a value joined to the wrong name, unit or range. So a row is certain only when its own printed parts agree: the whole
// printed name is a listed name of one test, the unit is one of that test's, and the value lies inside the limits printed on the same line. A range that may be in another unit than
// the value proves nothing (its limits are not kept), so those rows wait. No medical number here.
import { isRangeOfBun } from './bun-or-urea.ts';
import { entryOf, type NormalisedValue } from './units.ts';
import type { ParsedRow } from './parse.ts';

/** The printed name, whole and as the dictionary lists it: not put together, not misspelt, not chosen by its surroundings. */
const exactName = (row: ParsedRow): boolean => row.match.reason === 'printed_name' && !row.match.review && !row.match.misspelling && row.match.suggestion === null && row.match.names === undefined;
/** A plain number with the test's own unit, which the dictionary can convert. */
const ownUnit = (row: ParsedRow, unit: string, norm: NormalisedValue | null): boolean => unit === 'recognised' && row.value !== null && row.qualifier === null && !row.value_unreadable && !row.range_reversed && norm !== null && norm.value_normalised !== null && norm.unit_normalised !== null;
/** A mark beside a value inside its range, or beside a range that is not read, says something a person must see. */
const unmarked = (row: ParsedRow): boolean => row.marked !== true && row.flag_printed === null;
/** Both limits are printed on the value's own line, and the value is one of theirs. */
const insideItsRange = (row: ParsedRow): boolean => { const { ref_low: low, ref_high: high } = row; return low !== null && high !== null && low < high && row.value !== null && row.value >= low && row.value <= high; };

export interface Possible { low: number; high: number }
/** Name, unit, value and range agree on one line of digital text. `possible`: the sourced limits of the test in the unit of `norm`, when there are any. */
export function provesItself(row: ParsedRow, source: string, unit: string, norm: NormalisedValue | null, possible: Possible | undefined): boolean {
  if (source !== 'digital' || row.marker_code === null || row.held || !unmarked(row) || !exactName(row) || !ownUnit(row, unit, norm) || !insideItsRange(row)) return false;
  // without a unit nothing but its place says which line a number is of: it must stand in the columns of a page that prints its own patient and sample
  if (entryOf(row.marker_code)?.unitless === true && row.own_context !== 'page') return false;
  // urea may be printed under the name of urea nitrogen; in mmol/L the two are one number
  if (row.marker_code === 'BUN' && !/mol/i.test(row.unit_text ?? '') && !isRangeOfBun(row.ref_low!, row.ref_high!)) return false;
  const v = norm!.value_normalised!;
  return possible === undefined || (v >= possible.low && v <= possible.high);
}

/**
 * A range that goes on below its line ("Desirable: < 200" over "High: > 240"): no limit is read and none is shown, so nothing says High or Low; the printed words end in "…". The value itself is
 * certain when it stands in its column on a page with its own patient and sample, under its exact name and unit, and the sourced limits of the test say it is possible.
 */
export const valueAlone = (row: ParsedRow, source: string, unit: string, norm: NormalisedValue | null, possible: Possible | undefined): boolean =>
  source === 'digital' && row.range_continues === true && row.own_context === 'page' && !row.held && unmarked(row) && exactName(row) && ownUnit(row, unit, norm) && possible !== undefined && norm!.value_normalised! >= possible.low && norm!.value_normalised! <= possible.high;
