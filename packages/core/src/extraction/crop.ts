// S5-A11 (STORY-014 AC4): the part of a page that holds one source row, with a margin, kept inside the page. Pure numbers in, numbers out: no I/O, no storage, no logging, no canvas.
// The margin is one configured fraction of the page's shorter side (review/review-config.json); a caller may pass its own. A box that is not four finite numbers, has no area, has its
// corners the wrong way round or lies wholly outside the page gives `null` ("no crop"): the screen then says the picture cannot be shown and the person checks against the paper.
import config from '../review/review-config.json' with { type: 'json' };
import type { Box } from './parse.ts';

export interface PageSize { width: number; height: number }
/** The configured margin, as a fraction of the page's shorter side. */
export const CROP_MARGIN: number = config.cropMargin;

const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

/** `row` is [x0, y0, x1, y1] in the page's own units; the result is in the same units. `margin` is in those units too (default: CROP_MARGIN of the shorter side). */
export function cropBox(row: Box | readonly number[], page: PageSize, margin?: number): Box | null {
  if (!Array.isArray(row) || row.length !== 4 || !row.every(finite)) return null;
  if (!page || !finite(page.width) || !finite(page.height) || page.width <= 0 || page.height <= 0) return null;
  const [x0, y0, x1, y1] = row as [number, number, number, number];
  if (!(x1 > x0) || !(y1 > y0)) return null;
  if (x1 <= 0 || y1 <= 0 || x0 >= page.width || y0 >= page.height) return null; // wholly outside the page: nothing to show
  const m = margin !== undefined ? margin : CROP_MARGIN * Math.min(page.width, page.height);
  if (!finite(m) || m < 0) return null;
  const out: Box = [Math.max(0, x0 - m), Math.max(0, y0 - m), Math.min(page.width, x1 + m), Math.min(page.height, y1 + m)];
  return out[2] > out[0] && out[3] > out[1] ? out : null;
}

/** The stored box of a value: x, y, width, height as fractions of the page (`lab_values.bbox`). Null when it is not four fractions that fit the page. */
export function boxFromStored(bbox: readonly number[] | null | undefined): Box | null {
  if (!Array.isArray(bbox) || bbox.length !== 4 || !bbox.every(finite)) return null;
  const [x, y, w, h] = bbox as [number, number, number, number];
  if (x < 0 || y < 0 || w <= 0 || h <= 0 || x + w > 1 + 1e-9 || y + h > 1 + 1e-9) return null;
  return [x, y, Math.min(1, x + w), Math.min(1, y + h)];
}

export interface CropView {
  /** The crop in fractions of the page: x, y, width, height. */
  crop: { x: number; y: number; w: number; h: number };
  /** The row inside the crop, in fractions of the crop (the highlight). */
  row: { x: number; y: number; w: number; h: number };
}
/** The crop and the row inside it for a stored box, all as fractions; null when there is no usable box (no crop can be cut). */
export function cropView(bbox: readonly number[] | null | undefined): CropView | null {
  const row = boxFromStored(bbox);
  if (!row) return null;
  const c = cropBox(row, { width: 1, height: 1 });
  if (!c) return null;
  const w = c[2] - c[0]; const h = c[3] - c[1];
  return { crop: { x: c[0], y: c[1], w, h }, row: { x: (row[0] - c[0]) / w, y: (row[1] - c[1]) / h, w: (row[2] - row[0]) / w, h: (row[3] - row[1]) / h } };
}

/** The frame drawn round a row, padded so it never cuts through the text: a little more than the row on every side, kept inside the box it is drawn on (all fractions). */
export function padHighlight(r: { x: number; y: number; w: number; h: number }, fractionOfHeight = 0.2, across = 0.01): { x: number; y: number; w: number; h: number } {
  const padY = r.h * fractionOfHeight;
  const x = Math.max(0, r.x - across); const y = Math.max(0, r.y - padY);
  return { x, y, w: Math.min(1, r.x + r.w + across) - x, h: Math.min(1, r.y + r.h + padY) - y };
}

/** The first zoom step (an index into `steps`) at which a row `rowPx` tall at 100 percent is at least `minPx` tall; the last step when none is. */
export function firstReadableStep(rowPx: number, steps: readonly number[], minPx = 32): number {
  if (!Number.isFinite(rowPx) || rowPx <= 0) return 0;
  const i = steps.findIndex((s) => rowPx * s >= minPx);
  return i < 0 ? Math.max(0, steps.length - 1) : i;
}
