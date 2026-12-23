// S5-A2 test helper (qa-lead): builds the text layer of a page the way PDF.js reports it (points, origin top-left, one item per cell), so row parsing is tested without a PDF.
import type { PositionedText, TextItem } from '../../src/extraction/parse.ts';

const COLS = { name: 40, value: 270, unit: 350, range: 455 };
const H = 9; const CW = 5; // item height and an average character width in points
export type Row = { cells: string[]; flag?: string } | string;
export interface PageOptions { page?: number; width?: number; height?: number; header?: boolean; title?: string; before?: string[][] }
const item = (text: string, x: number, y: number): TextItem => ({ text, x, y, w: text.length * CW, h: H });

/** A page with a title, an optional column header row and one row per entry: [name, value, unit, range] cells (a flag is a fifth cell next to the value). A string entry is printed as ONE text item (a whole line). */
export function pageOf(rows: Row[], o: PageOptions = {}): PositionedText {
  const items: TextItem[] = [];
  let y = 40;
  if (o.title) { items.push(item(o.title, 246, y)); y += 24; }
  for (const b of o.before ?? []) { b.forEach((t, i) => items.push(item(t, 40 + i * 200, y))); y += 14; }
  if (o.header !== false) { y += 6; items.push(item('Test', COLS.name, y), item('Result', COLS.value, y), item('Unit', COLS.unit, y), item('Reference Range', COLS.range, y)); y += 20; }
  for (const r of rows) {
    if (typeof r === 'string') items.push(item(r, COLS.name, y));
    else {
      const [name, value, unit, range] = r.cells;
      if (name) items.push(item(name, COLS.name, y));
      if (value) items.push(item(value, COLS.value, y));
      if (r.flag) items.push(item(r.flag, COLS.value + 42, y));
      if (unit) items.push(item(unit, COLS.unit, y));
      if (range) items.push(item(range, COLS.range, y));
    }
    y += 16;
  }
  return { page: o.page ?? 1, width: o.width ?? 595, height: o.height ?? 842, items, images: [] };
}
export const cells = (name: string, value?: string, unit?: string, range?: string, flag?: string): Row => ({ cells: [name, value ?? '', unit ?? '', range ?? ''], ...(flag ? { flag } : {}) });
