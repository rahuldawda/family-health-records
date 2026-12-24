// STORY-108, final security review of S5-A12 (H-A, H-B, M-A, M-B): a row under another specimen's heading, a test name printed on two lines, two patients in one file, and one test printed twice.
// Each case is a real PDF made here (pdf-lib) and read by PDF.js, with the auto-accept switch ON, so that a pass proves the rule and not the switch. Synthetic strings only.
import { withIdentity } from './helpers/identity.ts';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PDFDocument, StandardFonts } from '@cantoo/pdf-lib';
import { describe, expect, it } from 'vitest';
import raw from '../src/extraction/thresholds.json' with { type: 'json' };
import { suggestMetadata } from '../src/extraction/metadata.ts';
import { parseThresholds } from '../src/extraction/route.ts';
import { readLayouts } from '../src/extraction/values.ts';
import { textLayer } from './golden/harness.ts';

const ON = parseThresholds({ ...raw, autoAcceptOn: true });
/** A line is one text (a heading, at the name column) or the cells of a row. `gap` is the distance to the line above, in points. */
type Line = string | string[] | { at: string | string[]; gap: number };
const X = [40, 260, 340, 420];
async function read(...pages: Line[][]) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const lines of pages) {
    const page = doc.addPage([600, 800]);
    let y = 80;
    for (const l of lines) {
      const spaced = typeof l === 'object' && !Array.isArray(l);
      const at = spaced ? l.at : l;
      y += spaced ? l.gap : 24;
      (Array.isArray(at) ? at : [at]).forEach((text, i) => page.drawText(text, { x: X[i]!, y: 800 - y, size: 10, font }));
    }
  }
  const path = join(mkdtempSync(join(tmpdir(), 'fhr-holds-')), 'r.pdf');
  writeFileSync(path, await doc.save());
  const layouts = (await textLayer({ pdf: path } as never)).map((p) => ({ ...p, images: [], invisibleText: false }));
  const r = await readLayouts({ pages: withIdentity(layouts) }, ON);
  if (!r) throw new Error('unreadable');
  return r;
}
const head = ['Test', 'Result', 'Unit', 'Reference Range'];
const creat = ['Creatinine', '0.9', 'mg/dL', '0.6 - 1.2'];
const chol = ['Total Cholesterol', '182', 'mg/dL', '125 - 200'];
const auto = (v: { marker_code: string | null; verification_status: string }[]) => v.filter((x) => x.verification_status === 'auto_accepted').map((x) => x.marker_code);

describe('STORY-108 the controls', () => {
  it('STORY-108 plain blood rows under a blood heading are accepted', async () => {
    const r = await read(['BIOCHEMISTRY', { at: head, gap: 30 }, creat, chol]);
    expect(auto(r.values)).toEqual(['CREAT', 'CHOL_TOTAL']);
  });
  it('STORY-108 a known panel heading with a clear gap holds nothing', async () => {
    const r = await read([head, { at: 'Lipid Profile', gap: 30 }, { at: chol, gap: 18 }]);
    expect(auto(r.values)).toEqual(['CHOL_TOTAL']);
  });
});

describe('STORY-108 H-A a value from urine or another fluid is never taken for a blood value', () => {
  const cases: [string, Line[]][] = [
    ['URINE BIOCHEMISTRY', ['URINE BIOCHEMISTRY', head, ['Creatinine', '80', 'mg/dL', '20 - 320'], ['Sodium', '140', 'mmol/L', '40 - 220']]],
    ['Sample Type: Urine', ['Sample Type: Urine', head, ['Creatinine', '80', 'mg/dL', '20 - 320']]],
    ['Urine Albumin Creatinine Ratio', ['Urine Albumin Creatinine Ratio', head, ['Creatinine', '80', 'mg/dL', '20 - 320']]],
    ['PLEURAL FLUID ANALYSIS', ['PLEURAL FLUID ANALYSIS', head, ['Fasting Glucose', '95', 'mg/dL', '70 - 100'], ['Total Protein', '3.1', 'g/dL', '1.0 - 3.0'], chol]],
    ['CSF ANALYSIS', ['CSF ANALYSIS', head, ['Total Protein', '7.0', 'g/dL', '6.0 - 8.0'], ['Sodium', '140', 'mmol/L', '136 - 145']]],
    ['24 HOURS URINE', ['24 HOURS URINE', head, ['Creatinine', '80', 'mg/dL', '20 - 320']]],
    ['a heading under the urine title', ['URINE BIOCHEMISTRY', 'ELECTROLYTES', head, ['Sodium', '140', 'mmol/L', '40 - 220']]],
    ['a label and its value apart', [['Specimen', 'Urine'], head, ['Creatinine', '80', 'mg/dL', '20 - 320']]],
  ];
  it.each(cases)('STORY-108 %s', async (_, lines) => {
    const r = await read(lines);
    expect(r.values.length).toBeGreaterThan(0);
    expect(auto(r.values)).toEqual([]);
    expect(r.values.map((v) => v.marker_code)).toEqual(r.values.map(() => null));
  });
  it('STORY-108 the urine page holds its rows, and so does a blood panel heading on the next page (strict: no heading ends the hold)', async () => {
    const r = await read(['URINE BIOCHEMISTRY', head, ['Creatinine', '80', 'mg/dL', '20 - 320']], ['LIPID PROFILE', head, chol]);
    expect(auto(r.values)).toEqual([]);
  });
});

