// STORY-108: values are accepted by themselves only when the file is certain: one patient, one sample date (src/extraction/certain-file.ts). Real PDFs, synthetic strings, switch ON.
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
const top = [one, 'Sample Date: 12-01-2026'];
const trig = ['Triglycerides', '120', 'mg/dL', '40 - 150'];

describe('STORY-108 a file that is not certain waits as a whole (security forms)', () => {
  it.each(['Beta Synthetic (45 Years)', 'Beta Synthetic (6 Months/F)', '(6 Months/F)', 'Female, 45 Years', 'Patient Beta Synthetic', 'Beta Synthetic (45)', 'Beta Synthetic', 'BETA SYNTHETIC', 'Age: 7 Years', 'Sex: Female'])('STORY-108 a page with "%s"', async (line) => {
    expect(await auto([...top, 'Age / Sex: 45 Y / Male', head, chol], [line, head, trig])).toBe(0);
  });
  it.each([['Drawn: 12-01-2026', 'Drawn: 14-03-2026'], ['Drawn 12 Jan 2026', 'Drawn 14 Mar 2026'], ['Specimen taken 12/01/2026', 'Specimen taken 14/03/2026']])('STORY-108 "%s" and "%s"', async (a, b) => {
    expect(await auto([one, a, head, chol], [one, b, head, trig])).toBe(0);
  });
  it.each(['TRENDS', 'COMPARATIVE REPORT', 'Trend', 'Comparison of results'])('STORY-108 a page headed "%s"', async (heading) => {
    expect(await auto([...top, head, chol], [heading, head, trig])).toBe(0);
  });
  it('STORY-108 a table with a column for each of two years', async () => {
    expect(await auto([...top, head, chol], [['Test', '2024', '2025'], head, trig])).toBe(0);
  });
  it.each([['no patient name', ['Sample Date: 12-01-2026']], ['no date', [one]], ['a date that cannot be read', [...top, 'Received 31-02-2026']]])('STORY-108 a file with %s', async (_n, lines) => {
    expect(await auto([...lines, head, chol])).toBe(0);
  });
});

describe('STORY-108 control: a certain file is accepted', () => {
  it.each([
    ['one name and one date', []],
    ['collected and reported on two days', ['Report Date: 13-01-2026']],
    ['age and sex, twice the same', ['Age / Sex: 45 Y / Male', 'Age: 45 Years']],
    ['the doctors and the laboratory', ['Referred By: Dr. Meena Iyer', 'Dr. Ravi Kumar MD', 'Consultant Pathologist', 'Example Diagnostics Lab']],
    ['a date of birth', ['Date of Birth: 01-01-1980']],
    ['panel headings', ['LIPID PROFILE', 'Liver Function Test']],
    ['a sentence about patients', ['The patient should consult a doctor.']],
  ] as const)('STORY-108 %s', async (_n, extra) => {
    expect(await auto([...top, ...extra, head, chol])).toBe(1);
  });
});
