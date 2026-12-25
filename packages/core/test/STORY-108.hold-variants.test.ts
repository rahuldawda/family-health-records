// STORY-108, security re-review of S5-A12 @437fbfc6: the close variants of H-A, H-B, M-A and M-B that still passed with the switch forced on (docs/architecture/auto-accept-floors.md, section 6).
// Each case is a real PDF made here (pdf-lib) and read by PDF.js, with the auto-accept switch ON. Synthetic strings only.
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
  const path = join(mkdtempSync(join(tmpdir(), 'fhr-variants-')), 'r.pdf');
  writeFileSync(path, await doc.save());
  const layouts = (await textLayer({ pdf: path } as never)).map((p) => ({ ...p, images: [], invisibleText: false }));
  const r = await readLayouts({ pages: withIdentity(layouts) }, ON);
  if (!r) throw new Error('unreadable');
  return r;
}
const head = ['Test', 'Result', 'Unit', 'Reference Range'];
const sodium = ['Sodium', '140', 'mmol/L', '40 - 220'];
const creat = ['Creatinine', '80', 'mg/dL', '20 - 320'];
const chol = ['Total Cholesterol', '182', 'mg/dL', '125 - 200'];
const auto = (v: { marker_code: string | null; verification_status: string }[]) => v.filter((x) => x.verification_status === 'auto_accepted').map((x) => x.marker_code);
async function noneAccepted(...pages: Line[][]) {
  const r = await read(...pages);
  expect(r.values.length).toBeGreaterThan(0);
  expect(auto(r.values)).toEqual([]);
}

describe('STORY-108 H-A variants: a urine result is never accepted as a blood result', () => {
  it.each(['LABORATORY REPORT', 'Biochemistry'])('STORY-108 H-A1 page 2 begins with the running header "%s", the sample named on page 1 only', async (header) => {
    await noneAccepted(['Sample Type: Urine', head, creat], [header, head, sodium]);
  });
  it('STORY-108 H-A1 the urine heading on page 1, a running header on page 2', async () => {
    await noneAccepted(['URINE BIOCHEMISTRY', head, creat], ['Biochemistry', head, sodium]);
  });
  it('STORY-108 H-A2 the sample inside a line longer than 60 characters', async () => {
    await noneAccepted(['Synthetic reference SYN-0001 registered at the front desk, Sample Type: Urine, routine', head, sodium]);
  });
  it('STORY-108 H-A2 the sample in the patient block', async () => {
    await noneAccepted([['Patient Name: Alpha Synthetic', 'Sample Type: Urine'], { at: head, gap: 40 }, sodium]);
  });
  it('STORY-108 H-A2 a label in the middle of a line', async () => {
    await noneAccepted([['Patient ID SYN-0001', 'Specimen: Urine'], { at: head, gap: 40 }, sodium]);
  });
  it('STORY-108 H-A3 the specimen printed below the table', async () => {
    await noneAccepted([head, sodium, { at: 'Specimen: Urine', gap: 40 }]);
  });
  it('STORY-108 H-A4 the heading ends in a full stop', async () => {
    await noneAccepted(['Urine biochemistry.', head, sodium]);
  });
  // decided strict by the team lead (23 Dec 2026): no panel heading ends a specimen hold, however specific
  it.each(['LIPID PROFILE', 'LIVER FUNCTION TEST', 'THYROID PROFILE', 'Lipid Profile'])('STORY-108 H-A5 "%s" on the page after a urine section does not end the hold', async (panel) => {
    const r = await read([head, chol], ['URINE BIOCHEMISTRY', head, creat], [panel, head, ['Triglycerides', '120', 'mg/dL', '40 - 150']]);
    expect(r.values.length).toBe(3);
    expect(auto(r.values)).toEqual(['CHOL_TOTAL']);
  });
  it('STORY-108 H-A5 nor does a panel heading on the same page', async () => {
    const r = await read([head, chol], ['URINE BIOCHEMISTRY', head, creat, { at: 'LIPID PROFILE', gap: 40 }, { at: head, gap: 20 }, ['Triglycerides', '120', 'mg/dL', '40 - 150']]);
    expect(r.values.length).toBe(3);
    expect(auto(r.values)).toEqual(['CHOL_TOTAL']);
  });
  it('STORY-108 STORY-117 H-A a urine sample named anywhere holds the file, also before a page that names blood', async () => {
    const r = await read(['Sample Type: Urine', head, creat], ['Sample Type: Serum', head, chol]);
    expect(r.values.length).toBe(2);
    expect(auto(r.values)).toEqual([]);
  });
  it('STORY-108 STORY-117 H-A a urine sample named anywhere holds the file, also after a page that names blood', async () => {
    const r = await read(['Sample Type: Serum', head, chol], ['Sample Type: Urine', head, creat]);
    expect(r.values.length).toBe(2);
    expect(auto(r.values)).toEqual([]);
  });
  // security N1: a page that names two specimens cannot be told apart for certain, so all of it waits
  it('STORY-108 H-A blood rows above a urine section on the same page wait', async () => {
    const r = await read(['Sample Type: Serum', head, chol, { at: 'Sample Type: Urine', gap: 40 }, { at: head, gap: 20 }, creat]);
    expect(r.values.length).toBe(2);
    expect(auto(r.values)).toEqual([]);
  });
});

