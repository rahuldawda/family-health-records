// STORY-117: the plain report titles "Lab Report", "Diagnostic Report", "Medical Report" and "Patient Report" above the first table hold nothing, each only as a WHOLE line.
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
const dir = mkdtempSync(join(tmpdir(), 'fhr-titles-'));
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
const BOTH = ['CHOL_TOTAL', 'TG'];

const TITLES = ['Lab Report', 'Diagnostic Report', 'Medical Report', 'Patient Report'];
const REVIEWED = ['Lab Test Report', 'Medical Test Report', 'Diagnostic Test Report', 'Diagnostics Report', 'Diagnostic Lab Report', 'Medical Lab Report', 'Medical Laboratory Report', 'Clinical Laboratory Report',
  'Pathology Lab Report', 'Lab Investigation Report', 'Health Check-up Report', 'Lab Results', 'Laboratory Medicine', 'Department of Laboratory Medicine'];
/** Every known title: what is asked of one is asked of all (clinical, 25 Dec 2026). */
const ALL = [...TITLES, ...REVIEWED];
const title = (t: string): Line[] => [t, ...ID, HEAD, CHOL, TG];
/** A second report half way down the page: what stands above its own table. */
const second = (...lines: Line[]): Line[] => [...ID, HEAD, CHOL, ...lines, HEAD, TG];

describe('STORY-117 a whole report title above the first table holds nothing', () => {
  it.each([...TITLES, 'LAB REPORT', 'DIAGNOSTIC REPORT', 'medical report', 'Patient report'])('STORY-117 "%s"', async (t) => {
    expect(await accepted(title(t))).toEqual(BOTH);
    expect(await accepted(above(t))).toEqual(BOTH);
  });
  it.each(TITLES)('STORY-117 "%s" as the running title of two pages of one patient, and beside a page number', async (t) => {
    expect(await acceptedOf([t, ...ID, HEAD, CHOL], [t, ...ID, HEAD, TG])).toEqual(BOTH);
    expect(await accepted(above([{ t, x: 40 }, { t: 'Page 1 of 1', x: 380 }]))).toEqual(BOTH);
  });
});

describe('STORY-117 anything more or less than the whole title still holds', () => {
  it.each(['Urine Report', 'Smart Report', 'Urine Lab Report', 'Lab Report - Urine', 'Lab Report: Urine', 'Lab Report (Urine)', 'Stool Diagnostic Report', 'Medical Report Semen', 'Patient Report CSF',
    'Lab Report of Beta Synthetic', 'Patient Report Beta Synthetic', 'Previous Lab Report', 'Old Medical Report', 'Lab Report Previous', 'Patient Report 2024', 'Diagnostic Report January 2025', 'Lab Reports',
    'Lab Report Copy', 'Lab Report:', 'Medical', 'Report of Lab', 'Report Patient'])('STORY-117 "%s"', async (t) => {
    expect(await accepted(title(t))).not.toContain('CHOL_TOTAL');
    expect(await accepted(above(t))).not.toContain('CHOL_TOTAL');
  });
  it.each(ALL)('STORY-117 "%s" above a second table holds its rows', async (t) => {
    expect(await accepted(second(t))).not.toContain('TG');
    expect(await accepted(second(t, 'Patient Name: Beta Synthetic'))).not.toContain('TG');
    expect(await accepted(second(t, 'Collected: 14-03-2025'))).not.toContain('TG');
  });
  it.each(ALL)('STORY-117 "%s" on page 2 with another name or date', async (t) => {
    const first: Line[] = [...ID, HEAD, CHOL];
    expect(await acceptedOf(first, [t, 'Patient Name: Beta Synthetic', 'Collected: 12-01-2026', HEAD, TG])).not.toContain('TG');
    expect(await acceptedOf(first, [t, 'Patient Name: Alpha Synthetic', 'Collected: 14-03-2025', HEAD, TG])).not.toContain('TG');
  });
});

// clinical and security, 25 Dec 2026: the second closed list, form by form
describe('STORY-117 the reviewed titles hold nothing above the first table, and only there', () => {
  it.each(REVIEWED)('STORY-117 "%s"', async (t) => {
    expect(await accepted(title(t))).toEqual(BOTH);
    expect(await accepted(above(t.toUpperCase()))).toEqual(BOTH);
    expect(await accepted(second(t))).not.toContain('TG');
    for (const more of [`Previous ${t}`, `Urine ${t}`, `${t} 2024`, `${t} of Beta Synthetic`]) expect(await accepted(above(more)), more).not.toContain('CHOL_TOTAL');
    expect(await accepted(above([{ t, x: 40 }, { t: 'Sample Type: Urine', x: 380 }])), 'urine').not.toContain('CHOL_TOTAL');
  }, 60000);
  it.each(['Clinical Report', 'Consolidated Report', 'Consolidated Lab Report', 'Original Report', 'Online Report', 'Patient Lab Report', 'Patient Test Report', 'Urine Report'])('STORY-117 "%s" was not added and still holds', async (t) => {
    expect(await accepted(title(t))).not.toContain('CHOL_TOTAL');
    expect(await accepted(above(t))).not.toContain('CHOL_TOTAL');
  });
});

// the title says nothing of the sample: the sample's own line, heading or cell must still hold
describe('STORY-117 a report title over another sample still holds', () => {
  const OTHERS = ['Sample Type: Urine', 'Specimen: Stool', 'Sample: CSF', 'Sample Type: Semen', 'Specimen: Pleural Fluid', 'Urine Routine Examination', 'Stool Examination', 'CSF Analysis', 'Semen Analysis', 'Ascitic Fluid', 'Urine', 'Fluid'];
  it.each(ALL)('STORY-117 "%s": the sample on its own line, above the first table', async (t) => {
    for (const other of OTHERS) expect(await accepted([t, ...ID, other, HEAD, CHOL, TG]), other).not.toContain('CHOL_TOTAL');
  }, 60000);
  it.each(ALL)('STORY-117 "%s": the sample in a cell beside the title', async (t) => {
    for (const other of OTHERS) expect(await accepted(above([{ t, x: 40 }, { t: other, x: 380 }])), other).not.toContain('CHOL_TOTAL');
  }, 60000);
  it.each(ALL)('STORY-117 "%s": a second report half way down the page, and on page 2', async (t) => {
    for (const other of OTHERS) {
      expect(await accepted(second(t, other)), other).not.toContain('TG');
      expect(await acceptedOf([...ID, HEAD, CHOL], [t, ...ID, other, HEAD, TG]), other).not.toContain('TG');
    }
  }, 120000);
});

// qa-lead (25 Dec 2026): a title on a page without results, and a title after a page that holds
describe('STORY-117 a report title and the pages around it', () => {
  it.each(ALL)('STORY-117 "%s" on a cover page without results holds nothing', async (t) => {
    expect(await acceptedOf([t], [...ID, HEAD, CHOL, TG])).toEqual(BOTH);
  });
  it.each(ALL)('STORY-117 "%s" ends no hold from an earlier page', async (t) => {
    expect(await acceptedOf(['Results From Last Year'], title(t))).not.toContain('CHOL_TOTAL');
  });
});
