// STORY-117 (before the first release): a line of two columns is known only when EVERY cell is known on its own; a month and a year behind a sample label is no number.
// Each case is a real PDF made here (pdf-lib) and read by PDF.js, with the auto-accept switch ON. Synthetic strings only.
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PDFDocument, StandardFonts } from '@cantoo/pdf-lib';
import { describe, expect, it } from 'vitest';
import raw from '../src/extraction/thresholds.json' with { type: 'json' };
import { parseThresholds } from '../src/extraction/route.ts';
import { readLayouts } from '../src/extraction/values.ts';
import { textLayer } from './golden/harness.ts';

const ON = parseThresholds({ ...raw, autoAcceptOn: true });
type Cell = string | { t: string; x: number };
type Line = string | Cell[] | { at: string | Cell[]; gap: number };
const X = [40, 260, 340, 420, 500];
const dir = mkdtempSync(join(tmpdir(), 'fhr-cells-'));
let files = 0;
const accepted = (lines: Line[]) => acceptedOf(lines);
async function acceptedOf(...pages: Line[][]) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const lines of pages) {
    const page = doc.addPage([600, 800]);
    let y = 30;
    for (const line of lines) {
      const spaced = typeof line === 'object' && !Array.isArray(line);
      const at = spaced ? line.at : line;
      y += spaced ? line.gap : 24;
      (Array.isArray(at) ? at : [at]).forEach((c, i) => page.drawText(typeof c === 'string' ? c : c.t, { x: typeof c === 'string' ? X[i]! : c.x, y: 800 - y, size: 10, font }));
    }
  }
  const path = join(dir, `${files++}.pdf`);
  writeFileSync(path, await doc.save());
  const layouts = (await textLayer({ pdf: path } as never)).map((p) => ({ ...p, images: [], invisibleText: false }));
  const values = (await readLayouts({ pages: layouts }, ON))?.values ?? [];
  expect(values.length, 'the case is read').toBeGreaterThanOrEqual(2);
  return values.filter((v) => v.verification_status === 'auto_accepted').map((v) => v.marker_code ?? '?').sort();
}

const ID: Line[] = ['Patient Name: Alpha Synthetic', 'Collected: 12-01-2026'];
const HEAD = ['Test', 'Result', 'Unit', 'Reference Range'];
const CHOL = ['Total Cholesterol', '182', 'mg/dL', '125 - 200'];
const TG = ['Triglycerides', '120', 'mg/dL', '40 - 150'];
const above = (line: string | Cell[]): Line[] => [...ID, line, HEAD, CHOL, TG];
const between = (line: string | Cell[]): Line[] => [...ID, HEAD, CHOL, { at: line, gap: 40 }, { at: HEAD, gap: 20 }, TG];
const BOTH = ['CHOL_TOTAL', 'TG'];
const two = (a: string, b: string): [string, string | Cell[]][] => [['two columns', [{ t: a, x: 40 }, { t: b, x: 380 }]], ['a bar', `${a} | ${b}`]];

describe('STORY-117 two known lines side by side hold nothing', () => {
  it.each([['Final Report', 'Page 1 of 2'], ['Report Status: Final', 'NABL Accredited Lab'], ['Lipid Profile', 'Final Report'], ['Method: CHOD-PAP', 'Kindly correlate clinically.']])(
    'STORY-117 "%s" beside "%s", above and between tables', async (a, b) => {
      for (const [, line] of two(a, b)) {
        expect(await accepted(above(line))).toEqual(BOTH);
        expect(await accepted(between(line))).toEqual(BOTH);
      }
    });
  // left holding on purpose: the sample rule of the whole file reads two columns as one text, and words behind the material make it an unknown sample
  it('STORY-117 "Sample: Serum" with words in a second column still holds the file; a bar between them does not', async () => {
    expect(await accepted(above([{ t: 'Sample: Serum', x: 40 }, { t: 'Final Report', x: 380 }]))).toEqual([]);
    expect(await accepted(above('Sample: Serum | Final Report'))).toEqual(BOTH);
  });
});

describe('STORY-117 one cell that is not known on its own holds the line', () => {
  it.each([['Final Report', 'Prev. Results'], ['QC Level 1', 'Page 1 of 2'], ['January 2025', 'Final Report'], ['Final Report', 'Beta Synthetic'], ['LDL', 'Final Report'],
    ['Sample Type:', 'Final Report'], ['Sample', 'Final Report'], ['Old', 'Final Report'], ['Previous', 'Lipid Profile'], ['Final Report', 'Dialysate']])('STORY-117 "%s" beside "%s"', async (a, b) => {
    for (const [, line] of two(a, b)) {
      expect(await accepted(above(line))).not.toContain('CHOL_TOTAL');
      expect(await accepted(between(line))).not.toContain('TG');
    }
  });
  it('STORY-117 words set as separate items but close together are one cell', async () => {
    // "Previous Final Report", each word its own item
    expect(await accepted(above([{ t: 'Previous', x: 40 }, { t: 'Final', x: 88 }, { t: 'Report', x: 115 }]))).not.toContain('CHOL_TOTAL');
  });
});