describe('STORY-108 H-B variants: half a test name is never read as the test', () => {
  it.each([21, 24])('STORY-108 H-B "LDL" %i points above "Cholesterol"', async (gap) => {
    await noneAccepted([head, { at: 'LDL', gap: 30 }, { at: ['Cholesterol', '110', 'mg/dL', '0 - 130'], gap }]);
  });
  it('STORY-108 H-B "Cholesterol," with "HDL" and a method note in cells on the next line', async () => {
    await noneAccepted([head, ['Cholesterol,', '52', 'mg/dL', '40 - 60'], { at: ['HDL', 'Direct method'], gap: 12 }]);
  });
});

describe('STORY-108 M-A variants: a second patient holds every value', () => {
  const page = (first: string, v: string): Line[] => [first, { at: head, gap: 40 }, ['Total Cholesterol', v, 'mg/dL', '125 - 200']];
  it.each(['Name: Beta Synthetic', 'Pt. Name: Beta Synthetic', 'Mr. Beta Synthetic', 'Patient Name: Alpha Synthetic Kumar'])('STORY-108 M-A second page "%s"', async (second) => {
    await noneAccepted(page('Patient Name: Alpha Synthetic', '182'), page(second, '190'));
    expect(suggestMetadata(['Patient Name: Alpha Synthetic', second], [{ id: 'a', name: 'Alpha Synthetic' }])).toMatchObject({ patientName: '', personId: null });
  });
  it.each(['Name: Alpha Synthetic', 'Mr. Alpha Synthetic', 'Pt. Name: ALPHA SYNTHETIC'])('STORY-108 M-A control: the same patient as "%s" holds nothing', async (second) => {
    const r = await read(page('Patient Name: Alpha Synthetic', '182'), page(second, '182'));
    expect(auto(r.values)).toEqual(['CHOL_TOTAL', 'CHOL_TOTAL']);
  });
  it('STORY-108 M-A control: "Master Health Check" is a package, not a child', async () => {
    const r = await read(['Patient Name: Alpha Synthetic', 'Master Health Check', { at: head, gap: 40 }, chol]);
    expect(auto(r.values)).toEqual(['CHOL_TOTAL']);
  });
  it('STORY-108 M-A control: "Test Name:" and "Lab Name:" name no patient', async () => {
    const r = await read(['Patient Name: Alpha Synthetic', 'Lab Name: Example Diagnostics', 'Test Name: Lipid Profile', { at: head, gap: 40 }, chol]);
    expect(auto(r.values)).toEqual(['CHOL_TOTAL']);
  });
});

describe('STORY-108 M-B variants: previous results stay held', () => {
  it('STORY-108 M-B a sub-heading does not end "PREVIOUS RESULTS"', async () => {
    const r = await read([head, chol, { at: 'PREVIOUS RESULTS', gap: 40 }, { at: 'ELECTROLYTES', gap: 24 }, { at: head, gap: 20 }, ['Triglycerides', '120', 'mg/dL', '40 - 150']]);
    expect(auto(r.values)).toEqual(['CHOL_TOTAL']);
  });
  it('STORY-108 M-B nor does a panel heading on the next page', async () => {
    const r = await read([head, chol, { at: 'PREVIOUS RESULTS', gap: 40 }], ['Lipid Profile', head, ['Triglycerides', '120', 'mg/dL', '40 - 150']]);
    expect(auto(r.values)).toEqual(['CHOL_TOTAL']);
  });
  it('STORY-108 M-B "LAST VISIT RESULTS"', async () => {
    const r = await read([head, chol, { at: 'LAST VISIT RESULTS', gap: 40 }, { at: head, gap: 20 }, ['Triglycerides', '120', 'mg/dL', '40 - 150']]);
    expect(auto(r.values)).toEqual(['CHOL_TOTAL']);
  });
});
