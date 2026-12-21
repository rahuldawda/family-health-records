// Track B (slices 5 and 6): trends and insights. S5-B PRs add to it, so packages/core/src/index.ts has one writer.
export * from './emergency-card.ts';
export { statusDetail, statusOf, UNKNOWN_FLAG_CODE } from './status.ts';
export type { RangeStatus, StatusInput, StatusResult } from './status.ts';
export { defaultDisplayUnit, displayValue, fromCanonical, printedDecimals, printedFigures, roundHalfAway, roundSignificant } from './display-unit.ts';
export type { DisplayRow, DisplayValue } from './display-unit.ts';
export {
  addSeries, buildAxis, buildSeries, CHART_WORD_KEYS, MAX_SERIES, SERVER_MAX_MARKERS, NO_RESULTS_WORD_KEY, SOURCE_DELETED_MARK, STATUS_MARKS, styleFor, UNVERIFIED_MARK, xOf,
} from './series.ts';
export type { AddSeriesResult, ChartAxis, ChartRow, LegendEntry, Mark, MarkShape, Series, SeriesPoint, SeriesStyle } from './series.ts';
export { CHART_ERROR_KEYS, createChartApi, toChartRow } from './chart-api.ts';
export type { ChartApi, ChartReadResult } from './chart-api.ts';
export * from './emergency-entry.ts';
