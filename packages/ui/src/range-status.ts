// S5-B6 (STORY-074): the shared spec of the four range statuses. The apps draw it (markup tests live in apps/web and apps/mobile); the rules live here once.
// Icon, colour role and words per status; the colour is never the only difference. The words are the catalogue strings (English here for the label and the tests; screens use
// the keys). No advice or interpretation word exists in this file. The status itself is decided in @fhr/core (insights/status.ts), never here.
import type { ColorRole } from './tokens.ts';

export type RangeStatusKey = 'high' | 'low' | 'in_range' | 'no_range';
export const RANGE_STATUS_KEYS: readonly RangeStatusKey[] = ['high', 'low', 'in_range', 'no_range'];

export interface RangeStatusSpec {
  icon: string;
  /** The token role of the icon and the word on `surface`. */
  colorRole: ColorRole;
  wordKey: string;
  /** English catalogue text. */
  word: string;
}

export const RANGE_STATUS: Record<RangeStatusKey, RangeStatusSpec> = {
  high: { icon: 'arrow_upward', colorRole: 'error', wordKey: 'status.high', word: 'High' },
  low: { icon: 'arrow_downward', colorRole: 'primary', wordKey: 'status.low', word: 'Low' },
  in_range: { icon: 'check', colorRole: 'onSurfaceVariant', wordKey: 'status.inRange', word: 'In range' },
  no_range: { icon: 'remove', colorRole: 'onSurfaceVariant', wordKey: 'status.noRange', word: 'No range on report' },
};

/** An unknown status shows as "No range on report" (STORY-074 edge "Error"); the screen logs the registered code `range_flag_unknown`, never the value. */
export const specFor = (status: string): RangeStatusSpec => (Object.hasOwn(RANGE_STATUS, status) ? RANGE_STATUS[status as RangeStatusKey] : RANGE_STATUS.no_range);

export interface RangeLabelInput {
  marker: string; value: string; unit: string;
  status: string;
  /** The report's printed bounds, as text to show. Both set: "report range <low> to <high>". */
  low?: string | null; high?: string | null;
  /** One-sided range as printed ("< 200"): used when only one bound is known. */
  rangeText?: string | null;
}

/** "<marker> <value> <unit>, <status word>, report range <low> to <high>"; with no range the label ends with "No range on report" and never shows a made-up range. */
export function rangeStatusLabel(i: RangeLabelInput): string {
  const head = `${i.marker} ${i.value} ${i.unit}`.trim();
  const spec = specFor(i.status);
  if (spec === RANGE_STATUS.no_range) return `${head}, ${spec.word}`;
  if (i.low && i.high) return `${head}, ${spec.word}, report range ${i.low} to ${i.high}`;
  if (i.rangeText) return `${head}, ${spec.word}, report range ${i.rangeText}`;
  return `${head}, ${spec.word}`;
}
