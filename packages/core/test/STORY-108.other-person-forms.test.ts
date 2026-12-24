// STORY-108 (security, 23 Dec 2026): a second person named without a colon or without a label, a trend page and two dates without a colon must wait. Real PDFs, synthetic strings, switch ON.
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
const head = ['Test', 'Result', 'Unit', 'Reference Range'];
const chol = ['Total Cholesterol', '182', 'mg/dL', '125 - 200'];
const X = [40, 260, 340, 420];
async function auto(...pages: (string | string[])[][]) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const lines of pages) {
    const page = doc.addPage([600, 800]);
    lines.forEach((at, row) => (Array.isArray(at) ? at : [at]).forEach((text, i) => page.drawText(text, { x: X[i]!, y: 720 - row * 24, size: 10, font })));
  }
  const path = join(mkdtempSync(join(tmpdir(), 'fhr-person-')), 'r.pdf');
  writeFileSync(path, await doc.save());
  const layouts = (await textLayer({ pdf: path } as never)).map((p) => ({ ...p, images: [], invisibleText: false }));
  const r = await readLayouts({ pages: layouts }, ON);
  if (!r) throw new Error('unreadable');
  expect(r.values.length).toBeGreaterThan(0);
  return r.values.filter((v) => v.verification_status === 'auto_accepted').length;
}
const one = 'Patient Name: Asha Rao';
const day = 'Sample Date: 12-01-2026';

describe('STORY-108 another person, old results or another day, printed loosely, wait', () => {
  it.each(['Name of the patient Ravi Kumar', 'Name of Patient Ravi Kumar', 'Patient Name Ravi Kumar', 'Pt. Name Ravi Kumar', 'Ravi Kumar (45Y/M)', 'Ravi Kumar (45 Yrs / Male)', 'Ravi Kumar, 45/M', 'Ravi Kumar (M/45)'])('STORY-108 a second person as "%s" holds the file', async (line) => {
    expect(await auto([one, head, chol], [line, head, ['Triglycerides', '120', 'mg/dL', '40 - 150']])).toBe(0);
  });
  it.each(['TREND ANALYSIS', 'Trend Report', 'Cumulative Report'])('STORY-108 a page headed "%s" holds its rows', async (heading) => {
    expect(await auto([one, heading, head, chol])).toBe(0);
  });
  it.each([['Collected on 12/01/2026', 'Collected on 14/03/2026'], ['Report Date 12-01-2026', 'Report Date 14-03-2026'], ['Date 12 Jan 2026', 'Date 14 Mar 2026'], ['Collected Jan 12, 2026', 'Collected Mar 14, 2026']])('STORY-108 "%s" and "%s" hold the file', async (a, b) => {
    expect(await auto([one, a, head, chol], [one, b, head, ['Triglycerides', '120', 'mg/dL', '40 - 150']])).toBe(0);
  });
});

describe('STORY-108 control: an ordinary report is not held', () => {
  it.each([
    ['one name without a colon', ['Name of the patient Asha Rao']],
    ['one name with age and sex', ['Asha Rao (45Y/F)']],
    ['the same name twice, both forms', [one, 'Asha Rao (45Y/F)']],
    ["a doctor's name", [one, 'Referred by Dr. Meena Iyer', 'Dr. Meena Iyer (MD)']],
    ['one date twice', [one, 'Collected on 12/01/2026', 'Collected on 12/01/2026']],
    ['a date of birth and a date', [one, 'Date of Birth 01/01/1980', 'Date 12/01/2026']],
    ['a column header', [one, ['Patient Name', 'Age', 'Sex']]],
  ] as const)('STORY-108 %s', async (_n, top) => {
    const lines = top.map((t) => (Array.isArray(t) ? [...t] : (t as string)));
    expect(await auto([...lines, ...(lines.some((l) => String(l).includes('2026')) ? [] : [day]), head, chol])).toBe(1);
  });
});