describe('STORY-117 a month and a year behind a sample label is no sample number', () => {
  it.each(['Sample Date: Jan 2025', 'Sample Date: Jan2025', 'Sample Date: Sept 2025', 'Sample Date: Mar-2025', 'Sample Date: May 2025', 'Sample ID: Old 12',
    'Sample ID: Last 12', 'Sample ID: Prev 12', 'Sample ID: Year 12', 'Sample ID: Week 12', 'Sample ID: Day 12'])('STORY-117 "%s" between two tables holds', async (line) => {
    expect(await accepted(between(line))).not.toContain('TG');
  });
  it.each(['Sample Date: 12-01-2026', 'Sample Date: 12 Jan 2026', 'Sample Date: Jan 12, 2026', 'Sample ID: LAB 1001', 'Sample ID: AB-1001'])('STORY-117 "%s" between two tables is accepted', async (line) => {
    expect(await accepted(between(line))).toEqual(BOTH);
  });
});

// qa-lead (25 Dec 2026): rules that no test pinned. Each line holds, and its twin, an ordinary line of the same kind, is accepted.
describe('STORY-117 one rule, one line that needs it', () => {
  const top = (line: string): Line[] => above(line);
  const address = (line: string): Line[] => ['City Diagnostics Lab', line, ...ID, HEAD, CHOL, TG];
  it.each<[string, (line: string) => Line[], string, string]>([
    ['what follows a sample value is asked too', top, 'Sample: Serum | Before values', 'Sample: Serum | Final Report'],
    ['no time word in a laboratory name', address, 'Last Year Diagnostics Lab', 'Metro Diagnostics Lab'],
    ['no time word in an address', address, '12 June Road, Pune 411001', '12 Hill Road, Pune 411001'],
    ['no time word in a patient number', top, 'Patient ID: OLD 1234', 'Patient ID: AB 1234'],
    ['the words after Referred By are a name', top, 'Referred By: Dr. Last Week', 'Referred By: Dr. Meena Iyer'],
    ['no material in an address', address, '12 Bile Road, Pune 411001', '12 Hill Road, Pune 411001'],
    ['no heading word in an address', address, '12 Summary Road, Pune 411001', '12 Hill Road, Pune 411001'],
    ['one month behind one date label', top, 'Collected: Jan Feb 2026', 'Collected: 12 Jan 2026'],
    ['the words after Lab Name are a laboratory', top, 'Lab Name: same as before', 'Lab Name: City Diagnostics Lab'],
    ['only a doctor follows Checked by', top, 'Checked by same as before', 'Checked by Dr. Meena Iyer'],
    ['only a name stands between Dr. and MD', top, 'Dr. Values From Before, MD', 'Dr. Meena Iyer, MD'],
    ['nothing follows a qualification', top, 'Dr. Example, MD same as before', 'Dr. Example, MD'],
  ])('STORY-117 %s', async (_, page, held, twin) => {
    expect(await accepted(page(held))).not.toContain('CHOL_TOTAL');
    expect(await accepted(page(twin))).toEqual(BOTH);
  });
});

describe('STORY-117 a year beside the page number is not dropped', () => {
  it.each(['2024 Page 1 of 2', 'Page 1 of 2 2019', '1999 | Page 1 of 2', '12-01-2024 Page 1 of 2', 'Page 1 of 2 01-2024', '2024-25 Page 1 of 2'])('STORY-117 "%s" holds', async (line) => {
    expect(await accepted(above(line))).not.toContain('CHOL_TOTAL');
    expect(await accepted(between(line))).not.toContain('TG');
  });
  it.each(['Page 1 of 2', 'City Diagnostics Lab | Page 1 of 2'])('STORY-117 "%s" is accepted', async (line) => {
    expect(await accepted(above(line))).toEqual(BOTH);
    expect(await accepted(between(line))).toEqual(BOTH);
  });
});

// qa-lead (25 Dec 2026): the parts of the cell rule that no line pinned
describe('STORY-117 the edges of the cell rule', () => {
  const side = (a: string, b: string, x = 380): Cell[] => [{ t: a, x: 40 }, { t: b, x }];
  it.each(['Name:', 'Checked by'])('STORY-117 a cell that ends in "%s" does not stand alone', async (unfinished) => {
    expect(await accepted(above(side('Final Report', unfinished)))).not.toContain('CHOL_TOTAL');
  });
  it('STORY-117 a cell is known for where it stands: the patient block counts above the first table only', async () => {
    const line = side('Age: 45 Years', 'Final Report');
    expect(await accepted(between(line))).not.toContain('TG');
    expect(await accepted(above(line))).toEqual(BOTH);
  });
  it('STORY-117 two known forms set close together are one cell, and it is not known', async () => {
    expect(await accepted(above(side('Final Report', 'NABL Accredited Lab', 105)))).not.toContain('CHOL_TOTAL');
    expect(await accepted(above(side('Final Report', 'NABL Accredited Lab')))).toEqual(BOTH);
  });
  it('STORY-117 the cell rule holds on a page without rows too', async () => {
    const table: Line[] = [...ID, HEAD, CHOL, TG];
    expect(await acceptedOf([side('Final Report', 'NABL Accredited Lab')], table)).toEqual(BOTH);
    expect(await acceptedOf([side('Final Report', 'Prev. Results')], table)).toEqual([]);
  });
});
