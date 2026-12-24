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

/**
 * The step a row picture opens at. Only the row's own box is stored (`lab_values.bbox`), not where in it the number stands, and no position is guessed: the picture opens at the
 * first readable step only while the whole row, test name to last word, still fits its width; else at the largest step at which it does, so the printed number is in view.
 * `rowWidth` is the row's width as a fraction of the picture.
 */
export function openingStep(rowWidth: number, rowPx: number, steps: readonly number[]): number {
  let fits = 0;
  steps.forEach((s, i) => { if (rowWidth * s <= 1) fits = i; });
  return Math.min(firstReadableStep(rowPx, steps), fits);
}

/** How far to scroll a picture `content` wide in a box `viewport` wide so that the row stands in the middle. All in pixels but the row, in fractions of the picture. */
export function rowScrollLeft(row: { x: number; w: number }, viewport: number, content: number): number {
  return Math.min(Math.max(0, (row.x + row.w / 2) * content - viewport / 2), Math.max(0, content - viewport));
}
