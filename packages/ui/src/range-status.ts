// S5-B6 (STORY-074): the shared spec of the five range statuses. packages/ui has no React: the apps draw it (markup tests live in apps/web and apps/mobile).
// Icon, colour role and word key per status; the colour is never the only difference. Words come from the catalogue (status.*); no advice or interpretation word exists here.
// The status itself is decided in @fhr/core (insights/status.ts), never here. Contract: docs/design/contracts/S5-B6.md.
import type { ColorRole } from './tokens.ts';

/** 'unclear' is only for a result printed with a sign (SIGNED-VALUES.md). */
export type RangeState = 'high' | 'low' | 'in_range' | 'no_range' | 'unclear';
export const RANGE_STATES: readonly RangeState[] = ['high', 'low', 'in_range', 'no_range', 'unclear'];

export interface RangeStatusSpec { state: RangeState; icon: string; colorRole: ColorRole; wordKey: string }

const SPECS: Record<RangeState, RangeStatusSpec> = {
  high: { state: 'high', icon: 'arrow_upward', colorRole: 'statusHigh', wordKey: 'status.high' },
  low: { state: 'low', icon: 'arrow_downward', colorRole: 'statusLow', wordKey: 'status.low' },
  in_range: { state: 'in_range', icon: 'check_circle', colorRole: 'statusInRange', wordKey: 'status.inRange' },
  no_range: { state: 'no_range', icon: 'remove', colorRole: 'statusNoRange', wordKey: 'status.noRange' },
  unclear: { state: 'unclear', icon: 'help_outline', colorRole: 'statusNoRange', wordKey: 'status.unclear' },
};

/** An unknown or missing state gives the no_range spec: it never renders as in range (STORY-074 edge "Error"). The screen logs the registered code, never the value. */
export const rangeStatusSpec = (state: string): RangeStatusSpec => (Object.hasOwn(SPECS, state) ? SPECS[state as RangeState] : SPECS.no_range);

/** The two extra labels shown as chips beside a value (contract section 1). */
export const STATUS_CHIPS = {
  unverified: { icon: 'help', colorRole: 'statusUnverified', containerRole: 'statusUnverifiedContainer', onContainerRole: 'statusUnverifiedOnContainer', wordKey: 'status.unverified' },
  sourceDeleted: { icon: 'link_off', colorRole: 'statusSourceDeleted', containerRole: 'statusSourceDeletedContainer', onContainerRole: 'statusSourceDeletedOnContainer', wordKey: 'status.sourceDeleted' },
  // STORY-114: the neutral style of "Unverified", with the edit icon (CORRECTIONS.md section 7)
  corrected: { icon: 'edit', colorRole: 'statusUnverified', containerRole: 'statusUnverifiedContainer', onContainerRole: 'statusUnverifiedOnContainer', wordKey: 'changes.corrected' },
  // STORY-127: a value the app did not read and a person added: the same neutral style
  typed: { icon: 'edit', colorRole: 'statusUnverified', containerRole: 'statusUnverifiedContainer', onContainerRole: 'statusUnverifiedOnContainer', wordKey: 'checkAll.typed' },
} as const satisfies Record<string, { icon: string; colorRole: ColorRole; containerRole: ColorRole; onContainerRole: ColorRole; wordKey: string }>;

export interface RangeLabelInput { marker: string; value: string; unit: string; word: string; low?: string | null; high?: string | null }

/** The catalogue's English sentences (packages/i18n/locales/en/status.json, `status.label.*`), used when the caller passes no `t`. A ui test keeps the two in step. */
export const LABEL_TEMPLATES = {
  'status.label.range': '{{head}}, report range {{low}} to {{high}}',
  'status.label.under': '{{head}}, report range under {{high}}',
  'status.label.over': '{{head}}, report range over {{low}}',
} as const;
type LabelKey = keyof typeof LABEL_TEMPLATES;
export type Translate = (key: string, vars: Record<string, string>) => string;
const fill = (key: LabelKey, vars: Record<string, string>): string => LABEL_TEMPLATES[key].replace(/\{\{(\w+)\}\}/g, (_, k: string) => vars[k] ?? '');

/**
 * "<marker> <value> <unit>, <status word>, report range <low> to <high>", from the catalogue sentences (pass the app's `t` so a translation can reorder the words).
 * With no range printed there is no range part (the word says "No range on report"), and a missing bound is never replaced by a made-up number.
 */
export function rangeStatusLabel(i: RangeLabelInput, t?: Translate): string {
  const head = `${i.marker} ${i.value} ${i.unit}, ${i.word}`;
  const lo = i.low ?? null; const hi = i.high ?? null;
  const say = (key: LabelKey, vars: Record<string, string>): string => (t ? t(key, vars) : fill(key, vars));
  if (lo !== null && hi !== null) return say('status.label.range', { head, low: lo, high: hi });
  if (hi !== null) return say('status.label.under', { head, high: hi });
  if (lo !== null) return say('status.label.over', { head, low: lo });
  return head;
}
