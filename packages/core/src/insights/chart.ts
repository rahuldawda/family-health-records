// S5-B6 (STORY-027 AC-3 to AC-7): several series on one chart. Pure state transitions: a refusal returns the chart unchanged with a message key.
import config from './chart-config.json' with { type: 'json' };
import type { Series } from './series.ts';

/** The series limit, from chart-config.json (the one place it is written). */
export const chartConfig: { maxSeries: number } = { maxSeries: config.maxSeries };

export interface Chart { unit: string | null; series: Series[]; selectedBandOf: string | null }
export const emptyChart = (): Chart => ({ unit: null, series: [], selectedBandOf: null });

export type AddResult = { ok: true; chart: Chart } | { ok: false; messageKey: 'chart.tooMany' | 'chart.unitMismatch' | 'chart.alreadyThere'; chart: Chart };

/** Adds a series. Refused when it is already there, when the chart is full, or when its unit differs from the chart's (Q13, working interpretation A: never a shared axis for unlike units). */
export function addSeries(chart: Chart, series: Series, opts: { maxSeries?: number } = {}): AddResult {
  if (chart.series.some((s) => s.markerCode === series.markerCode)) return { ok: false, messageKey: 'chart.alreadyThere', chart };
  if (chart.series.length >= (opts.maxSeries ?? chartConfig.maxSeries)) return { ok: false, messageKey: 'chart.tooMany', chart };
  // two tests that print no unit have nothing in common that could be one axis (STORY-125)
  if (chart.unit !== null && (chart.unit !== series.unit || series.unit === '')) return { ok: false, messageKey: 'chart.unitMismatch', chart };
  return { ok: true, chart: { ...chart, unit: chart.unit ?? series.unit, series: [...chart.series, series] } };
}

const DAY = 86_400_000;
const dayOf = (d: string): number => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d); return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : Number.NaN; };

/** Every calendar year from the first point's to the last point's is labelled; `position` is 0 to 1, linear in calendar days (uneven gaps stay uneven; no time zone is involved). */
export function xAxis(series: readonly Series[]): { years: number[]; position(date: string): number } {
  const days = series.flatMap((s) => s.points.map((p) => dayOf(p.date))).filter(Number.isFinite);
  if (days.length === 0) return { years: [], position: () => 0 };
  const first = Math.min(...days); const last = Math.max(...days);
  const y0 = new Date(first).getUTCFullYear(); const y1 = new Date(last).getUTCFullYear();
  return {
    years: Array.from({ length: y1 - y0 + 1 }, (_, i) => y0 + i),
    position: (date) => (last === first ? 0 : (Math.round((dayOf(date) - first) / DAY) * DAY) / (last - first)),
  };
}

/** A series is told apart by colour, line pattern and the end label, never by marker shape: a point's shape comes only from its own status (tokens.md 4.1, 4.2). */
export interface SeriesStyle { pattern: string; colorRole: string; /** Never set: a series has no marker shape. */ shape?: undefined }
/** tokens.md 4.1 rule 2: series 1 to 4 solid, dashed, dotted, dash-dot; series 5 to 8 repeat them. The colour is chart.series<n+1> (tokens.ts chartSeries1 to chartSeries8). */
const PATTERNS = ['solid', 'dashed', 'dotted', 'dash_dot'];
export const seriesStyle = (index: number): SeriesStyle => {
  const n = Math.max(0, Math.floor(index)) % 8;
  return { pattern: PATTERNS[n % PATTERNS.length]!, colorRole: `chartSeries${n + 1}` };
};

/** Marker codes whose band is drawn: only the selected series' (several bands would overlap). */
export const bandsToDraw = (chart: Chart): string[] => (chart.selectedBandOf !== null && chart.series.some((s) => s.markerCode === chart.selectedBandOf) ? [chart.selectedBandOf] : []);
