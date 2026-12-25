// STORY-117 (security, Low, 25 Dec 2026): a line of short cells that is longer than 60 characters altogether is still read: it holds the next page when a cell of it is not known.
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
type Line = string | string[];
const X = [40, 260, 340, 420];
const CELLS = [30, 250, 440];
const dir = mkdtempSync(join(tmpdir(), 'fhr-long-'));
let files = 0;
/** A line of cells is set at CELLS; a table row at X. */
async function accepted(...pages: Line[][]) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const lines of pages) {
    const page = doc.addPage([600, 800]);
    lines.forEach((line, n) => (Array.isArray(line) ? line : [line]).forEach((t, i) => page.drawText(t, { x: !Array.isArray(line) ? 40 : line.length === 4 ? X[i]! : CELLS[i]!, y: 770 - n * 24, size: 8, font })));
  }
  const path = join(dir, `${files++}.pdf`);
  writeFileSync(path, await doc.save());
  const layouts = (await textLayer({ pdf: path } as never)).map((p) => ({ ...p, images: [], invisibleText: false }));
  const values = (await readLayouts({ pages: layouts }, ON))?.values ?? [];
  expect(values.length, 'the case is read').toBeGreaterThanOrEqual(1);
  return values.filter((v) => v.verification_status === 'auto_accepted').map((v) => v.marker_code ?? '?').sort();
}
const ID: Line[] = ['Patient Name: Alpha Synthetic', 'Collected: 12-01-2026'];
const HEAD = ['Test', 'Result', 'Unit', 'Reference Range'];
const CHOL = ['Total Cholesterol', '182', 'mg/dL', '125 - 200'];
const TG = ['Triglycerides', '120', 'mg/dL', '40 - 150'];
const TABLE: Line[] = [...ID, HEAD, TG];
/** A page without results in front of the table; a line well under the table of page 1 (two blank lines, so that it is no part of the range). */
const cover = (line: Line) => accepted([line], TABLE);
const under = (line: Line) => accepted([...ID, HEAD, CHOL, '', '', line], TABLE);

const UNKNOWN: [string, string[]][] = [
  ['security\'s line', ['Results From Last Year', 'Department of Clinical Pathology', 'Page 2 of 3']],
  ['another person', ['Name of the Referring Laboratory', 'Beta Synthetic and Family Members', 'Page 1 of 1']],
  ['another sample', ['Department of Clinical Pathology', 'Urine Examination Of The Morning', 'Page 1 of 2']],
  ['a bare test name', ['Department of Clinical Pathology', 'Department of Laboratory Medicine', 'LDL']],
];
describe('STORY-117 a long line made of short cells is read', () => {
  it.each(UNKNOWN.slice(0, 3))('STORY-117 %s on a page without results holds the next page', async (_, line) => {
    expect(line.join(' ').length).toBeGreaterThan(60);
    expect(await cover(line)).toEqual([]);
  });
  it.each(UNKNOWN)('STORY-117 %s under the last table holds the next page', async (_, line) => {
    expect(await under(line)).not.toContain('TG');
  });
});

describe('STORY-117 a long line that is known, or a long sentence, holds no page', () => {
  it.each<[string, Line]>([
    ['known cells', ['NABL Accredited Laboratory', 'This is a computer generated report.', 'Page 1 of 2']],
    ['one long sentence', 'Our collection centres are open on all days of the week for your convenience and comfort.'],
    ['two long sentences side by side', ['Our collection centres are open on all days of the week.', 'Home visits can be booked on any day of the week.']],
    ['a known line beside a long sentence', ['NABL Accredited Laboratory', 'Home visits can be booked on any day of the week.']],
    ['a known heading beside a long sentence', ['Lipid Profile', 'Home visits can be booked on any day of the week.']],
    ['a cover notice beside a long sentence', ['Strictly Confidential', 'Home visits can be booked on any day of the week.']],
  ])('STORY-117 %s', async (_, line) => {
    expect(await cover(line)).toEqual(['TG']);
    expect(await under(line)).toEqual(['CHOL_TOTAL', 'TG']);
  });
});

// qa-lead (25 Dec 2026): every other cell of these lines is known, so the last cell or the place alone makes the line wait
describe('STORY-117 one cell of a long line, or where it stands, holds the next page', () => {
  const KNOWN = ['NABL Accredited Laboratory', 'This is a computer generated report.'];
  it.each(['Checked by', 'Referred By:', 'LDL'])('STORY-117 "%s" beside two known cells, under the last table', async (cell) => {
    expect([...KNOWN, cell].join(' ').length).toBeGreaterThan(60);
    expect(await under([...KNOWN, cell])).not.toContain('TG');
  });
  it('STORY-117 the patient\'s block is known above a table and not under the last one', async () => {
    const block = ['Referred By: Dr. Meena Iyer', 'Patient ID: SYN-0001', 'Age: 45 Years'];
    expect(await cover(block)).toEqual(['TG']);
    expect(await under(block)).not.toContain('TG');
  });
});

