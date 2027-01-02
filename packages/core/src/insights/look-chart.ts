// STORY-133 (docs/design/look/components.md section 4): the geometry of the one-line chart beside the results, pure and the same for both apps. The limits are lines and the room between them is filled; where an
// older report printed another range, both change at that report's date; where the reports of one day print different ranges, there are none from that day to the next result. Every point keeps the mark of its own report's status; an unverified one is hollow. Nothing is averaged, joined across tests or left out.
import { grouped } from './home-groups.ts';
import { kindOf, type MarkerKind } from './chart-geometry.ts';
import { newestOf, type Point } from './series.ts';

export interface LookChartPoint { id: string; x: number; y: number; kind: MarkerKind; hollow: boolean; last: boolean; point: Point }
export interface LookChartBand { x: number; width: number; top: number; bottom: number }
/** A limit as a line. The newest report's has its number at the right edge. */
export interface LookChartLimit { x1: number; x2: number; y: number; label: string | null }
export interface LookChart {
  width: number; height: number;
  points: LookChartPoint[];
  /** The line through the points, as an SVG path ('' with one point). */
  line: string;
  bands: LookChartBand[];
  limits: LookChartLimit[];
  years: { x: number; year: string }[];
}
export interface LookChartOptions { width: number; height: number; /** The height of the words, px or dp, at the person's text size. */ text: number; /** False for a chart without years. */ years?: boolean; /** A small one in a list: no years, no numbers at the limits, and the line over the same span of days as its neighbours. */ small?: { from: string; to: string } }

const day = (d: string): number => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d)!; return Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!); };
const r1 = (n: number): number => Math.round(n * 10) / 10;
/** A digit's width against the text size, in the widest font we draw in. */
const DIGIT = 0.64;
const SIDE = 7;
/** A value that stands exactly on a limit is drawn just beside the line, on the side its status says: inside only when the report counts it as in range ("up to 100"), outside when not ("< 100"). */
const BESIDE = 6;

/** `points`: one test's, oldest first (`Series.points`). Null when there is nothing to draw. */
export function lookChart(points: readonly Point[], o: LookChartOptions): LookChart | null {
  if (points.length === 0 || !(o.width > 0) || !(o.height > 0)) return null;
  const years = !o.small && o.years !== false;
  const plotBottom = o.height - (years ? o.text + 14 : o.small ? 0 : 4);
  const steps: { from: number; low: number | null; high: number | null }[] = [];
  // results of one day stand on one line of the chart: with different ranges one of them would be on the wrong side of the other's
  const key = (p: Point): string => `${p.band?.low ?? ''}|${p.band?.high ?? ''}`;
  const mixed = new Set(points.filter((p, i) => i > 0 && p.date === points[i - 1]!.date && key(p) !== key(points[i - 1]!)).map((p) => p.date));
  for (const p of points) {
    const band = mixed.has(p.date) ? null : p.band;
    const low = band?.low ?? null; const high = band?.high ?? null;
    const was = steps[steps.length - 1];
    if (!was || was.low !== low || was.high !== high) steps.push({ from: day(p.date), low, high });
  }
  const newest = steps[steps.length - 1]!;
  const labels = [newest.low, newest.high].filter((n): n is number => n !== null).map((n) => grouped(String(n)));
  const room = o.small ? 0 : labels.length > 0 ? Math.ceil(Math.max(...labels.map((l) => l.length)) * o.text * DIGIT) + 12 : 0;
  const right = Math.max(SIDE * 2 + 1, o.width - room);

  const values = points.map((p) => p.value);
  for (const s of steps) { if (s.low !== null) values.push(s.low); if (s.high !== null) values.push(s.high); }
  let min = Math.min(...values); let max = Math.max(...values);
  const spread = max - min || Math.abs(max) * 0.2 || 1;
  min -= spread * 0.12; max += spread * 0.14;
  const y = (v: number) => plotBottom - ((v - min) / (max - min)) * plotBottom;

  const first = day(o.small?.from ?? points[0]!.date); const last = day(o.small?.to ?? points[points.length - 1]!.date);
  // one result, or several of one day, stand at the right, where the newest always is
  const x = (t: number) => (last === first ? right - SIDE : SIDE + ((t - first) / (last - first)) * (right - 2 * SIDE));

  const beside = (p: Point): number => {
    const at = y(p.value);
    const up = p.value === p.band?.high ? (p.status === 'high' ? 1 : p.status === 'in_range' ? -1 : 0) : p.value === p.band?.low ? (p.status === 'low' ? -1 : p.status === 'in_range' ? 1 : 0) : 0;
    return Math.min(Math.max(at - up * BESIDE, 0), plotBottom);
  };
  // the newest as everywhere else: of one day a High or Low first
  const top = newestOf(points)!.id;
  const placed = points.map((p): LookChartPoint => ({ id: p.id, x: r1(x(day(p.date))), y: r1(beside(p)), kind: kindOf(p), hollow: !p.verified, last: p.id === top, point: p }));
  const bands: LookChartBand[] = []; const limits: LookChartLimit[] = [];
  steps.forEach((s, i) => {
    const x1 = i === 0 ? 0 : r1(x(s.from)); const x2 = i === steps.length - 1 ? right : r1(x(steps[i + 1]!.from));
    if (s.low === null && s.high === null) return;
    const top = s.high === null ? 0 : r1(y(s.high)); const bottom = s.low === null ? plotBottom : r1(y(s.low));
    bands.push({ x: x1, width: r1(x2 - x1), top, bottom });
    for (const n of [s.high, s.low]) if (n !== null) limits.push({ x1, x2, y: r1(y(n)), label: s === newest ? grouped(String(n)) : null });
  });
  // two numbers that would touch: only the one nearer to the newest result is kept, the other is in the range words
  const named = limits.filter((l) => l.label !== null);
  if (named.length === 2 && Math.abs(named[0]!.y - named[1]!.y) < o.text + 2) {
    const at = placed[placed.length - 1]!.y;
    (Math.abs(named[0]!.y - at) <= Math.abs(named[1]!.y - at) ? named[1]! : named[0]!).label = null;
  }

  const marks: { x: number; year: string }[] = [];
  if (years) {
    const wide = 4 * o.text * DIGIT + 8;
    const y0 = new Date(first).getUTCFullYear(); const y1 = new Date(last).getUTCFullYear();
    // the newest year is never the one left out
    for (let year = y1; year >= y0; year--) {
      const at = r1(Math.min(year === y0 ? 0 : x(Date.UTC(year, 0, 1)), o.width - wide + 8));
      if (marks.length === 0 || marks[marks.length - 1]!.x - at >= wide) marks.push({ x: at, year: String(year) });
    }
    marks.reverse();
  }
  return { width: o.width, height: o.height, points: placed, line: placed.length > 1 ? `M${placed.map((p) => `${p.x} ${p.y}`).join('L')}` : '', bands, limits, years: marks };
}
