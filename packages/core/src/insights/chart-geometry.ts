// S5-B7 (ADR-011 decision 1; STORY-026, STORY-027 AC-2, AC-4): the geometry of a trend chart. Pure: series in, plain shapes out. No platform code, no I/O, no timers, no globals.
// Both draw layers (web DOM <svg>, Android react-native-svg) place exactly what this returns, so there is one set of rules and one set of tests.
// Positions are by date (uneven gaps stay uneven); every calendar year from the first to the last result has a slot and a label; the plot is `pxPerYear` wide per year.
// Series differ by colour and line pattern (chart.ts seriesStyle); a point's shape comes from its own status only (circle, triangles, diamond), hollow when unverified.
import { seriesStyle } from './chart.ts';
import type { Point, Series } from './series.ts';

export type MarkerKind = 'circle' | 'triangle-up' | 'triangle-down' | 'diamond';
export type ChartScale = 'standard' | 'calm' | 'doctor';

/** Sizes in px or dp. Tokens: markers at least 12 (Calm 16, Doctor 20); touch targets 48 (Calm 56); labels 16 (Calm 20, Doctor 24); offset 8; year slot at least 56. */
export const CHART_SIZES: Record<ChartScale, { marker: number; hit: number; text: number; line: number; badge: number }> = {
  standard: { marker: 12, hit: 48, text: 16, line: 3, badge: 16 },
  calm: { marker: 16, hit: 56, text: 20, line: 3, badge: 16 },
  doctor: { marker: 20, hit: 56, text: 24, line: 3, badge: 20 },
};
export const SAME_DAY_OFFSET = 8;
export const MIN_YEAR_SLOT = 56;
/**
 * The year slot of a chart in a view `viewWidth` wide (the scrolling region, `pad` at each side), with labels `textPx` high. Never under 56 or under the width of a year label. When the years fit, they share the
 * view; when the chart scrolls, a whole number of years fills it, so that at the latest results the left edge falls between two years and no year label is cut.
 */
export function fitYearSlot(viewWidth: number, years: number, pad: number, textPx: number): number {
  const min = Math.max(MIN_YEAR_SLOT, Math.ceil(textPx * 2.4) + 8); // four digits of about 0.6 of the text height, and 8 between labels
  if (years <= 0) return min;
  if (years * min + 2 * pad <= viewWidth) return Math.floor((viewWidth - 2 * pad) / years);
  return Math.max(min, (viewWidth - pad) / Math.max(1, Math.floor((viewWidth - pad) / min)));
}
/** The width the fixed value axis takes at the left: room for the longest tick label. */
const AXIS_CHARS = 6;

export interface LayoutOptions {
  /** The drawing area of the plot (without the fixed axis), px or dp. */
  width: number;
  height: number;
  /** Width of one calendar year, at least MIN_YEAR_SLOT (a smaller value is raised). */
  pxPerYear: number;
  scale: ChartScale;
  /** The person's text size as a factor (1 is the default size; 2 is 200%): chart text, and the room for it, grow with it. */
  textScale?: number;
  /** The one person the chart is for. A point that carries another `profile_id` is dropped and counted (optional: `rowsOfPerson` filters rows before they become series). */
  personId?: string;
  /** The series whose band is drawn (default: the first). */
  selected?: string | null;
}

/** The year slot for a given available width: the larger of 56 and width divided by the number of years (web 1280 draws 13 years without scrolling). */
export function yearSlot(availableWidth: number, years: number): number {
  return years <= 0 ? MIN_YEAR_SLOT : Math.max(MIN_YEAR_SLOT, Math.floor(availableWidth / years));
}

