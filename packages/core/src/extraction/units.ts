// S5-A1 (STORY-017): printed units and values -> the dictionary's canonical unit. Pure; every factor, formula and LOINC code is read from the dictionary at run time.
import { markerDictionary } from '../markers/index.ts';

export interface AcceptedUnit { unit: string; factor_to_canonical: number | null; formula?: string; derivation: string }
export interface DictEntry {
  code: string; name: string; value_type: string; specimen: string[]; canonical_unit: string | null;
  synonyms: string[]; abbreviations: string[]; misspellings: string[]; negative_patterns: string[];
  accepted_units: AcceptedUnit[]; loinc: { code: string }[];
  /** the printed range's upper bound (else its lower one), in the canonical unit, lies here when it is in the value's scale: min inclusive, below exclusive (docs/clinical/range-scale-mismatch.md) */
  range_scale?: { min?: number; below?: number; /** size cannot decide the scale: the reason */ hold?: string };
  /** a ratio or pH: canonical_unit is the stored word only, and the value is never auto-accepted */
  unitless?: boolean; unit_placeholders?: string[];
  context_rules: { type: string; tokens?: string[]; units?: string[] }[];
}
export interface DictRule { id: string; names: string[]; section_any?: string[]; specimen_any?: string[]; target: string; review?: boolean }

export const dictEntries = markerDictionary.entries as unknown as DictEntry[];
export const dictRules = ((markerDictionary as { context_rules?: DictRule[] }).context_rules ?? []);
const byCode = new Map(dictEntries.map((e) => [e.code, e] as const));
export const entryOf = (code: string): DictEntry | undefined => byCode.get(code);

/** Units fold by letter case, white space and the micro sign only (STORY-017 AC-4). */
// "lU" is IU with a small L for the capital i: many fonts draw the two alike, and no unit begins so (STORY-124)
export const foldUnit = (s: string): string => s.toLowerCase().replace(/[\u00b5\u03bc]/g, 'u').replace(/\s+/g, '').replace(/^([mu]?)lu(?=\/)/, '$1iu');

const listed = (e: DictEntry, raw: string): AcceptedUnit | null => {
  const exact = e.accepted_units.find((u) => u.unit === raw);
  if (exact) return exact;
  const f = foldUnit(raw);
  // ":1" or a dash in the unit column of a ratio or pH says "no unit" (the dictionary lists them per entry)
  if (e.unit_placeholders?.includes(f)) return e.accepted_units.find((u) => u.unit === '') ?? null;
  const hits = e.accepted_units.filter((u) => foldUnit(u.unit) === f);
  const first = hits[0];
  if (!first) return null;
  // spellings that fold together must mean the same conversion, or the unit is ambiguous
  return hits.every((h) => h.factor_to_canonical === first.factor_to_canonical && h.formula === first.formula) ? first : null;
};

/** The unit string as the marker's entry lists it, or null. */
export function parseUnit(raw: string, markerCode: string): string | null {
  const e = byCode.get(markerCode);
  if (!e || typeof raw !== 'string') return null;
  return listed(e, raw)?.unit ?? null;
}

export interface NormaliseInput { markerCode: string; value: string; unit?: string | null; refLow?: number | null; refHigh?: number | null }
export interface NormalisedValue {
  value_original: string; unit_original: string | null | undefined;
  value_normalised: number | null; unit_normalised: string | null;
  ref_low_normalised: number | null; ref_high_normalised: number | null;
  loinc: string | null; review: boolean; reason: string;
}

/** "-?(digits[.digits*] | .digits)" by a linear scan (no regular expression, so no backtracking on long input). */
export function isPlainNumber(s: string): boolean {
  let i = s.charCodeAt(0) === 45 ? 1 : 0;
  const isDigit = (c: number) => c >= 48 && c <= 57;
  let before = 0;
  while (i < s.length && isDigit(s.charCodeAt(i))) { i++; before++; }
  if (i === s.length) return before > 0;
  if (s.charCodeAt(i) !== 46) return false;
  i++;
  let after = 0;
  while (i < s.length && isDigit(s.charCodeAt(i))) { i++; after++; }
  return i === s.length && (before > 0 || after > 0);
}
/** "percent = a x unit + b" read from the entry's own text. */
const FORMULA = /=\s*(\d+(?:\.\d+)?)\s*x\s*[^+-]+?\s*([+-])\s*(\d+(?:\.\d+)?)/;

function converter(u: AcceptedUnit): ((v: number) => number) | null {
  if (u.factor_to_canonical !== null) { const f = u.factor_to_canonical; return (v) => v * f; }
  const m = FORMULA.exec(u.formula ?? '');
  if (!m) return null;
  const a = Number(m[1]); const b = Number(m[3]); const sign = m[2] === '-' ? -1 : 1;
  return (v) => a * v + sign * b;
}

const canonicalRow = (e: DictEntry): AcceptedUnit | undefined =>
  e.accepted_units.find((u) => u.factor_to_canonical === 1 && /^canonical/.test(u.derivation)) ?? e.accepted_units.find((u) => u.unit === e.canonical_unit && u.factor_to_canonical === 1);

