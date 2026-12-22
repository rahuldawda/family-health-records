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
// S5-B8 (STORY-028): the Home health summary.
export { buildSummary, outOfRangeCodes, summaryConfig } from './summary.ts';
export type { ChartValue, Summary, SummaryCard, SummaryChange, SummaryOptions } from './summary.ts';
export { cardLabel, changeSentence, englishEnv, rangeLine, unitInWords } from './summary-text.ts';
export type { TextEnv, Translate as SummaryTranslate } from './summary-text.ts';
export { createSummaryApi } from './summary-api.ts';
export type { SummaryApi, SummaryRead, SummaryReadResult } from './summary-api.ts';
export { createSummaryController } from './summary-state.ts';
export type { SummaryController, SummaryState, SummaryView } from './summary-state.ts';
export { waitingActors } from './summary-waiting.ts';
export type { WaitingRows } from './summary-waiting.ts';
