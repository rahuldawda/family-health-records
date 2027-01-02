// STORY-134: which rows were really on the screen. A group of clearly read rows can be ticked together only after every row of it was seen (STORY-127 AC5). Pure: places in, ids out.

/** Where a row stands in the scrolled content. */
export interface Place { y: number; h: number }
/** Whether the upper and the lower end of a row taller than the window were on the screen. */
export interface Ends { top: boolean; bottom: boolean }

/**
 * The rows that are wholly on the screen now and were not before; of a row taller than the window, both ends must have been there. `ends` is kept by the caller from one call to the next and is changed here.
 * `ready`: only a row whose picture is there counts.
 */
export function newlySeen(places: ReadonlyMap<string, Place>, view: { top: number; height: number }, seen: ReadonlySet<string>, ready: (id: string) => boolean, ends: Map<string, Ends>): string[] {
  if (view.height <= 0) return [];
  const bottom = view.top + view.height;
  const out: string[] = [];
  for (const [id, p] of places) {
    if (p.h <= 0 || seen.has(id) || !ready(id) || p.y > bottom || p.y + p.h < view.top) continue;
    // a pixel of rounding is no part of a row
    const top = p.y >= view.top - 1; const end = p.y + p.h <= bottom + 1;
    if (top && end) { out.push(id); continue; }
    if (p.h <= view.height) continue;
    const e = ends.get(id) ?? { top: false, bottom: false };
    e.top ||= top; e.bottom ||= end;
    ends.set(id, e);
    if (e.top && e.bottom) out.push(id);
  }
  return out;
}
