// S5-A4 (STORY-007 AC8, STORY-015 AC5, DOCUMENT_PIPELINE section 4): from page classes to a removal plan, and the two page-number conversions between the original and the stored copy.
import type { PageClass } from './classify.ts';
import type { RemovalThresholds } from './classify.ts';

export interface RemovalPlan { remove: number[]; kinds: string[]; note: null | 'no_thresholds' | 'all_pages' | 'too_many' }
const REMOVABLE = new Set(['blank', 'graph', 'summary', 'cover', 'disclaimer']);

/** Only pages of a removable kind with no candidate go; with the number of signals or the limit unset nothing goes; never every page; never more than the allowed share of the document. */
export function planRemoval(classes: readonly PageClass[], cfg: RemovalThresholds): RemovalPlan {
  const none = (note: RemovalPlan['note']): RemovalPlan => ({ remove: [], kinds: [], note });
  if (cfg.minSignals === null || cfg.maxRemovedFraction === null) return none('no_thresholds');
  const pick = classes.filter((c) => REMOVABLE.has(c.kind) && c.candidates === 0).sort((a, b) => a.page - b.page);
  if (pick.length === 0) return none(null);
  if (pick.length >= classes.length) return none('all_pages');
  if (pick.length / classes.length > cfg.maxRemovedFraction) return none('too_many');
  return { remove: pick.map((c) => c.page), kinds: pick.map((c) => c.kind), note: null };
}

const isPage = (n: number): boolean => Number.isInteger(n) && n >= 1;
/** The number a page of the original has in the stored copy: its number minus the removed pages before it; null for a removed page or a number that is not a page. */
export function storedPageNumber(original: number, removed: readonly number[]): number | null {
  if (!isPage(original) || removed.includes(original)) return null;
  return original - removed.filter((r) => r < original).length;
}
/** The page of the original that a stored page came from. */
export function originalPageNumber(stored: number, removed: readonly number[]): number {
  if (!isPage(stored)) throw new RangeError('not a page number');
  let page = stored;
  for (const r of [...removed].sort((a, b) => a - b)) if (r <= page) page++;
  return page;
}