export interface PlacedPoint {
  id: string; markerCode: string; seriesIndex: number; date: string;
  x: number; y: number; kind: MarkerKind; hollow: boolean; badge: boolean; offset: number;
  hit: { x: number; y: number; w: number; h: number };
}
export interface PlacedSegment { markerCode: string; seriesIndex: number; fromId: string; toId: string; x1: number; y1: number; x2: number; y2: number; /** The point the line runs into is unverified: the segment is drawn dashed. */ dashed: boolean }
export interface BandStep { fromDate: string; low: number | null; high: number | null }
export interface BandRect { fromDate: string; x: number; width: number; low: number | null; high: number | null; yLow: number | null; yHigh: number | null; top: number; bottom: number }
export interface EndLabel { markerCode: string; seriesIndex: number; x: number; y: number }
export interface Layout {
  years: number[];
  /** Width of the scrolling plot: `pxPerYear` per year. */
  scrollWidth: number;
  height: number;
  plot: { left: number; right: number; top: number; bottom: number };
  axis: { width: number; ticks: Array<{ value: number; y: number }> };
  yearTicks: Array<{ year: number; x: number; xEnd: number; center: number }>;
  points: PlacedPoint[];
  segments: PlacedSegment[];
  /** One per series and day with two or more values: the stack button of STORY-026 AC-4; `hit` covers all of its points. */
  stacks: Array<{ markerCode: string; date: string; ids: string[]; hit: { x: number; y: number; w: number; h: number } }>;
  /** Plot x of a date (0 to scrollWidth), linear in calendar days from 1 January of the first year to 1 January after the last. */
  dayX: (date: string) => number;
  /** Space the draw layer leaves at each side of the plot so a marker at the edge is not cut (half a touch target). */
  pad: number;
  bandSteps: BandStep[];
  bands: BandRect[];
  endLabels: EndLabel[];
  /** Rows of another person that were left out. */
  dropped: number;
  yDomain: { min: number; max: number };
}

const DAY = 86_400_000;
const dayOf = (d: string): number => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d); return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : Number.NaN; };

export function kindOf(p: Pick<Point, 'status'>): MarkerKind {
  return p.status === 'high' ? 'triangle-up' : p.status === 'low' ? 'triangle-down' : p.status === 'no_range' ? 'diamond' : 'circle';
}

/** Round, readable ticks (1, 2, 5 times a power of ten) across [min, max]. */
export function niceTicks(min: number, max: number, count = 5): { min: number; max: number; ticks: number[] } {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return { min: 0, max: 1, ticks: [0, 1] };
  if (max === min) { const pad = Math.abs(min) * 0.1 || 1; min -= pad; max += pad; }
  const span = max - min;
  const raw = span / Math.max(1, count - 1);
  const mag = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / mag;
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10) * mag;
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  const decimals = Math.max(0, -Math.floor(Math.log10(step)) + 1);
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Number(v.toFixed(decimals)));
  return { min: ticks[0] ?? lo, max: ticks[ticks.length - 1] ?? hi, ticks };
}

/** The distinct, ordered steps of the printed band of one series: a step starts where the printed range changed (never a guessed band). */
export function bandSteps(series: Series | undefined): BandStep[] {
  const steps: BandStep[] = [];
  if (!series) return steps;
  for (const p of series.points) {
    const low = p.band?.low ?? null; const high = p.band?.high ?? null;
    const last = steps[steps.length - 1];
    if (!last || last.low !== low || last.high !== high) steps.push({ fromDate: p.date, low, high });
  }
  return steps;
}

/**
 * Lays the chart out. `series` may be in any order; the first is series 0. A point that carries a `profile_id` other than `personId` is left out and counted in `dropped`
 * (the chart is for one person). Same-day points of one series are offset 8 each and not joined by a line; a day with two or more is a stack with its own hit rectangle.
 */
