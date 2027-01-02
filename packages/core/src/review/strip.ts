// STORY-127: where to cut the picture of one row out of a page that is already drawn, so that its letters can be read in a narrow column: the row's band, the height of its letters, and the pieces between its wide
// white gaps (name, number, unit, range). Pure: pixels in, numbers out. Nothing is redrawn and nothing is read from the picture.
import type { Box } from '../extraction/parse.ts';

export interface Pixels { data: ArrayLike<number>; width: number; height: number }
export interface StripCut {
  /** The band of the row in the page's pixels. */
  x: number; y: number; w: number; h: number;
  /** About the size of its type, in the page's pixels. */
  letter: number;
  /** The inked parts from left to right, measured from the band's left edge, with a little white around each. They never cut a letter. */
  pieces: { x: number; w: number }[];
  /** The part of the band that has type in it, with a little white above and below, measured from the band's top: a stored box can be taller than its line of print. Nothing printed is left out. */
  line: { y: number; h: number };
}
const DARK = 150;
const dark = (p: Pixels, x: number, y: number): boolean => {
  const i = (y * p.width + x) * 4;
  return (p.data[i]! * 3 + p.data[i + 1]! * 6 + p.data[i + 2]!) / 10 < DARK && p.data[i + 3]! > 100;
};
const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));
/** The height of the tallest line of type between two heights; rules (a line of ink across most of the width) are not type. */
function letterHeight(p: Pixels, x0: number, x1: number, y0: number, y1: number): number {
  let best = 0; let run = 0;
  for (let y = y0; y < y1; y++) {
    let n = 0;
    for (let x = x0; x < x1; x++) if (dark(p, x, y)) n++;
    if (n > 0 && n < (x1 - x0) * 0.7) { run++; best = Math.max(best, run); } else run = 0;
  }
  return best;
}
/** `row` is the stored box as corners in fractions of the page. Null when there is nothing to cut. */
export function stripOf(p: Pixels, row: Box): StripCut | null {
  const top = clamp(Math.floor(row[1] * p.height), 0, p.height); const bottom = clamp(Math.ceil(row[3] * p.height), 0, p.height);
  const left = clamp(Math.floor(row[0] * p.width), 0, p.width); const right = clamp(Math.ceil(row[2] * p.width), 0, p.width);
  if (bottom - top < 2 || right - left < 2) return null;
  const tall = bottom - top;
  // ink from the top of the capitals to the foot of a "g" is about 93% of the size of the type
  const letter = Math.round((letterHeight(p, left, right, top, bottom) || tall) / 0.93);
  const m = Math.round(Math.min(tall, letter * 1.5) * 0.35);
  const x = Math.max(0, left - m); const w = Math.min(p.width, right + m) - x;
  // the margin ends at the ink of the row before or after: half a line of another row is not shown
  const line = (cy: number): boolean => { for (let cx = left; cx < right; cx++) if (dark(p, cx, cy)) return true; return false; };
  const margin = (from: number, step: 1 | -1): number => {
    let white = false;
    for (let i = 0; i < m; i++) { const cy = from + i * step; if (cy < 0 || cy >= p.height) return i; if (!line(cy)) white = true; else if (white) return i; }
    return m;
  };
  const y = top - margin(top - 1, -1); const h = bottom + margin(bottom, 1) - y;
  // a column with ink over nearly the whole height is the rule of a table
  const inked = (cx: number): boolean => { let n = 0; for (let cy = top; cy < bottom; cy++) if (dark(p, cx, cy)) n++; return n > 0 && n < tall * 0.95; };
  const gap = Math.max(8, Math.round(letter * 1.3));
  const runs: { from: number; to: number }[] = [];
  for (let cx = left; cx < right; cx++) {
    if (!inked(cx)) continue;
    const last = runs[runs.length - 1];
    if (last && cx - last.to <= gap) last.to = cx; else runs.push({ from: cx, to: cx });
  }
  const pad = Math.max(2, Math.round(gap / 3));
  const pieces = runs.map((r) => { const a = Math.max(x, r.from - pad); return { x: a - x, w: Math.min(x + w, r.to + 1 + pad) - a }; });
  let first = top; while (first < bottom && !line(first)) first++;
  let last = bottom - 1; while (last > first && !line(last)) last--;
  const air = Math.max(2, Math.round(letter * 0.2));
  const from = first < bottom ? Math.max(0, first - air - y) : 0; const to = first < bottom ? Math.min(h, last + 1 + air - y) : h;
  return { x, y, w, h, letter, pieces: pieces.length > 0 ? pieces : [{ x: 0, w }], line: { y: from, h: to - from } };
}
/** The line of type straight above a row (its heading), no further than `reach` letters away; null when there is none there. `floor`: nothing above this height belongs to it (the row before). */
export function lineAbove(p: Pixels, row: StripCut, floor: number, reach = 4): StripCut | null {
  const end = Math.max(0, Math.round(floor), Math.round(row.y - row.letter * reach));
  const any = (y: number): boolean => { let n = 0; for (let x = 0; x < p.width; x++) if (dark(p, x, y)) n++; return n > 0 && n < p.width * 0.7; };
  let y = row.y - 1;
  while (y > end && !any(y)) y--;
  if (y <= end) return null;
  const bottom = y + 1;
  while (y > end && any(y)) y--;
  const top = y + 1;
  if (bottom - top < row.letter * 0.5) return null;
  let a = -1; let b = -1;
  for (let x = 0; x < p.width; x++) for (let cy = top; cy < bottom; cy++) if (dark(p, x, cy)) { if (a < 0) a = x; b = x; break; }
  // a line in columns is another result that the app missed, or the head of the table: its name over this row would be wrong
  const line = a < 0 ? null : stripOf(p, [a / p.width, top / p.height, (b + 1) / p.width, bottom / p.height]);
  return line?.pieces.length === 1 ? line : null;
}

