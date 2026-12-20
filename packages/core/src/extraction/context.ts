// S5-A1 (STORY-018 AC-6): rows are matched with the section header they sit under, which carries across page breaks until the next header.
import { matchMarker, type MatchResult } from './matching.ts';

export type ReportItem =
  | { kind: 'header'; text: string }
  | { kind: 'row'; name: string; specimen?: string | null; unit?: string | null; page?: number };
export interface RowMatch extends MatchResult { index: number }

/** One answer per row, in order; `index` is the item's position among all items. Rows before the first header get no section. The input is not changed. */
export function matchRows(items: readonly ReportItem[]): RowMatch[] {
  const reportNames = items.flatMap((i) => (i.kind === 'row' ? [i.name] : []));
  const out: RowMatch[] = [];
  let section: string | null = null;
  items.forEach((item, index) => {
    if (item.kind === 'header') { section = item.text; return; }
    out.push({ ...matchMarker(item.name, { section, specimen: item.specimen, unit: item.unit, reportNames }), index });
  });
  return out;
}