describe('STORY-108 H-B a test name on two lines is never read by one of them', () => {
  const two: [string, Line[]][] = [
    ['"Cholesterol," above "HDL"', [head, ['Cholesterol,', '52', 'mg/dL', '40 - 60'], { at: 'HDL', gap: 12 }]],
    ['"LDL" above "Cholesterol"', [head, 'LDL', { at: ['Cholesterol', '110', 'mg/dL', '0 - 130'], gap: 12 }]],
    ['"Non HDL" above "Cholesterol"', [head, 'Non HDL', { at: ['Cholesterol', '130', 'mg/dL', '0 - 160'], gap: 12 }]],
    ['"HDL" above "Cholesterol"', [head, 'HDL', { at: ['Cholesterol', '52', 'mg/dL', '40 - 60'], gap: 12 }]],
    ['"Creatinine" above "Urine"', [head, ['Creatinine', '80', 'mg/dL', '20 - 320'], { at: 'Urine', gap: 12 }]],
  ];
  it.each(two)('STORY-108 %s', async (_, lines) => {
    const r = await read(lines);
    expect(r.values).toHaveLength(1);
    expect(auto(r.values)).toEqual([]);
    expect(r.values[0]!.marker_code).toBeNull();
  });
  it('STORY-108 a single line that is no part of a test name holds the row and keeps its test', async () => {
    const r = await read([head, chol, { at: 'Kindly correlate', gap: 12 }]);
    expect(auto(r.values)).toEqual([]);
    expect(r.values[0]!.marker_code).toBe('CHOL_TOTAL');
  });
});

describe('STORY-108 M-A two patients in one file', () => {
  const page = (name: string, v: string): Line[] => [`Patient Name: ${name}`, { at: head, gap: 40 }, ['Total Cholesterol', v, 'mg/dL', '125 - 200']];
  it('STORY-108 every value waits and no person is suggested', async () => {
    const r = await read(page('Alpha Synthetic', '182'), page('Beta Synthetic', '190'));
    expect(r.values).toHaveLength(2);
    expect(auto(r.values)).toEqual([]);
    const texts = ['Patient Name: Alpha Synthetic', 'Patient Name: Beta Synthetic'];
    expect(suggestMetadata(texts, [{ id: 'a', name: 'Alpha Synthetic' }])).toMatchObject({ patientName: '', personId: null, personUnique: false });
  });
  it('STORY-108 one patient named on every page, in any case and with a title, is one patient', async () => {
    const r = await read(page('Alpha Synthetic', '182'), page('MR. ALPHA SYNTHETIC', '182'));
    expect(auto(r.values)).toEqual(['CHOL_TOTAL', 'CHOL_TOTAL']);
  });
});

describe('STORY-108 M-B one test printed twice', () => {
  it('STORY-108 two different values of one test both wait; other tests are not touched', async () => {
    const r = await read([head, chol, ['Triglycerides', '120', 'mg/dL', '40 - 150'], ['Total Cholesterol', '240', 'mg/dL', '125 - 200']]);
    expect(auto(r.values)).toEqual(['TG']);
  });
  it.each(['PREVIOUS RESULTS', 'QUALITY CONTROL', 'Previous Results', 'Internal Control'])('STORY-108 rows under "%s" wait', async (heading) => {
    const r = await read([head, chol, { at: heading, gap: 40 }, { at: head, gap: 20 }, ['Triglycerides', '120', 'mg/dL', '40 - 150']]);
    expect(auto(r.values)).toEqual(['CHOL_TOTAL']);
  });
});