/**
 * How a strip is drawn in a box of this width: whole when its letters are then large enough, else in its pieces, one after the other and onto more lines where they do not fit; `small` when even one piece is too wide
 * for letters of that size: each piece is then drawn as large as the box lets it, and the row cannot be read here. `scale` turns the page's pixels into the screen's, before a piece is narrowed to the box. `letter`: the size
 * its smallest letters are drawn at. Letters are never drawn larger than `most`.
 * `gap`: the white between two pieces on the screen, where they may stand side by side: letters are then drawn a little smaller, never under `least`, when that keeps the row in one line.
 */
export function fitStrip(cut: Pick<StripCut, 'w' | 'letter' | 'pieces'>, box: number, least: number, most: number, gap?: number): { k: 'whole' | 'pieces' | 'small'; scale: number; letter: number } {
  const need = least / cut.letter; const top = Math.max(need, most / cut.letter);
  const whole = Math.min(top, box / cut.w);
  if (whole >= need) return { k: 'whole', scale: whole, letter: whole * cut.letter };
  const widest = Math.max(...cut.pieces.map((x) => x.w));
  const part = Math.min(top, box / widest);
  const line = gap === undefined ? 0 : (box - 1 - gap * (cut.pieces.length - 1)) / cut.pieces.reduce((n, x) => n + x.w, 0);
  if (line >= need) { const scale = Math.min(top, line); return { k: 'pieces', scale, letter: scale * cut.letter }; }
  return part >= need ? { k: 'pieces', scale: part, letter: part * cut.letter } : { k: 'small', scale: need, letter: part * cut.letter };
}

/** The box of the line of type at a pressed place, in fractions of the page, for the frame around a row; null where there is no type near it. Nothing is read from it. */
export function lineAt(p: Pixels, x: number, y: number): Box | null {
  const px = clamp(Math.round(x * p.width), 0, p.width - 1); const py = clamp(Math.round(y * p.height), 0, p.height - 1);
  const ink = (cy: number): boolean => { let n = 0; for (let cx = 0; cx < p.width; cx++) if (dark(p, cx, cy)) n++; return n > 0 && n < p.width * 0.7; };
  const near = Math.round(p.width * 0.012);
  let at = -1;
  for (let d = 0; d <= near && at < 0; d++) { if (py + d < p.height && ink(py + d)) at = py + d; else if (py - d >= 0 && ink(py - d)) at = py - d; }
  if (at < 0 || px < 0) return null;
  let top = at; let bottom = at;
  while (top > 0 && ink(top - 1)) top--;
  while (bottom < p.height - 1 && ink(bottom + 1)) bottom++;
  let a = p.width; let b = -1;
  for (let cy = top; cy <= bottom; cy++) for (let cx = 0; cx < p.width; cx++) if (dark(p, cx, cy)) { if (cx < a) a = cx; if (cx > b) b = cx; }
  if (b < a || bottom - top < 3) return null;
  const m = Math.round((bottom - top) * 0.25);
  return [Math.max(0, a - m) / p.width, Math.max(0, top - m) / p.height, Math.min(p.width, b + 1 + m) / p.width, Math.min(p.height, bottom + 1 + m) / p.height];
}
