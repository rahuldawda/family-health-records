// STORY-125, ADR-014 part 2: why a value the app read waits for a person, as one fixed code stored with it (`lab_values.wait_reason`), and what a screen does with the code. Pure; no text of a report is in a code.
// The codes are the reader's own (`review_reason` and `hold` of extract.ts), and a few for what only the whole file shows or what holds without a word of its own.
import type { HoldReason } from './auto-accept-gate.ts';
import type { ExtractedValue } from './extract.ts';
import { entryOf } from './units.ts';

/** Only the whole file shows these (values.ts). */
export type FileHold = 'two_people' | 'two_dates' | 'other_sample' | 'page_not_certain' | 'two_values';
export type WaitReason = NonNullable<ExtractedValue['review_reason']> | HoldReason | FileHold
  /** The name is not one of the app's list (the reader files it under `lookalike`, which also means a name that is easy to mix up). */
  | 'name_unknown'
  /** Nothing speaks against the row: the page is a scan, and a scan is never taken without a person. */
  | 'not_digital'
  /** The score was below the floor. */
  | 'low_confidence';

/** Reasons with which the row is read as printed: only the app's list, or a check it cannot make, holds it (docs/clinical/check-groups.md). They count as clear only on a page with a text layer. */
export const CLEAR_REASONS = ['unverified_label', 'range_in_words', 'range_with_unit', 'on_strict_limit', 'unitless', 'no_possible_range', 'not_digital'] as const satisfies readonly WaitReason[];
/** Every reason, the most doubtful first: whose row it is, of which day and sample; the number; which test; the range; then what is smaller. The last seven are `CLEAR_REASONS`. */
export const BY_DOUBT: readonly WaitReason[] = [
  'two_people', 'two_dates', 'other_sample',
  'value_unreadable', 'range_reversed', 'unit_plausibility', 'outside_possible_range', 'two_values',
  'row_context', 'fuzzy', 'ambiguous_label', 'lookalike', 'match_review', 'review_context', 'timing', 'urea_no_range', 'unit', 'unverified_entry', 'unverified_unit',
  'range_scale', 'range_second_line', 'page_not_certain', 'name_unknown', 'inequality', 'qualifier', 'far_outside_range', 'low_confidence', 'heading_unknown',
  ...CLEAR_REASONS,
];
/** The one code of a waiting value: of all that apply, the most doubtful, so that a harmless reason never hides a serious one. Null for a value the app took by itself. */
export function waitReasonOf(v: Pick<ExtractedValue, 'verification_status' | 'marker_code' | 'review_reason' | 'hold' | 'source' | 'doubts'> & { file_hold?: FileHold }): WaitReason | null {
  if (v.verification_status !== 'pending') return null;
  // for a name that is not in the list the gate says `lookalike`
  const hold: WaitReason | null = v.marker_code === null && (v.hold === null || v.hold === 'lookalike') ? 'name_unknown' : v.hold;
  const all = [v.review_reason, hold, v.file_hold, ...(v.doubts ?? [])].filter((r): r is WaitReason => r !== null && r !== undefined);
  // a code that is not in the list yet has index -1: it comes first
  return all.sort((a, b) => BY_DOUBT.indexOf(a) - BY_DOUBT.indexOf(b))[0] ?? (v.source === 'digital' ? 'low_confidence' : 'not_digital');
}

/** What to check, one line per doubtful row (the words are the catalogue's; docs/design: "What to check"). `all`: every part of the row. */
export type Doubt = 'name' | 'sign' | 'noUnit' | 'number' | 'range' | 'fit' | 'heading' | 'all';
/** The one list of what a reason means for the person who checks (clinical-data-specialist, 1 Jan 2027, docs/clinical/check-groups.md): what to check, and on which pages the reason leaves nothing to check. */
const REASONS: Record<WaitReason, Doubt | { clearOn: 'any' } | { clearOn: 'digital'; else: Doubt }> = {
  not_digital: { clearOn: 'any' },
  // only our lists, or a check we cannot make, hold these. On a scan the letters may be misread too, so there they stay in doubt
  no_possible_range: { clearOn: 'digital', else: 'all' }, unitless: { clearOn: 'digital', else: 'all' }, unverified_label: { clearOn: 'digital', else: 'name' },
  on_strict_limit: { clearOn: 'digital', else: 'range' }, range_in_words: { clearOn: 'digital', else: 'range' }, range_with_unit: { clearOn: 'digital', else: 'range' },
  name_unknown: 'all', // stands under "New tests"
  unverified_entry: 'name', lookalike: 'name', fuzzy: 'name', ambiguous_label: 'name', match_review: 'name', review_context: 'name', timing: 'name', urea_no_range: 'name',
  unit: 'fit', unit_plausibility: 'fit', outside_possible_range: 'fit', unverified_unit: 'all', value_unreadable: 'number', inequality: 'sign', qualifier: 'sign',
  range_reversed: 'range', range_scale: 'range', range_second_line: 'range', row_context: 'heading',
  heading_unknown: { clearOn: 'digital', else: 'heading' }, // and only when the heading was kept: it must stand above the group (check-groups.md; security L3, 2 Jan 2027)
  page_not_certain: 'all', low_confidence: 'all', two_people: 'all', two_dates: 'all', other_sample: 'all', two_values: 'all', far_outside_range: 'all',
};
export interface Waiting { waitReason?: string | null; unitOriginal: string | null; valueOriginal?: string | null; markerCode?: string | null; printedHeading?: string | null; /** The page's own text was read (`text_layer`). Absent: not known, which counts as a scan. */ digital?: boolean }

/** A result in words that one lost word turns round ("Non-reactive", "Positive"): only words of a urine or a smear test may be ticked in a group. */
function turnsRound(v: Waiting): boolean {
  if (!v.markerCode || !/\p{L}/u.test(v.valueOriginal ?? '')) return false;
  const specimen = entryOf(v.markerCode)?.specimen ?? [];
  return !(v.markerCode.startsWith('SMEAR_') || (specimen.length > 0 && specimen.every((s) => s === 'urine')));
}
/** What to check on a waiting value, or null when it was read clearly. A code this build does not know, or none (a value from before), is a doubt. */
export function doubtOf(v: Waiting): Doubt | null {
  const code = v.waitReason;
  if (!code || !Object.hasOwn(REASONS, code)) return 'all';
  if (code === 'unit' && (v.unitOriginal ?? '').trim() === '') return 'noUnit';
  const r = REASONS[code as WaitReason];
  if (typeof r === 'string') return r;
  if (r.clearOn === 'digital' && v.digital !== true) return r.else;
  if (code === 'heading_unknown' && (v.printedHeading ?? '').trim() === '') return 'heading';
  if (/^\s*[<>≤≥]/.test(v.valueOriginal ?? '')) return 'sign'; // one code is stored, and it may hide the sign
  return turnsRound(v) ? 'all' : null;
}
