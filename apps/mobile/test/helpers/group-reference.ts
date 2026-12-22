// Reference copy of groupPdfiumChars as it was in S5-A5/S5-A7 before the M-A7-1 fix (a scan of all lines per character, quadratic). Used only by the equivalence test: the fast version must give the same items.
import type { PdfiumChar, TextItem } from '../../modules/fhr-pdf/index.ts';

const GAP_IN_CHARACTERS = 2; // a gap wider than this many characters starts a new run (a table column); a normal space does not
const isControl = (c: string): boolean => c.length === 0 || c.charCodeAt(0) < 0x20 || c === '\u007f';

/** PDFium characters (points, origin bottom-left) to text runs (origin top-left): one run per line segment, ordered top to bottom and then left to right. */
export function groupPdfiumCharsReference(chars: readonly PdfiumChar[], pageHeight: number): TextItem[] {
  // PDFium ends what it reads as one line with a generated CR and LF. Two text objects that touch on one baseline (two tables side by side) are told apart only by that mark, so the characters keep the number of the
  // segment they are in, and a run never crosses from one segment to another.
  const usable: (PdfiumChar & { seg: number })[] = []; let seg = 0;
  for (const ch of chars) {
    if (ch.c === '\r' || ch.c === '\n') { seg++; continue; }
    if (!isControl(ch.c) && ch.right >= ch.left && ch.top >= ch.bottom) usable.push({ ...ch, seg });
  }
  // Lines. PDFium's character boxes are the glyphs' own boxes, so a baseline is not one number (a capital, an x-height letter, a hyphen and a descender all start at different heights, and a space is a box with no height).
  // A line is seeded by the tallest character not yet placed; a character belongs to the first line whose box holds the character's vertical centre, so the whole line is one row, spaces included.
  const LINE_SLACK = 0.3;
  const tallestFirst = [...usable].sort((a, b) => (b.top - b.bottom) - (a.top - a.bottom) || b.bottom - a.bottom || a.left - b.left);
  const lines: { bottom: number; top: number; chars: (PdfiumChar & { seg: number })[] }[] = [];
  for (const ch of tallestFirst) {
    const centre = (ch.top + ch.bottom) / 2;
    const line = lines.find((l) => centre >= l.bottom - LINE_SLACK && centre <= l.top + LINE_SLACK);
    if (line) line.chars.push(ch); else lines.push({ bottom: ch.bottom, top: ch.top, chars: [ch] });
  }
  lines.sort((a, b) => (b.top + b.bottom) - (a.top + a.bottom));
  const items: TextItem[] = [];
  for (const line of lines) {
    // The baseline of the line: the middle bottom among its tall characters. A glyph that is only a mark (an asterisk, a hyphen, a dot) has a box that floats above it, and an item made of such marks is put on the baseline,
    // so that it reads as part of its row (the parser groups items into rows by the bottom of their boxes, as PDF.js gives them).
    const maxH = Math.max(...line.chars.map((k) => k.top - k.bottom));
    const bottoms = line.chars.filter((k) => k.top - k.bottom >= maxH * 0.5).map((k) => k.bottom).sort((a, b) => a - b);
    const baseline = bottoms[Math.floor(bottoms.length / 2)] ?? line.bottom;
    const row = [...line.chars].sort((a, b) => a.left - b.left || a.right - b.right);
    let run: (PdfiumChar & { seg: number })[] = []; let widthSum = 0;
    const flush = (): void => {
      let from = 0; let to = run.length;
      while (from < to && run[from]!.c.trim() === '') from++;
      while (to > from && run[to - 1]!.c.trim() === '') to--;
      if (to > from) {
        const kept = run.slice(from, to);
        const left = Math.min(...kept.map((k) => k.left)); const right = Math.max(...kept.map((k) => k.right));
        let bottom = Math.min(...kept.map((k) => k.bottom)); const top = Math.max(...kept.map((k) => k.top));
        if (top - bottom < maxH * 0.5) bottom = Math.min(bottom, baseline);
        items.push({ text: kept.map((k) => k.c).join(''), x: left, y: pageHeight - top, w: right - left, h: top - bottom });
      }
      run = []; widthSum = 0;
    };
    for (const ch of row) {
      if (run.length > 0) {
        const prev = run[run.length - 1]!; const typical = widthSum / run.length;
        if (ch.left - prev.right > GAP_IN_CHARACTERS * typical || ch.seg !== prev.seg) flush();
      }
      run.push(ch); widthSum += ch.right - ch.left;
    }
    flush();
  }
  return items;
}

