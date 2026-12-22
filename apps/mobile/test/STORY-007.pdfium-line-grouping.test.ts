// STORY-007 (page removal) on the phone, S5-A7: the text runs the app builds from PDFium's character boxes (groupPdfiumChars) must give the page classifier the counts the web gets from PDF.js. PDFium's boxes are the glyphs' own
// boxes (a capital, an x-height letter, a hyphen and a space all have different bottoms), and grouping lines by the bottom of the first character split a header line into fragments: the overview page of fx18 came out as 37
// runs instead of 10, which lost its "blank" signal and left the device removing 2 pages where the web removes 3. The data is the characters of the synthetic fixture fx18 as PDFium (the same engine, built for the web
// assembly) reported them; boxes rounded to 0.01 pt. Nothing of a real document.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { classifyPages, evidenceOf, parseRemovalThresholds, planRemoval } from '@fhr/core';
import { groupPdfiumChars } from '../modules/fhr-pdf/index.ts';

const E2E = parseRemovalThresholds({ removal: { blankInkMax: 0.2, blankTextItemsMax: 20, graphAreaMin: 0.01, graphTextItemsMax: 100, minSignals: 2, maxRemovedFraction: 0.75, removalRateTarget: 0 } });
type Raw = { page: number; width: number; height: number; chars: [string, number, number, number, number][] }[];
const raw = JSON.parse(readFileSync(join(import.meta.dirname, 'data/pdfium-chars-fx18.json'), 'utf8')) as Raw;
const pages = raw.map((p) => ({ page: p.page, width: p.width, height: p.height, items: groupPdfiumChars(p.chars.map(([c, left, right, bottom, top]) => ({ c, left, right, bottom, top })), p.height) }));

describe('STORY-007 PDFium characters become the lines the web sees', () => {
  it('STORY-007 the overview page (fx18 page 4) is a handful of runs, one per line segment, with its spaces, and not a scatter of fragments', () => {
    const p4 = pages[3]!;
    expect(p4.items.length).toBeLessThanOrEqual(12);
    const texts = p4.items.map((i) => i.text);
    expect(texts).toContain('REPORT OVERVIEW');
    expect(texts.some((t) => t.startsWith('This report covers') && t.includes(' '))).toBe(true);
    expect(pages[0]!.items.length).toBeLessThanOrEqual(10); // the cover
    expect(pages[2]!.items).toEqual([]); // the blank page
  });

  it('STORY-007 with the drawn area measured (nothing drawn on fx18) the phone removes the cover, the blank page and the overview, and keeps the values page, as the web does', () => {
    const evidence = pages.map((p) => evidenceOf({ text: p, graphicsAreaFraction: 0, inkCoverage: null, textState: 'ok' }));
    const plan = planRemoval(classifyPages(evidence, E2E), E2E);
    expect(plan.remove).toEqual([1, 3, 4]);
  });

  it('STORY-007 runs still split at a table column gap, and a line whose letters have different box bottoms is one line', () => {
    const ch = (c: string, left: number, bottom: number, top: number) => ({ c, left, right: left + 5, bottom, top });
    const runs = groupPdfiumChars([ch('T', 10, 100, 110), ch('o', 15, 99.8, 106), ch('p', 20, 98, 106), ch(' ', 25, 100, 100.01), ch('Z', 100, 100, 110)], 200);
    expect(runs).toHaveLength(2);
  });

  it('STORY-012 two text objects that touch on one baseline (two tables side by side) are two runs when PDFium ends the first with its line break', () => {
    const ch = (c: string, left: number) => ({ c, left, right: left + 5, bottom: 100, top: 108 });
    const brk = (left: number) => ({ c: '\r', left, right: left, bottom: 100, top: 100 });
    const runs = groupPdfiumChars([ch('R', 10), ch('g', 15), brk(20), { c: '\n', left: 20, right: 20, bottom: 100, top: 100 }, ch('T', 20), ch('t', 25)], 200);
    expect(runs.map((r) => r.text)).toEqual(['Rg', 'Tt']);
  });

  it('STORY-012 a mark whose box floats above the baseline (an asterisk) is put on the baseline of its line, so it stays in its row', () => {
    const ch = (c: string, left: number, bottom: number, top: number) => ({ c, left, right: left + 5, bottom, top });
    const runs = groupPdfiumChars([ch('1', 10, 100, 108), ch('2', 16, 100, 108), ch('*', 60, 105, 108), ch('m', 120, 100, 108)], 200);
    const star = runs.find((r) => r.text === '*')!;
    const num = runs.find((r) => r.text === '12')!;
    expect(star.y + star.h).toBeCloseTo(num.y + num.h, 6);
  });
});
