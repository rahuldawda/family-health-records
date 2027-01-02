// Clinical rule (O1, accepted by the team lead 22 Dec 2026; hold d narrowed in docs/clinical/auto-accept-hold-d.md): a value is NEVER auto-accepted, whatever its confidence, when the
// dictionary's own flags say it needs a person. Read from the dictionary where it has a flag, and from one small table where the clinical classification names the row:
//   a. the entry has `tier: lookalike`, or is the target of a top-level context rule with `review` set, or has an `ambiguous_label` rule (HDL/LDL, T3/T4, D2/D3, VLDL labels);
//      the match itself was flagged for review, or was only a fuzzy suggestion (a fuzzy match has no marker code at all, so it cannot be accepted; held here as well, as a second lock);
//   b. the unit is missing or not in the entry's `accepted_units`;
//   c. the printed value has an inequality sign (<, >, <=, >=);
//   d. the row used an unverified fact: UNVERIFIED_LABELS (the printed label is one the dictionary lists without a source), UNVERIFIED_UNITS (the printed unit's conversion is unsourced or
//      held for review), a PP glucose label that states a timing other than 2 hours, or an entry whose mapping is unverified for every row (WHOLE_ENTRY). A frequency or usage claim does not hold.
//   e. the entry is `unitless` (a ratio, pH): no unit on the row can show that it was read from the right line (docs/clinical/unitless-markers.md).
// A held value is pending; its confidence is unchanged. No medical threshold lives here.
import { markerDictionary, getMarker } from '../markers/index.ts';
import { entryOf, foldUnit } from './units.ts';

export type HoldReason = 'range_scale' | 'lookalike' | 'review_context' | 'ambiguous_label' | 'match_review' | 'fuzzy' | 'unit' | 'inequality' | 'unverified_entry' | 'unverified_label' | 'unverified_unit' | 'urea_no_range' | 'on_strict_limit' | 'range_in_words' | 'range_with_unit' | 'range_second_line' | 'timing' | 'unitless' | 'row_context' | 'heading_unknown' | 'no_possible_range' | 'outside_possible_range' | 'far_outside_range';

interface Rule { type?: string; id?: string }
interface Ctx { target?: string; review?: boolean }
const reviewTargets = new Set(((markerDictionary.context_rules as Ctx[] | undefined) ?? []).filter((r) => r.review === true && typeof r.target === 'string').map((r) => r.target!));

/** The entry's mapping is unverified for every row of it (clinical classification, hold d). */
const WHOLE_ENTRY: ReadonlySet<string> = new Set(['T3_TOTAL', 'URINE_PROTEIN']);
/** Printed labels the dictionary lists without a source, per marker; compared lower-case with spaces and punctuation removed. */
const UNVERIFIED_LABELS: Readonly<Record<string, readonly string[]>> = {
  HDL_C: ['Good Cholesterol'], LDL_C: ['Bad Cholesterol'], WBC: ['TLC'], NEUT_PCT: ['Polymorphs', 'DLC-N'],
};
/** Units whose conversion is ours or flagged: 'converted' is every accepted unit of the entry whose factor is not 1; others are named units. */
const UNVERIFIED_UNITS: Readonly<Record<string, 'converted' | readonly string[]>> = { URIC_ACID: 'converted', FT3: 'converted', TSH: ['mIU/mL'] };

const squash = (s: string): string => s.normalize('NFKC').toLowerCase().replace(/[^a-z0-9]/g, '');
const labelHeld = (code: string, label: string): boolean => (UNVERIFIED_LABELS[code] ?? []).some((l) => squash(l) === squash(label));
function unitHeld(code: string, unit: string | null): boolean {
  const rule = UNVERIFIED_UNITS[code];
  if (!rule) return false;
  if (unit === null) return true;
  if (rule !== 'converted') return rule.some((u) => foldUnit(u) === foldUnit(unit));
  const e = entryOf(code);
  const row = e?.accepted_units.find((u) => foldUnit(u.unit) === foldUnit(unit));
  return !row || row.factor_to_canonical !== 1;
}
/** A glucose "PP" label that states a timing other than 2 hours ("1 hr", "90 min", "1.5 hour"): a different test than the one the entry is for. */
function timingHeld(code: string, label: string): boolean {
  if (code !== 'GLU_PP') return false;
  const re = /(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|minutes?|mins?|m)\b/gi;
  for (const m of label.matchAll(re)) {
    const hours = /^h/i.test(m[2]!) ? Number(m[1]) : Number(m[1]) / 60;
    if (hours !== 2) return true;
  }
  return false;
}

