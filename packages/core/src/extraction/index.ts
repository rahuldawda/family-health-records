// Track A (slice 5): extraction. S5-A PRs add to it, so packages/core/src/index.ts has one writer (docs/stories/SLICE5_6_PLAN.md).
export { matchMarker, nameKey } from './matching.ts';
export type { MatchContext, MatchResult } from './matching.ts';
export { matchRows } from './context.ts';
export type { ReportItem, RowMatch } from './context.ts';
export { normaliseValue, parseUnit } from './units.ts';
export type { NormaliseInput, NormalisedValue } from './units.ts';
export { parsePage } from './parse.ts';
export type { Box, ParsedRow, PositionedText, TextItem } from './parse.ts';
export { confidenceOf } from './confidence.ts';
export type { ConfidenceFeatures } from './confidence.ts';
export { parseThresholds, routeValue, shippedThresholds } from './route.ts';
export type { Origin, Routing, RoutingInput, Source, Thresholds } from './route.ts';
export { extractValues, parseDocument } from './extract.ts';
export type { ExtractedValue, ExtractOptions } from './extract.ts';
