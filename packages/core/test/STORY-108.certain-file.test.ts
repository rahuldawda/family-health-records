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
const auto = async (...pages: (string | string[])[][]) => (await accepted(...pages)).length;
/** The values accepted on the second page alone. */
const second = async (...pages: (string | string[])[][]) => (await accepted(...pages)).filter((v) => v.page === 2).length;
async function accepted(...pages: (string | string[])[][]) {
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
  return r.values.filter((v) => v.verification_status === 'auto_accepted');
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
    ['sampled and reported on two days', ['Report Date: 13-01-2026']],
    ['age and sex, twice the same', ['Age / Sex: 45 Y / Male', 'Age: 45 Years']],
    ['the doctors and the laboratory', ['Referred By: Dr. Meena Iyer', 'Dr. Ravi Kumar MD', 'Consultant Pathologist', 'Example Diagnostics Lab']],
    ['a date of birth', ['Date of Birth: 01-01-1980']],
    ['panel headings', ['LIPID PROFILE', 'Liver Function Test']],
    ['a sentence about patients', ['The patient should consult a doctor.']],
  ] as const)('STORY-108 %s', async (_n, extra) => {
    expect(await auto([...top, ...extra, head, chol])).toBe(1);
  });
});

describe('STORY-108 one collection date: later received, registered or reported days are no second sample date', () => {
  const taken = 'Sample Collected: 12-01-2026';
  it.each([
    ['received the next day', ['Sample Received: 13-01-2026']],
    ['registered and received later', ['Registered On: 13-01-2026', 'Received On: 14-01-2026']],
    ['received the next day, reported the day after', ['Sample Received: 13-01-2026', 'Report Date: 14-01-2026']],
    ['reported and approved on two days', ['Reported On: 13-01-2026', 'Approved On: 14-01-2026']],
    ['all on one line', ['Received: 13-01-2026  Reported: 15-01-2026']],
    ['the same collection date printed twice', ['Drawn: 12-01-2026']],
  ])('STORY-108 accepted: %s', async (_n, extra) => {
    expect(await auto([one, taken, ...extra, head, chol])).toBe(1);
  });
  it.each([
    ['received before collection', [taken, 'Sample Received: 11-01-2026']],
    ['registered before collection', [taken, 'Registered On: 11-01-2026']],
    ['reported before collection', [taken, 'Report Date: 11-01-2026']],
    ['printed before collection', [taken, 'Printed On: 11-01-2026']],
    ['two collection dates', [taken, 'Drawn: 14-03-2026']],
    ['two collection dates, the second after another label on its line', [taken, 'Received: 13-01-2026  Collected: 14-03-2026']],
    ['no collection date, received and reported differ', ['Sample Received: 12-01-2026', 'Report Date: 13-01-2026']],
    ['no collection date, registered and reported differ', ['Registered On: 12-01-2026', 'Report Date: 13-01-2026']],
    ['no collection date, reported and approved differ', ['Reported On: 12-01-2026', 'Approved On: 13-01-2026']],
    ['an unlabelled second day', [taken, '14-03-2026']],
  ])('STORY-108 waits: %s', async (_n, dates) => {
    expect(await auto([one, ...dates, head, chol])).toBe(0);
  });
  it('STORY-108 accepted: no collection date, received and reported the same day', async () => {
    expect(await auto([one, 'Sample Received: 12-01-2026', 'Report Date: 12-01-2026', head, chol])).toBe(1);
  });
});

// The page rule (security CF1): page 2 is accepted only if it names the patient and shows the day, or holds nothing that is not accounted for.
const first = [...top, 'Age / Sex: 45 Y / Male', head, chol];
const page2 = (...lines: (string | string[])[]) => second(first, [...lines, head, trig]);

describe('STORY-108 a second page is accepted', () => {
  it('STORY-108 when it names the patient and shows the sample day', async () => {
    expect(await page2(...top)).toBe(1);
  });
  it('STORY-108 when it is nothing but a result table', async () => {
    expect(await page2()).toBe(1);
  });
  it.each(['LIPID PROFILE', 'Liver Function Test', 'Biochemistry', 'Sample Type: Serum', 'Specimen: Whole Blood', 'Page 2 of 2', '*** End of Report ***', 'Female: 40 - 150', 'Desirable: < 150 mg/dL', 'Investigation Result Units Biological Reference Interval'])('STORY-108 when its only other line is "%s"', async (line) => {
    expect(await page2(line)).toBe(1);
  });
  it.each(['Interpretation', 'Guidelines:'])('STORY-108 when "%s" stands under its table', async (line) => {
    expect(await second(first, [head, trig, '', '', line])).toBe(1);
  });
  it('STORY-108 when its running header and footer are those of the first page, the page number apart', async () => {
    const header = 'Example Diagnostics Lab';
    expect(await second([header, ...first, 'Example Road | Page 1 of 2'], [header, head, trig, 'Example Road | Page 2 of 2'])).toBe(1);
  });
});

