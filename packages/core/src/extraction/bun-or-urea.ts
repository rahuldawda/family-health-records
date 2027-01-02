// STORY-124 (clinical, 1 Jan 2027): a laboratory may print "BUN" over a result of urea, which is about 2.14 times as much in mg/dL. What the printed range and the other test of the same file say
// of it. The limits, their sources and what is left open: docs/clinical/bun-or-urea.md. They tell two tests apart; they never judge a result. Nothing here turns one test into the other.
import type { ExtractedValue } from './extract.ts';
import { entryOf } from './units.ts';

/** A range found for BUN and not for urea in India: up to 20, or from 8 or less up to 25. (Under 17.93 or from 33.47 the range is in another scale: units.ts.) */
export const isRangeOfBun = (low: number, high: number): boolean => high <= 20 || (low <= 8 && high <= 25);

/** mg/dL of urea for 1 mg/dL of urea nitrogen, from the dictionary: one mmol/L is the same amount under both names. */
const perMole = (code: string): number => entryOf(code)!.accepted_units.find((u) => u.unit === 'mmol/L')!.factor_to_canonical!;
const UREA_PER_BUN = perMole('UREA') / perMole('BUN');
/** One percent, for laboratories that round the factor. */
const ROUNDING = 1 / 100;
/** One step of the last printed digit: 1 for "14", 0.1 for "14.0". */
const step = (printed: string): number => 10 ** -(/\.(\d+)\s*$/.exec(printed)?.[1]!.length ?? 0);
/** A plain number, in mg/dL, with half of its last printed step in the same unit. */
function plain(v: ExtractedValue): { value: number; half: number } | null {
  if (v.value === null || v.qualifier !== null || v.value_normalised === null || v.unit_normalised !== 'mg/dL') return null;
  return { value: v.value_normalised, half: v.value === 0 ? 0 : (step(v.value_original) / 2) * (v.value_normalised / v.value) };
}

/** The places in the list of every BUN and urea of one file that do not fit each other: one of the two names is wrong, and nothing says which. */
export function bunAndUreaDisagree(values: readonly ExtractedValue[]): Set<number> {
  const of = (code: string) => values.flatMap((v, at) => { const p = v.marker_code === code ? plain(v) : null; return p === null ? [] : [{ at, ...p }]; });
  const ureas = of('UREA'); const wrong = new Set<number>();
  for (const b of of('BUN')) for (const u of ureas) if (Math.abs(u.value - UREA_PER_BUN * b.value) > u.half + UREA_PER_BUN * b.half + ROUNDING * u.value + 1e-9) { wrong.add(b.at); wrong.add(u.at); }
  return wrong;
}
