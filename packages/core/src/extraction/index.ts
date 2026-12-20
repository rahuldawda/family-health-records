// Track A (slice 5): extraction. S5-A PRs add to it, so packages/core/src/index.ts has one writer (docs/stories/SLICE5_6_PLAN.md).
export { matchMarker, nameKey } from './matching.ts';
export type { MatchContext, MatchResult } from './matching.ts';
export { matchRows } from './context.ts';
export type { ReportItem, RowMatch } from './context.ts';
export { normaliseValue, parseUnit } from './units.ts';
export type { NormaliseInput, NormalisedValue } from './units.ts';
