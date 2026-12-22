// Track B (slices 5 and 6): trends and insights. S5-B PRs add to it, so packages/core/src/index.ts has one writer.
export * from './emergency-card.ts';
export * from './emergency-entry.ts';
export { statusOf, UNKNOWN_STATUS_CODE } from './status.ts';
export type { Status, StatusInput } from './status.ts';
export { displayUnitOf, displayValue, formatDisplay, roundHalfAway, significantFigures } from './display-unit.ts';
export type { DisplayInput, DisplayValue } from './display-unit.ts';
export { buildSeries, CHART_COLUMNS, STATUS_MARKS } from './series.ts';
export type { ChartRow, LegendEntry, Point, Series, StatusMark } from './series.ts';
export { addSeries, bandsToDraw, chartConfig, emptyChart, seriesStyle, xAxis } from './chart.ts';
export type { AddResult, Chart, SeriesStyle } from './chart.ts';
export { chartValuesRequest, MAX_MARKERS_PER_READ } from './chart-request.ts';
export type { ChartValuesRequest } from './chart-request.ts';
export { CHART_ERROR_KEYS, createChartApi, toChartRow } from './chart-api.ts';
export type { ChartApi, ChartReadResult } from './chart-api.ts';
