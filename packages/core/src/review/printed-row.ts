// STORY-124: what was read of a row that has no test of the list yet, for the person who checks it: its printed name, value, unit and range, and the test the name points to. Read from the columns
// `lab_values` already has (raw_text, value_original, unit_original, ref_range_text), so no migration is needed. Only ever a suggestion: nothing here answers for the person. Pure; nothing is logged.
import { matchMarker } from '../extraction/matching.ts';
import type { ReviewValue } from './types.ts';

export interface PrintedResult {
  /** The name as the report prints it; null when the source line does not show where it ends. */
  name: string | null;
  value: string | null; unit: string | null; range: string | null;
  /** The test the printed name points to, to choose with one tap; null when there is none. */
  markerCode: string | null;
}

const tidy = (s: string | null): string => (s ?? '').replace(/\s+/g, ' ').trim();

/** A range that was cut short ends in an ellipsis. No pattern here: one that skips spaces takes ever longer on a long run of them. */
const withoutEllipsis = (s: string): string => (s.endsWith('\u2026') ? s.slice(0, -1).trimEnd() : s);

/** The words before the value. The value's digits may stand in the name too ("25 OH VITAMIN D 25 ng/mL"): it is the place the unit, or the range, follows; else the last one. */
function nameOf(raw: string, value: string, unit: string, range: string): string | null {
  if (raw === '' || value === '') return null;
  const places: { at: number; rest: string }[] = [];
  const text = ` ${raw} `;
  for (let at = text.indexOf(` ${value} `); at >= 0; at = text.indexOf(` ${value} `, at + 1)) places.push({ at, rest: text.slice(at + value.length + 2).trim() });
  const after = (next: string) => (next === '' ? undefined : places.find((p) => p.at > 0 && p.rest.startsWith(next)));
  const place = after(unit) ?? after(withoutEllipsis(range)) ?? places.at(-1);
  const name = place === undefined ? '' : text.slice(0, place.at).trim();
  return /\p{L}/u.test(name) ? name : null;
}

export function printedRow(v: Pick<ReviewValue, 'rawText' | 'markerCode' | 'valueOriginal' | 'unitOriginal' | 'refRangeText'>): PrintedResult {
  const raw = tidy(v.rawText), value = tidy(v.valueOriginal), unit = tidy(v.unitOriginal), range = tidy(v.refRangeText);
  const name = nameOf(raw, value, unit, range);
  const match = name === null ? null : matchMarker(name, { section: '', unit: unit === '' ? null : unit, reportNames: [] });
  return { name, value: value || null, unit: unit || null, range: range || null, markerCode: v.markerCode ?? match?.marker_code ?? match?.suggestion ?? null };
}