export function layoutChart(input: ReadonlyArray<Series>, o: LayoutOptions): Layout {
  const size = CHART_SIZES[o.scale];
  const textPx = size.text * (o.textScale ?? 1);
  let dropped = 0;
  const series: Series[] = input.map((s) => {
    const kept = s.points.filter((p) => {
      const owner = (p as unknown as { profile_id?: unknown }).profile_id;
      if (typeof owner === 'string' && o.personId !== undefined && owner !== o.personId) { dropped++; return false; }
      return true;
    });
    return kept.length === s.points.length ? s : { ...s, points: kept };
  });
  const all = series.flatMap((s) => s.points);
  const days = all.map((p) => dayOf(p.date)).filter(Number.isFinite);
  const pxPerYear = Math.max(MIN_YEAR_SLOT, o.pxPerYear);
  const axisWidth = Math.ceil(AXIS_CHARS * textPx * 0.6) + 8;
  const top = Math.ceil(size.hit / 2);
  const bottom = o.height - (textPx + 16);
  const empty = days.length === 0;
  const y0 = empty ? 0 : new Date(Math.min(...days)).getUTCFullYear();
  const y1 = empty ? -1 : new Date(Math.max(...days)).getUTCFullYear();
  const years = Array.from({ length: Math.max(0, y1 - y0 + 1) }, (_, i) => y0 + i);
  const scrollWidth = years.length * pxPerYear;
  const pad = Math.ceil(size.hit / 2);
  const plotLeft = 0;
  const plotRight = scrollWidth;
  const startDay = empty ? 0 : Date.UTC(y0, 0, 1);
  const endDay = empty ? 1 : Date.UTC(y1 + 1, 0, 1);
  const xOf = (date: string): number => {
    const f = (dayOf(date) - startDay) / (endDay - startDay || DAY);
    return empty ? 0 : f * scrollWidth;
  };
  const slot = years.length > 0 ? (plotRight - plotLeft) / years.length : 0;
  const yearTicks = years.map((year, i) => ({ year, x: plotLeft + i * slot, xEnd: plotLeft + (i + 1) * slot, center: plotLeft + (i + 0.5) * slot }));

  // value scale: every point and the drawn band of the selected series
  const selectedKey = o.selected ?? series[0]?.markerCode ?? null;
  const selected = series.find((s) => s.markerCode === selectedKey) ?? series[0];
  const steps = bandSteps(selected);
  const values = all.map((p) => p.value);
  for (const b of steps) { if (b.low !== null) values.push(b.low); if (b.high !== null) values.push(b.high); }
  // an upper-only band needs room below its limit, a lower-only band above it, so some of the band is always drawn (never a zero-height band on the axis edge)
  const spread = values.length > 0 ? Math.max(...values) - Math.min(...values) : 0;
  const room = spread > 0 ? spread * 0.2 : Math.abs(values[0] ?? 1) * 0.2 || 1;
  for (const b of steps) {
    if (b.high !== null && b.low === null) values.push(b.high - room);
    if (b.low !== null && b.high === null) values.push(b.low + room);
  }
  const scale = values.length > 0 ? niceTicks(Math.min(...values), Math.max(...values)) : { min: 0, max: 1, ticks: [0, 1] };
  const yOf = (v: number): number => bottom - ((v - scale.min) / (scale.max - scale.min || 1)) * (bottom - top);
  const ticks = scale.ticks.map((value) => ({ value, y: yOf(value) }));

  // points, offsets and stacks
  const points: PlacedPoint[] = [];
  const byDay = new Map<string, string[]>();
  const segments: PlacedSegment[] = [];
  series.forEach((s, si) => {
    const groups = new Map<string, Point[]>();
    for (const p of s.points) { const g = groups.get(p.date); if (g) g.push(p); else groups.set(p.date, [p]); }
    const placedById = new Map<string, PlacedPoint>();
    for (const [date, g] of groups) {
      g.forEach((p, i) => {
        const offset = (i - (g.length - 1) / 2) * SAME_DAY_OFFSET;
        const x = xOf(p.date) + offset; const y = yOf(p.value);
        const placed: PlacedPoint = {
          id: p.id, markerCode: s.markerCode, seriesIndex: si, date, x, y, kind: kindOf(p), hollow: !p.verified, badge: p.sourceDeleted, offset,
          hit: { x: x - size.hit / 2, y: y - size.hit / 2, w: size.hit, h: size.hit },
        };
        points.push(placed); placedById.set(p.id, placed);
        if (g.length >= 2) { const k = `${si}|${date}`; const ids = byDay.get(k); if (ids) ids.push(p.id); else byDay.set(k, [p.id]); }
      });
    }
    // the line joins the dates in order; points of one date are not joined to each other
    const dates = [...groups.keys()];
    for (let i = 1; i < dates.length; i++) {
      const from = groups.get(dates[i - 1]!)!; const to = groups.get(dates[i]!)!;
      const a = placedById.get(from[from.length - 1]!.id)!; const b = placedById.get(to[0]!.id)!;
      segments.push({ markerCode: s.markerCode, seriesIndex: si, fromId: a.id, toId: b.id, x1: a.x, y1: a.y, x2: b.x, y2: b.y, dashed: b.hollow });
    }
  });
  const stacks = [...byDay.entries()].map(([k, ids]) => {
    const own = ids.map((id) => points.find((p) => p.id === id)!);
    const x1 = Math.min(...own.map((p) => p.hit.x)); const x2 = Math.max(...own.map((p) => p.hit.x + p.hit.w));
    const y1 = Math.min(...own.map((p) => p.hit.y)); const y2 = Math.max(...own.map((p) => p.hit.y + p.hit.h));
    const [si, date] = k.split('|') as [string, string];
    return { markerCode: series[Number(si)]!.markerCode, date, ids, hit: { x: x1, y: y1, w: x2 - x1, h: y2 - y1 }, order: Number(si) };
  }).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.order - b.order)).map(({ order: _o, ...rest }) => rest);

  // the band of the selected series, as steps: each from its first date to the next step's (the last to the plot's right edge)
  const bands: BandRect[] = steps.map((b, i) => {
    const x = i === 0 ? plotLeft : xOf(b.fromDate);
    const next = steps[i + 1];
    const end = next ? xOf(next.fromDate) : plotRight;
    const hiY = b.high !== null ? yOf(b.high) : null; const loY = b.low !== null ? yOf(b.low) : null;
    const yTop = hiY ?? top; const yBottom = loY ?? bottom;
    return { fromDate: b.fromDate, x, width: Math.max(0, end - x), low: b.low, high: b.high, yLow: loY, yHigh: hiY, top: b.low === null && b.high === null ? 0 : yTop, bottom: b.low === null && b.high === null ? 0 : yBottom };
  });

  // direct labels at the end of each line, nudged apart so two names never sit on top of each other
  const endLabels: EndLabel[] = series.flatMap((s, si) => {
    const last = points.filter((p) => p.seriesIndex === si).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)).pop();
    // right-anchored at the end of the plot, where the chart opens: the name is never cut by the left edge of the window
    return last ? [{ markerCode: s.markerCode, seriesIndex: si, x: scrollWidth, y: Math.max(top, last.y - size.marker - 4) }] : [];
  });
  endLabels.sort((a, b) => a.y - b.y);
  for (let i = 1; i < endLabels.length; i++) {
    const prev = endLabels[i - 1]!; const cur = endLabels[i]!;
    if (cur.y - prev.y < textPx + 4) cur.y = prev.y + textPx + 4;
  }

  return {
    years, scrollWidth, height: o.height, plot: { left: plotLeft, right: plotRight, top, bottom }, axis: { width: axisWidth, ticks }, yearTicks,
    points, segments, stacks, bandSteps: steps, bands, endLabels, dropped, yDomain: { min: scale.min, max: scale.max }, dayX: xOf, pad,
  };
}

/** The pattern of series `index` as an SVG dash array (px): solid none, dashed 8 4, dotted 2 4, dash-dot 8 4 2 4 (tokens.md 4.1). */
export function dashArrayOf(index: number): string | null {
  const p = seriesStyle(index).pattern;
  return p === 'dashed' ? '8 4' : p === 'dotted' ? '2 4' : p === 'dash_dot' ? '8 4 2 4' : null;
}

/** Keeps only the rows of this person and counts the others (security plan 2.2: one person per chart). */
export function rowsOfPerson<T extends { profile_id: string }>(rows: readonly T[], personId: string): { rows: T[]; dropped: number } {
  const own = rows.filter((r) => r.profile_id === personId);
  return { rows: own, dropped: rows.length - own.length };
}
/** The chart opens at its latest results: scrolled to the end. */
export const latestScrollOffset = (scrollWidth: number, viewportWidth: number): number => Math.max(0, scrollWidth - viewportWidth);
export const scrolls = (scrollWidth: number, viewportWidth: number): boolean => scrollWidth > viewportWidth;
