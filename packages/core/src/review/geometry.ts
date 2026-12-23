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