/** A converted value as it may be sent: the database refuses more than six decimals. */
export const sixDecimals = (n: number): number => Math.round(n * 1e6) / 1e6;

const sameScale = (a: AcceptedUnit, b: AcceptedUnit): boolean => a.factor_to_canonical === b.factor_to_canonical && a.formula === b.formula;
/** The marker's unit a printed range ends with ("150000 - 410000 /cumm"): the longest listed spelling, so "lakhs/cumm" is not read as "/cumm". */
function ownUnit(e: DictEntry, refText: string): AcceptedUnit | null {
  const text = foldUnit(refText).replace(/\)+$/, '');
  let found: AcceptedUnit | null = null;
  for (const u of e.accepted_units) if (u.unit !== '' && text.endsWith(foldUnit(u.unit)) && foldUnit(u.unit).length > (found ? foldUnit(found.unit).length : 0)) found = u;
  return found;
}

/** A printed range in another scale than the value would give a false High or Low. It looks only at the units and the range, never at the person's result. Which markers, and the window, are dictionary data. */
export function rangeScaleMismatch(markerCode: string | null, unit: string | null, refText: string | null, low: number | null, high: number | null): boolean {
  const e = markerCode === null ? undefined : byCode.get(markerCode);
  if (!e?.range_scale) return false;
  const row = unit === null ? null : listed(e, unit);
  const own = refText === null ? null : ownUnit(e, refText);
  if (own && row && !sameScale(own, row)) return true;
  const bound = high ?? low;
  if (bound === null) return false;
  const { min, below, hold } = e.range_scale;
  if (hold !== undefined && !own) return true; // size cannot decide, and the range names no unit
  const convert = row ? converter(row) : null;
  if (!convert) return true; // the value's unit is missing or not listed: the scale cannot be checked
  if (min === undefined || below === undefined) return hold === undefined;
  // another unit of the marker is closer to the value's than the window is wide: one bound could fit both
  const f = row!.factor_to_canonical;
  if (f !== null && e.accepted_units.some((u) => u.factor_to_canonical !== null && u.factor_to_canonical !== f && Math.max(u.factor_to_canonical / f, f / u.factor_to_canonical) < (below / min) * (1 - 1e-9))) return true;
  const c = convert(bound);
  return c < min || c >= below;
}

/**
 * STORY-124: a mismatch found only by size is no mismatch when the printed unit is the only one that fits. Asked for a row whose unit stands in the unit column of its table, between the value and a
 * range of two limits with no unit of its own: the column speaks of both. Where size says nothing against it ("open": vitamin B12, total T3), the column decides. Where a limit is too small or too large
 * for it, every other scale of the test must fit worse: outside the same window, or the whole range outside what the test can be (`possible`, sourced, in the canonical unit).
 */
export function rangeKeepsItsUnit(markerCode: string, unit: string | null, refText: string | null, low: number | null, high: number | null, possible: { low: number; high: number } | undefined): boolean {
  const e = byCode.get(markerCode), row = e && unit !== null ? listed(e, unit) : null, own = row ? converter(row) : null;
  if (!e?.range_scale || !row || !own || low === null || high === null || low >= high || (refText !== null && ownUnit(e, refText) !== null)) return false;
  const { min, below } = e.range_scale;
  if (min === undefined || below === undefined || (own(high) >= min && own(high) < below)) return true;
  return e.accepted_units.every((u) => {
    if (sameScale(u, row)) return true;
    const convert = converter(u);
    return convert !== null && (convert(high) < min || convert(high) >= below || (possible !== undefined && (convert(high) < possible.low || convert(low) > possible.high)));
  });
}

export function normaliseValue(input: NormaliseInput): NormalisedValue {
  const { markerCode, value, unit } = input;
  const e = byCode.get(markerCode);
  const out: NormalisedValue = {
    value_original: value, unit_original: unit, value_normalised: null, unit_normalised: null,
    ref_low_normalised: null, ref_high_normalised: null, loinc: e?.loinc[0]?.code ?? null, review: true, reason: '',
  };
  if (!e) return { ...out, reason: 'unknown_marker' };
  const text = typeof value === 'string' ? value.trim() : '';
  if (!isPlainNumber(text) || !Number.isFinite(Number(text))) {
    // a graded or text result on a graded or text marker is kept as printed and is not a problem
    return e.value_type !== 'numeric' && text !== '' ? { ...out, review: false, reason: 'kept_as_printed' } : { ...out, reason: 'value_not_numeric' };
  }
  const printed = unit === null || unit === undefined ? '' : unit;
  const row = listed(e, printed);
  if (!row) return { ...out, reason: printed.trim() === '' ? 'unit_missing' : 'unit_not_listed' };
  const convert = converter(row);
  const canon = canonicalRow(e);
  if (!convert || !canon) return { ...out, reason: convert ? 'no_canonical_unit' : 'formula_unreadable' };
  const bound = (b: number | null | undefined): number | null => (typeof b === 'number' && Number.isFinite(b) ? convert(b) : null);
  return {
    ...out, value_normalised: convert(Number(text)), unit_normalised: canon.unit,
    ref_low_normalised: bound(input.refLow), ref_high_normalised: bound(input.refHigh), review: false, reason: 'ok',
  };
}