/** A limit the report words as strict ("< 200", "below 200", "> 40", "more than 40"): a value printed exactly on it, with no printed flag, needs a person to say which side it is. */
const STRICT_LIMIT = /^\s*(?:<(?!=)|>(?!=)|below\b|less than\b|above\b|more than\b)/i;
export function onStrictLimit(r: { value: number | null; ref_range_text: string | null; ref_low: number | null; ref_high: number | null; flag_printed: string | null }): boolean {
  return r.flag_printed === null && r.value !== null && STRICT_LIMIT.test(r.ref_range_text ?? '') && (r.value === r.ref_low || r.value === r.ref_high);
}

/** A limit read from a range that ends in the row's unit ("13 - 17 g/dL"). The golden set has no such row either: it waits, as a limit in words does. */
export const rangeWithUnit = (r: { ref_range_text: string | null; ref_low: number | null; ref_high: number | null; unit_text: string | null }): boolean =>
  (r.ref_low !== null || r.ref_high !== null) && r.unit_text !== null && foldUnit(r.ref_range_text ?? '').endsWith(foldUnit(r.unit_text));

/** A limit read from words ("below 200", "up to 40", "upto 40"). The golden set has no such row, so their error rate is not measured: they wait (security SV1). */
export const rangeInWords = (r: { ref_range_text: string | null; ref_low: number | null; ref_high: number | null }): boolean =>
  (r.ref_low !== null || r.ref_high !== null) && /^\s*(?:below|less than|up ?to|above|more than)\b/i.test(r.ref_range_text ?? '');

export interface GateInput {
  marker_code: string | null; unit_recognised: boolean; value_text: string;
  /** the printed label and unit of the row; when the label is not given, the whole entry is held for the markers that have an unverified label */
  label?: string | null; unit_text?: string | null;
  /** the printed upper limit of the row, null when none was read */
  ref_high?: number | null;
  /** how the marker was matched: a fuzzy suggestion, or a match the dictionary flags for review */
  match?: { review: boolean; suggestion: string | null; /** STORY-124: a label put together of these names of the test */ names?: readonly string[] | undefined };
  /** STORY-124: the printed name, unit, value and range of a digital row agree (certain-row.ts): a look-alike tier, and a test without a unit, do not hold it */
  certain?: boolean;
}

/** Why a value may never be auto-accepted, or null. An unknown marker is held too (no entry, no evidence). */
export function holdReason(i: GateInput): HoldReason | null {
  const e = i.marker_code === null ? undefined : getMarker(i.marker_code);
  if (!e) return i.match?.suggestion != null ? 'fuzzy' : 'lookalike';
  if (i.match?.suggestion != null) return 'fuzzy';
  if (e.tier === 'lookalike' && i.certain !== true) return 'lookalike';
  if (reviewTargets.has(e.code)) return 'review_context';
  if (Array.isArray(e.context_rules) && (e.context_rules as Rule[]).some((r) => r.type === 'ambiguous_label')) return 'ambiguous_label';
  if (i.match?.review === true) return 'match_review';
  if (e.unitless === true && i.certain !== true) return 'unitless';
  if (i.unit_recognised !== true) return 'unit';
  // Without a printed upper limit, urea and BUN can't be told apart.
  if (e.code === 'UREA' && i.ref_high === null) return 'urea_no_range';
  if (/^\s*[<>\u2264\u2265]/.test(i.value_text)) return 'inequality';
  if (WHOLE_ENTRY.has(e.code)) return 'unverified_entry';
  if (UNVERIFIED_LABELS[e.code] && (i.label === undefined || i.label === null || labelHeld(e.code, i.label) || (i.match?.names !== undefined && i.match.names.every((n) => labelHeld(e.code, n))))) return 'unverified_label';
  if (unitHeld(e.code, i.unit_text ?? null)) return 'unverified_unit';
  if (timingHeld(e.code, i.label ?? '')) return 'timing';
  return null;
}
