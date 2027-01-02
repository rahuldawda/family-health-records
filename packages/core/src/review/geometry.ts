// S5-A11: how the picture of a row is framed and opened. Pure numbers; lives with the review, not with the extraction (whose source holds no unit numbers).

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

/** Design section 139: a row picture opens at the first step at which the row's box is this tall (px on the web, dp on Android), at the largest step when none is. */
export const ROW_MIN_PX = 16;
export function openingStep(rowPx: number, steps: readonly number[]): number {
  return firstReadableStep(rowPx, steps, ROW_MIN_PX);
}

/**
 * Where a row picture stands sideways, in pixels: the left end below 200 percent (the test's name), else the middle of the row in the middle. Only the row's box is stored, not where the number
 * stands in it; on most reports it is near the row's middle. `row` is in fractions of the picture, `content` its drawn width, `viewport` the box it moves in. The 1280 page pane always centres (no `zoom`).
 */
export function rowScrollLeft(row: { x: number; w: number }, viewport: number, content: number, zoom = 2): number {
  if (zoom < 2) return 0;
  return Math.min(Math.max(0, (row.x + row.w / 2) * content - viewport / 2), Math.max(0, content - viewport));
}

/**
 * How high the picture of a row will be, before it is there: so that its room can be kept and nothing under it moves when it comes. `view` is the part of the page that is shown (cropView), `width` the box in pixels. The page's own
 * shape is known only with the page; an A4 sheet is taken for it, which is a few pixels off for another paper.
 */
export function pictureRoom(view: { crop: { w: number; h: number }; row: { h: number } } | null, width: number, steps: readonly number[]): number {
  if (!view || !(width > 0) || !(view.crop.w > 0)) return 0;
  const high = width * ((view.crop.h * Math.SQRT2) / view.crop.w);
  return Math.round(high * (steps[openingStep(high * view.row.h, steps)] ?? 1));
}

/** Is part of the row outside the box (more than a pixel)? */
export function rowHidden(row: { x: number; w: number }, viewport: number, content: number, scrollLeft: number): boolean {
  return viewport > 0 && (row.x * content < scrollLeft - 1 || (row.x + row.w) * content > scrollLeft + viewport + 1);
}
