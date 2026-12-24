// STORY-108, security findings N1 to N4 (23 Dec 2026): values that were still accepted by themselves although they belong to another sample, another patient, or old or QC results.
// Each case is a real PDF made here (pdf-lib) and read by PDF.js, with the auto-accept switch ON. Synthetic strings only. A hold costs a tap; the other mistake is a wrong value in a chart.
import { withIdentity } from './helpers/identity.ts';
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
  const path = join(mkdtempSync(join(tmpdir(), 'fhr-wrong-')), 'r.pdf');
  writeFileSync(path, await doc.save());
  const layouts = (await textLayer({ pdf: path } as never)).map((p) => ({ ...p, images: [], invisibleText: false }));
  const r = await readLayouts({ pages: withIdentity(layouts) }, ON);
  if (!r) throw new Error('unreadable');
  return r;
}
const head = ['Test', 'Result', 'Unit', 'Reference Range'];
const sodium = ['Sodium', '140', 'mmol/L', '40 - 220'];
const chol = ['Total Cholesterol', '182', 'mg/dL', '125 - 200'];
const trig = ['Triglycerides', '120', 'mg/dL', '40 - 150'];
const auto = (v: { marker_code: string | null; verification_status: string }[]) => v.filter((x) => x.verification_status === 'auto_accepted').map((x) => x.marker_code);
async function noneAccepted(...pages: Line[][]) {
  const r = await read(...pages);
  expect(r.values.length).toBeGreaterThan(0);
  expect(auto(r.values)).toEqual([]);
}
const LONG = 'Registered at the synthetic front desk under reference SYN-0001, ';

describe('STORY-108 N1 another specimen, however it is written', () => {
  it.each(['Sample Name: Urine', 'Material: Urine', 'Sample Type Urine', 'Specimen Type = Urine'])('STORY-108 N1 a long line holding "%s"', async (said) => {
    await noneAccepted([`${LONG}${said}`, head, sodium]);
  });
  it.each(['Sample Name: Urine', 'Material: Urine', 'Sample Type Urine', 'Specimen Type = Urine'])('STORY-108 N1 "%s" also holds the next page', async (said) => {
    await noneAccepted([`${LONG}${said}`, head, sodium], [head, chol]);
  });
  it('STORY-108 N1 serum stated on top, urine below the table', async () => {
    await noneAccepted(['Sample Type: Serum', head, sodium, { at: 'Specimen: Urine', gap: 40 }]);
  });
  it('STORY-108 N1 a long sentence with no label', async () => {
    await noneAccepted([head, sodium, { at: 'All the results listed above were measured on a spot urine collection of the patient', gap: 40 }]);
  });
  it('STORY-108 N1 control: a serum report is accepted', async () => {
    const r = await read(['Sample Type: Serum', head, chol]);
    expect(auto(r.values)).toEqual(['CHOL_TOTAL']);
  });
});

describe('STORY-108 N2 a second patient holds every value', () => {
  const first = 'Patient Name: Alpha Synthetic';
  it.each([["Patient's Name: Beta Synthetic"], ['Client Name: Beta Synthetic']])('STORY-108 N2 "%s"', async (second) => {
    await noneAccepted([first, head, chol], [second, head, trig]);
  });
  it('STORY-108 N2 cells "Name" and the name, no colon', async () => {
    await noneAccepted([first, head, chol], [['Name', 'Beta Synthetic'], head, trig]);
  });
  it.each([["Patient's Name: Alpha Synthetic"], ['Client Name: Alpha Synthetic']])('STORY-108 N2 control: the same patient as "%s"', async (second) => {
    const r = await read([first, head, chol], [second, head, trig]);
    expect(auto(r.values)).toEqual(['CHOL_TOTAL', 'TG']);
  });
});

describe('STORY-108 N3 old, historical and QC results wait', () => {
  it.each(['OLD RESULTS', 'RESULT HISTORY', 'Historical data', 'Results dated 01/01/2025', 'INTERNAL QC',
    'For comparison the previous results of this patient are listed in the table that follows below'])('STORY-108 N3 "%s"', async (heading) => {
    const r = await read([head, chol, { at: heading, gap: 40 }, { at: head, gap: 20 }, trig]);
    expect(auto(r.values)).not.toContain('TG');
  });
  it('STORY-108 N3 two different report dates in one file', async () => {
    await noneAccepted(['Report Date: 14/03/2026', head, chol], ['Report Date: 02/01/2025', head, trig]);
  });
  it('STORY-108 N3 control: the same date on both pages, and a footer that only mentions earlier reports', async () => {
    const r = await read(['Report Date: 14/03/2026', head, chol], ['Report Date: 14/03/2026', head, trig, { at: 'Please correlate these findings clinically and with any previous reports', gap: 60 }]);
    expect(auto(r.values)).toEqual(['CHOL_TOTAL', 'TG']);
  });
});

describe('STORY-108 N4 half a test name set far above', () => {
  it('STORY-108 N4 "LDL" 34 points above "Cholesterol"', async () => {
    await noneAccepted([head, { at: 'LDL', gap: 30 }, { at: ['Cholesterol', '110', 'mg/dL', '0 - 130'], gap: 34 }]);
  });
});

describe('STORY-108 N4 control: a heading above the column header is no part of a name', () => {
  it('STORY-108 N4 control: "Blood Sugar" over the table header, 3.4 heights above the first row', async () => {
    const r = await read([{ at: 'Blood Sugar', gap: 30 }, { at: head, gap: 16 }, { at: ['Glucose Fasting', '92', 'mg/dL', '70 - 100'], gap: 18 }]);
    expect(auto(r.values)).toEqual(['GLU_FASTING']);
  });
});

describe('STORY-108 a row that may not be a result waits (v1 cannot remove a row from a chart)', () => {
  it.each(['Interpretation', 'INTERPRETATION:', 'Guidelines'])('STORY-108 rows of a table under "%s" wait, the results above do not', async (said) => {
    const r = await read([head, chol, { at: said, gap: 40 }, { at: head, gap: 20 }, trig]);
    expect(r.values.length).toBe(2);
    expect(auto(r.values)).toEqual(['CHOL_TOTAL']);
  });
});
