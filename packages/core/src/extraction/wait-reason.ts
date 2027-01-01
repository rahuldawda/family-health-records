// STORY-125, ADR-014 part 2: why a value the app read waits for a person, as one fixed code stored with it (`lab_values.wait_reason`), and what a screen does with the code. Pure; no text of a report is in a code.
// The codes are the reader's own (`review_reason` and `hold` of extract.ts), and a few for what only the whole file shows or what holds without a word of its own.
import type { HoldReason } from './auto-accept-gate.ts';
import type { ExtractedValue } from './extract.ts';

/** Only the whole file shows these (values.ts). */
export type FileHold = 'two_people' | 'two_dates' | 'other_sample' | 'page_not_certain' | 'two_values';
export type WaitReason = NonNullable<ExtractedValue['review_reason']> | HoldReason | FileHold
  /** The name is not one of the app's list (the reader files it under `lookalike`, which also means a name that is easy to mix up). */
  | 'name_unknown'
  /** Nothing speaks against the row: the page is a scan, and a scan is never taken without a person. */
  | 'not_digital'
  /** The score was below the floor. */
  | 'low_confidence';

/** The one code of a waiting value; null for a value the app took by itself. What is wrong with the row itself comes before what the file says. */
export function waitReasonOf(v: Pick<ExtractedValue, 'verification_status' | 'marker_code' | 'review_reason' | 'hold' | 'source'> & { file_hold?: FileHold }): WaitReason | null {
  if (v.verification_status !== 'pending') return null;
  if (v.review_reason !== null && v.review_reason !== 'qualifier') return v.review_reason;
  if (v.hold === 'row_context') return v.hold;
  if (v.marker_code === null) return v.hold === 'fuzzy' ? 'fuzzy' : 'name_unknown';
  return v.hold ?? v.review_reason ?? v.file_hold ?? (v.source === 'digital' ? 'low_confidence' : 'not_digital');
}

/** What to check, one line per doubtful row (the words are the catalogue's; docs/design: "What to check"). `all`: every part of the row. */
export type Doubt = 'name' | 'sign' | 'noUnit' | 'number' | 'range' | 'fit' | 'heading' | 'all';
const DOUBTS: Record<WaitReason, Doubt | null> = {
  value_unreadable: 'number', range_reversed: 'range', unit_plausibility: 'fit', qualifier: 'sign', inequality: 'sign',
  range_scale: 'range', range_second_line: 'range', range_in_words: 'range', range_with_unit: 'range', on_strict_limit: 'range', urea_no_range: 'range',
  lookalike: 'name', fuzzy: 'name', ambiguous_label: 'name', match_review: 'name', review_context: 'name', unverified_label: 'name',
  unit: 'fit', outside_possible_range: 'fit', row_context: 'heading', two_people: 'all', two_dates: 'all', other_sample: 'all', page_not_certain: 'all', two_values: 'all',
  unverified_entry: 'all', unverified_unit: 'all', timing: 'all', unitless: 'all', no_possible_range: 'all', name_unknown: 'all', low_confidence: 'all',
  // the only code with nothing to look for (the clinical reviewer confirms this list)
  not_digital: null,
};
/** What to check on a waiting value, or null when the app has no doubt about it. A code this build does not know, or none (a value from before), is a doubt. */
export function doubtOf(v: { waitReason?: string | null; unitOriginal: string | null }): Doubt | null {
  const code = v.waitReason;
  if (!code || !Object.hasOwn(DOUBTS, code)) return 'all';
  if (code === 'unit' && (v.unitOriginal ?? '').trim() === '') return 'noUnit';
  return DOUBTS[code as WaitReason];
}