const SECURITY = ['Beta Synthetic Age: 45 Y Sex: Male', 'Beta Synthetic 45 M', 'BETA SYNTHETIC 45 F', 'Beta Synthetic 45/F', 'Beta Synthetic - 45', 'Client: Beta Synthetic', 'Client Beta Synthetic', 'Member: Beta Synthetic', 'Customer Name: Beta Synthetic', 'Donor: Beta Synthetic', 'Full Name: Beta Synthetic', 'Beta Synthetic UHID: 123456', 'Beta Synthetic 123456', 'Beta Synthetic | Lab No 123', 'Beta Synthetic Lab ID 4411', 'Name : Beta', 'Beta', 'beta synthetic', 'Baby of Gamma Synthetic', 'B/O Gamma Synthetic', 'S/O Asha Rao Beta Synthetic', 'Beta Synthetic S/O Asha Rao', 'Beta Rao', 'Asha Beta Rao', 'Patient Name: Asha Rao Iyer', 'Beta Positive', 'Beta Clear', 'Dr. Beta Synthetic', 'Beta Synthetic Ref By Dr. Meena Iyer', 'Beta Synthetic 45 Years Female UHID 12345 Ward OPD Bed 12 Room 4 Floor 2 Block C', 'Beta Synthetic Collected: 12-01-2026', 'Beta-Lal Synthetic', 'Beta Synthetic,', 'Beta Synthetic.', 'Beta Synthetic Lal Kumar Rao Devi', 'Age 7', 'Age: 7 Yrs / Female', 'Sex: F', 'Gender: F', '45 Y', 'F / 45', 'Relation: Daughter', 'Report of Beta Synthetic', 'Report for Beta Synthetic', 'Name of Child: Beta Synthetic', 'Age: 45 Years Beta Synthetic'];
const DATES = ['14 / 03 / 2026', 'Sample Date: 14 / 03 / 2026', 'Sample Date: 2026/03/14', 'Date: 20260314', 'Report Date: 14-03-2026', 'Report Date: 14-06-2025', 'Printed: 14-06-2025', '14-Mar', 'Jan 2026 Mar 2026', 'March 2026', 'Date 14.03.26', '14 March, 2026', 'March 14 2026', '14-Mar-2026 09:30', '14Mar2026', 'Sample Date: 14--03--2026', 'DOB 01-01-1980 Collected 14-03-2026', 'Date of Birth', 'Collected 14-03-2026T09:30', '2026-03-14T09:30', '14-03-2026/2', '14/03/2026/1'];
const HEADINGS = ['Previous Results', 'Past Results', 'Historical Data', 'History', 'Your Trends', 'Test Trends', 'Health Trend', 'Result Trend Analysis', 'Graphical Trend', 'Comparative', 'Compare', 'Previous Report', 'Last Visit', 'Earlier Results', 'Old Values', 'Results over time', 'Serial Results', 'Progress Report', 'Visit 1', 'Previous Year Report'];
const TABLES = [['Test', 'Current', 'Previous'], ['Test', 'Result 1', 'Result 2'], ['Test', 'Visit 1', 'Visit 2'], ['Test', 'Jan 2026', 'Jun 2026'], ['Test', 'Jan', 'Jun'], ['Test', 'Q1', 'Q2'], ['Test', '2025', '2026'], ['2025', '2026'], ['Test', "'24", "'25"], ['Test', 'FY24', 'FY25']];
// forms the rule was not written from
const NEW = ['Sharma Ji', 'Employee: Beta Synthetic', 'Proposer Beta Synthetic', 'To: Beta', 'For Mrs Beta', 'Bed 12 Beta', 'UHID 778899', 'Ward B', 'Female 45', 'Female: 45 Years', 'Page 2 of 2 Beta Synthetic', 'End of report for Beta Synthetic', 'Interpretation for Beta Synthetic', 'Test Result Beta Synthetic', 'Sample Type: Serum of Beta', 'Lipid Profile Beta Synthetic', 'Female: 40 - 150 Beta Synthetic', 'B.S.', 'Seen 3 days after Diwali', 'Fasting since last night'];

describe('STORY-108 CF1: a page with a line nobody accounts for waits', () => {
  it.each([...SECURITY, ...DATES, ...HEADINGS, ...NEW])('STORY-108 "%s"', async (line) => {
    expect(await page2(line)).toBe(0);
  });
  it.each(TABLES)('STORY-108 a table head %s %s', async (...cells) => {
    expect(await second(first, [cells.filter(Boolean), trig])).toBe(0);
  });
  it('STORY-108 a result row with a name beside it', async () => {
    expect(await second(first, [head, [...trig, 'Beta Synthetic']])).toBe(0);
  });
  it('STORY-108 a result row of a test the dictionary does not know', async () => {
    expect(await page2(['Beta Synthetic Index', '12', 'mg/dL', '1 - 20'])).toBe(0);
  });
  it('STORY-108 the patient without the day, and the day without the patient', async () => {
    expect(await page2(one), 'a line repeated from the first page').toBe(1);
    expect(await page2('Patient: Asha Rao', 'Lab No 123')).toBe(0);
    expect(await page2('Sample Date: 12-01-2026', 'Lab No 123')).toBe(0);
  });
  it('STORY-108 without a collection date, the page needs the report day', async () => {
    const reported = [one, 'Report Date: 12-01-2026'];
    expect(await second([...reported, head, chol], [...reported, head, trig])).toBe(1);
    expect(await second([...reported, head, chol], ['Patient: Asha Rao', 'Lab No 123', head, trig])).toBe(0);
  });
  it('STORY-108 a print date alone is no sample date', async () => {
    expect(await auto([one, 'Printed: 12-01-2026', head, chol])).toBe(0);
    expect(await auto([one, '12-01-2026', head, chol])).toBe(0);
    expect(await auto([one, 'Date: 12-01-2026', head, chol])).toBe(1);
  });
});
