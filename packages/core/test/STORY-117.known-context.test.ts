// STORY-117 STORY-108 (security re-test, 25 Dec 2026): a value is accepted without a check only when its context is POSITIVELY known: the sample, every line above it, its whole name and one patient.
// Each case is a real PDF made here (pdf-lib) and read by PDF.js, with the auto-accept switch ON. Synthetic strings only. docs/security/STORY-117_RETEST.md names the findings.
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PDFDocument, StandardFonts } from '@cantoo/pdf-lib';
import { describe, expect, it } from 'vitest';
import raw from '../src/extraction/thresholds.json' with { type: 'json' };
import { parseThresholds } from '../src/extraction/route.ts';
import { isColumnLine, isKnownHeading, isMethodLine, isPatientLine } from '../src/extraction/known-context.ts';
import { readLayouts } from '../src/extraction/values.ts';
import { textLayer } from './golden/harness.ts';

const ON = parseThresholds({ ...raw, autoAcceptOn: true });
type Cell = string | { t: string; x: number };
type Line = string | Cell[] | { at: string | Cell[]; gap: number };
const X = [40, 260, 340, 420, 500];
const dir = mkdtempSync(join(tmpdir(), 'fhr-known-'));
let files = 0;
/** The markers accepted without a check, and how many values were read at all. */
async function read(...pages: Line[][]) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const lines of pages) {
    const page = doc.addPage([600, 800]);
    let y = 30;
    for (const line of lines) {
      const spaced = typeof line === 'object' && !Array.isArray(line);
      const at = spaced ? line.at : line;
      y += spaced ? line.gap : 24;
      (Array.isArray(at) ? at : [at]).forEach((c, i) => { const t = typeof c === 'string' ? c : c.t; if (t !== '') page.drawText(t, { x: typeof c === 'string' ? X[i]! : c.x, y: 800 - y, size: 10, font }); });
    }
  }
  const path = join(dir, `${files++}.pdf`);
  writeFileSync(path, await doc.save());
  const layouts = (await textLayer({ pdf: path } as never)).map((p) => ({ ...p, images: [], invisibleText: false }));
  const values = (await readLayouts({ pages: layouts }, ON))?.values ?? [];
  return { read: values.length, accepted: values.filter((v) => v.verification_status === 'auto_accepted').map((v) => v.marker_code ?? '?') };
}

const ID: Line[] = ['Patient Name: Alpha Synthetic', 'Collected: 12-01-2026'];
const P = (...l: Line[]): Line[] => [...ID, ...l];
const HEAD = ['Test', 'Result', 'Unit', 'Reference Range'];
const row = (name: string, value: string, unit = 'mg/dL', range = '0 - 130'): Cell[] => [name, value, unit, range];
const NA = row('Sodium', '140', 'mmol/L', '136 - 145');
const NA_URINE_RANGE = row('Sodium', '140', 'mmol/L', '40 - 220');
const CR = row('Creatinine', '0.9', 'mg/dL', '0.6 - 1.2');
const CHOL = row('Total Cholesterol', '182', 'mg/dL', '125 - 200');
const TG = row('Triglycerides', '120', 'mg/dL', '40 - 150');
/** Values were read, and none of `markers` (or none at all) went in without a check. */
async function waits(pages: Line[][], markers?: string[], rows = 1) {
  const got = await read(...pages);
  expect(got.read, 'the case is read').toBeGreaterThanOrEqual(rows);
  expect(markers ? got.accepted.filter((a) => markers.includes(a)) : got.accepted).toEqual([]);
}

describe('STORY-117 controls: a known context is still accepted, so a hold below comes from the one line that differs', () => {
  const lab: Line[] = ['Example Diagnostics Lab', '12 Sample Road, Example City - 000000 | Phone 000-000-0000'];
  it.each<[string, Line[][], string[]]>([
    ['a plain table', [P(HEAD, NA)], ['NA']],
    ['letterhead, patient block and title', [[...lab, ...ID, 'Referred By: Dr. Example Referrer', 'BIOCHEMISTRY (SI UNITS)', HEAD, NA]], ['NA']],
    ['two tables, a known heading', [P(HEAD, NA, { at: 'LIPID PROFILE', gap: 40 }, HEAD, TG)], ['NA', 'TG']],
    ['two tables, two known words', [P(HEAD, NA, { at: 'Lipids and Glucose', gap: 40 }, HEAD, TG)], ['NA', 'TG']],
    ['a serum sample', [P('Sample: Serum', HEAD, NA)], ['NA']],
    ['a sample type in whole words', [P('Sample Type: Whole Blood EDTA', HEAD, NA)], ['NA']],
    ['sample date and number', [P('Sample ID: SYN-0001', 'Sample Received: 12-01-2026', HEAD, NA)], ['NA']],
    ['one date of birth and patient number on both pages', [P('Patient ID: SYN-0001', 'DOB: 01-02-1950', HEAD, NA), P('Patient ID: SYN-0001', 'DOB: 01-02-1950', HEAD, TG)], ['NA', 'TG']],
    ['two pages', [P(HEAD, CHOL), P(HEAD, TG)], ['CHOL_TOTAL', 'TG']],
  ])('STORY-117 %s', async (_, pages, wanted) => {
    expect((await read(...pages)).accepted.sort()).toEqual([...wanted].sort());
  });
});

// H-A: whatever is not read as blood holds. The range is a normal blood range, so the printed-range rule cannot be what holds these.
const SAMPLES = ['Sample: MSU', 'Sample: U', 'Sample: Cord blood', 'Specimen: Gastric juice', 'Specimen: Bile', 'Specimen: Vitreous humour', 'Specimen: Tears', 'Nature of specimen: Urine', 'Type of sample: MSU',
  'Sample Type MSU', 'Specimen XYZ', 'Sample=Urine', 'Sample: urine24h', 'Sample: Blood, Urine', 'Sample: Serum not received', 'Material: MSU', 'Sample Collected: MSU'];
const HEADINGS = ['Ur. Electrolytes', 'URINEBIOCHEMISTRY', 'U R I N E   B I O C H E M I S T R Y', 'Urines', 'Urine_Biochemistry', 'Bone marrow examination', 'SWEAT TEST', 'Spot sample', 'MSU', 'Container: MSU',
  'Random Urine', 'Biochemistry (Urine)', 'DIALYSIS FLUID'];

describe('STORY-117 H-A a sample that is not read as blood, and a heading that is not known, hold', () => {
  it.each([...SAMPLES, ...HEADINGS])('STORY-117 STORY-108 "%s" above the table', async (line) => {
    await waits([P(line, HEAD, NA)]);
  });
  it.each(['Specimen: Urine', 'Sample: MSU', 'Specimen: Bile'])('STORY-117 STORY-108 "%s" named only on the next page', async (line) => {
    await waits([P(HEAD, NA), P(line, { at: 'End of report', gap: 40 })]);
  });
  it('STORY-117 STORY-108 a sample named below the table, in cells, and in a column', async () => {
    await waits([P(HEAD, NA, { at: 'Specimen: MSU', gap: 40 })]);
    await waits([P(['Specimen', 'MSU'], HEAD, NA)]);
    await waits([P(['Type of sample', ':', 'MSU'], HEAD, NA)]);
    await waits([P(['Test', 'Result', 'Unit', 'Range', 'Specimen'], [...NA, 'MSU'])]);
  });
  // clinical (25 Dec 2026): the printed range cannot tell these from blood, so the sample and heading rules carry them. The ranges are synthetic and UNVERIFIED.
  const csfGlucose = row('Glucose Fasting', '60', 'mg/dL', '50 - 80');
  const urineChloride = row('Chloride', '120', 'mmol/L', '110 - 250');
  it.each(['Sample: LP tap', 'Specimen: Lumbar puncture', 'Sample: MSU', 'Specimen: Sweat', 'LP TAP RESULTS', 'Lumbar puncture', 'Ur. Chemistry', 'Neuro Workup', 'Sweat iontophoresis'])(
    'STORY-117 STORY-108 CSF glucose and urine chloride under "%s": none accepted', async (line) => {
      await waits([P(line, HEAD, csfGlucose, urineChloride)]);
      await waits([P(HEAD, CR, { at: line, gap: 40 }, HEAD, csfGlucose, urineChloride)], ['GLU_FASTING', 'CL']);
    });
  it.each([
    ['NA', 'Sodium', 'mmol/L', '40 - 220'], ['K', 'Potassium', 'mmol/L', '25 - 125'], ['CREAT', 'Creatinine', 'mg/dL', '20 - 320'],
  ])('STORY-117 STORY-108 second line: a printed range that is not possible for %s in blood holds it, with no sample named', async (code, name, unit, range) => {
    await waits([P(HEAD, row(name, code === 'CREAT' ? '1.0' : code === 'K' ? '30' : '140', unit, range))], [code]);
  });
});

describe('STORY-117 M-B a line above a table that is not a known heading holds the rows under it', () => {
  const OLD = ['Prev. Results', 'Prev Result', 'Previous', 'Prior Report', 'Old Report', 'Earlier values', 'Older results', 'Last year', '6 months ago', 'Before treatment', 'Pre-op', 'Baseline', 'First visit', 'Visit 1', 'Day 1',
    'Results as on 01/01/2025', '01/01/2025', 'January 2025', 'Jan-25', 'Year 2025', '2025', 'QC', 'QC Level 1', 'EQAS', 'Calibrator', 'Standard', 'Proficiency testing', 'Reference sample', 'Specimen report', 'Example',
    'Sample report', '2024-2025', 'Typical values', 'Target values', 'Demo', 'Dummy values', 'Repeat', 'Duplicate', 'Father', 'Wife', 'Results of the family member', 'Goals', 'Ideal values'];
  it.each(OLD)('STORY-117 STORY-108 between two tables: "%s"', async (line) => {
    await waits([P(HEAD, CHOL, { at: line, gap: 40 }, { at: HEAD, gap: 20 }, TG)], ['TG'], 2);
  });
  it.each(['Prev. Results', 'QC Level 1', 'January 2025', 'Older results'])('STORY-117 STORY-108 above the first table: "%s"', async (line) => {
    await waits([P(line, HEAD, TG)]);
  });
  it('STORY-117 STORY-108 the line at the foot of a page, the table on the next', async () => {
    await waits([P(HEAD, CHOL, { at: 'Prev. Results', gap: 40 }), P(HEAD, TG)], ['TG']);
    await waits([P(HEAD, CHOL, { at: 'QC Level 1', gap: 40 }), P('Lipid Profile', HEAD, TG)], ['TG']);
  });
});

describe('STORY-117 H-B a neighbouring text that may be part of the name, and is not explained, holds', () => {
  const chol = row('Cholesterol', '110');
  it.each([36, 40, 48, 90])('STORY-117 STORY-108 "LDL" %i pt above with nothing between', async (gap) => {
    await waits([P(HEAD, { at: 'LDL', gap: 40 }, { at: chol, gap })]);
  });
  it.each([52, 70, 90, 120])('STORY-117 STORY-108 "LDL" above and "HDL" below, indented to x=%i', async (x) => {
    await waits([P(HEAD, { at: [{ t: 'LDL', x }], gap: 30 }, { at: chol, gap: 12 })]);
    await waits([P(HEAD, chol, { at: [{ t: 'HDL', x }], gap: 12 })]);
  });
  it.each(['H D L', 'Bad', 'Good', 'Low Density', 'Non', 'Direct'])('STORY-117 STORY-108 "%s" over "Cholesterol"', async (half) => {
    await waits([P(HEAD, { at: half, gap: 30 }, { at: chol, gap: 12 })]);
  });
  it('STORY-117 STORY-108 across a page break, in both orders', async () => {
    // the second page has its own table head and no other line, so only the name at the foot of page 1 can hold it
    expect((await read(P(HEAD, TG, { at: 'LDL', gap: 550 }), P(HEAD, row('Cholesterol', '110')))).accepted).toEqual(['TG']);
    const got = await read(P(HEAD, { at: row('Cholesterol,', '52', 'mg/dL', '40 - 60'), gap: 600 }), P('HDL', HEAD, TG));
    expect(got.accepted.filter((a) => a !== 'TG')).toEqual([]);
  });
  it('STORY-117 STORY-108 dashboard cards with a second line in the card', async () => {
    const cards = (first: string, second: string) => P({ at: [{ t: first, x: 40 }, { t: 'Triglycerides', x: 300 }], gap: 40 }, { at: [{ t: second, x: 40 }], gap: 12 }, { at: [{ t: '52', x: 40 }, { t: '120', x: 300 }], gap: 14 },
      { at: [{ t: 'mg/dL', x: 40 }, { t: 'mg/dL', x: 300 }], gap: 12 }, { at: [{ t: 'Ref:', x: 40 }, { t: '40 - 60', x: 70 }, { t: 'Ref:', x: 300 }, { t: '40 - 150', x: 330 }], gap: 12 });
    for (const [a, b] of [['Cholesterol,', 'HDL'], ['LDL', 'Cholesterol']] as const) await waits([cards(a, b)], ['CHOL_TOTAL', 'HDL_C', 'LDL_C']);
  });
});

describe('STORY-117 M-A one name with two dates of birth or two patient numbers is two people', () => {
  it.each([['DOB: 01-02-1950', 'DOB: 03-04-1985'], ['Date of Birth: 01-02-1950', 'Date of Birth: 01-02-1951'], ['Patient ID: SYN-0001', 'Patient ID: SYN-0002'], ['UHID: 100001', 'UHID: 100002'], ['MRN: A1', 'MRN: A2']])(
    'STORY-117 STORY-108 "%s" then "%s": nothing accepted', async (a, b) => {
      await waits([P(a, HEAD, CHOL), P(b, HEAD, TG)]);
    });
});

describe('STORY-117 M-A a second person named beside the patient holds: a line that is not known', () => {
  it.each(['Pt: Beta Synthetic', 'Name & Age: Beta Synthetic / 45', 'Customer Name: Beta Synthetic', 'Member: Beta Synthetic', 'Report for Beta Synthetic', 'Dear Beta Synthetic,', 'Donor: Beta Synthetic', 'Sample of Beta Synthetic',
    'Test done for Beta Synthetic', 'Insured Name: Beta Synthetic', 'Beta', 'beta synthetic', 'Beta Synthetic, 45, F'])('STORY-117 STORY-108 page 2 names the patient and "%s"', async (line) => {
    await waits([P(HEAD, CHOL), ['Patient Name: Alpha Synthetic', line, 'Collected: 12-01-2026', HEAD, TG]], ['TG']);
  });
});

describe('STORY-117 M-B a page with no result row holds the pages after it, when its line is not known', () => {
  const table = (...above: Line[]) => P(...above, HEAD, TG);
  it.each(['Prev. Results', 'Older results', 'QC Level 1', 'January 2025', 'Baseline'])('STORY-117 STORY-108 a divider page "%s" between two tables, and before the first', async (line) => {
    await waits([P(HEAD, CHOL), [line], table()], ['TG']);
    await waits([[line], table()]);
    await waits([P(HEAD, CHOL), [line], P({ at: HEAD, gap: 40 }, TG), table()], ['TG']);
  });
  it.each(['Lipid Profile', 'Sample Type: Serum'])('STORY-117 the hold ends where "%s" is printed above the page\'s own table (the lead\'s rule)', async (heading) => {
    expect((await read(P(HEAD, CHOL), ['Prev. Results'], table(heading))).accepted).toContain('TG');
  });
  it('STORY-117 a heading that names no tests does not end it', async () => {
    await waits([P(HEAD, CHOL), ['Prev. Results'], table('Test Report')], ['TG']);
  });
  it('STORY-117 a cover page keeps working, also when the next table has no heading', async () => {
    const cover: Line[] = ['Example Diagnostics Lab', '12 Sample Road, Example City - 000000 | Phone 000-000-0000', 'Annual Health Check Report', 'Prepared for: Alpha Synthetic', 'Confidential'];
    expect((await read(cover, table())).accepted).toEqual(['TG']);
  });
});

describe('STORY-117 H-A a sentence that says what the sample is or was of', () => {
  const OTHER = ['This sample was gastric juice from the ward', 'This sample was gastric juice from the ward.', 'The specimen was MSU.', 'The material examined was synovial.', 'Specimen received: Bile', 'Sample of MSU received in the laboratory',
    'The sample received was not blood.', 'The sample received at the laboratory was gastric juice.', 'Sample collected at the ward from a gastric tube', 'This report is for the sample that was', 'Sample: received from the ward'];
  it.each(OTHER)('STORY-117 STORY-108 "%s", below the table and on another page', async (line) => {
    await waits([P(HEAD, NA, { at: line, gap: 40 })]);
    await waits([P(HEAD, NA), P(line)]);
  });
  // the standard sentences of Indian laboratory reports that name no sample (shapes authored from ordinary wording; how often each is printed is not verified)
  const STANDARD = ['Results relate only to the sample received.', 'The results relate only to the sample(s) tested.', 'Results pertain to the samples received only.', 'Sample collected at: Andheri Collection Centre',
    'Sample collected at home', 'Sample processed at: Central Laboratory, Pune', 'Samples were received and processed by the laboratory.', 'Sample stability, transport and collection notes apply.',
    'Test results depend on the quality of the sample received.', 'Sample not collected by our laboratory.', 'Sample received in good condition', 'Please send a repeat sample if results are unexpected.', 'The serum sample was processed by the laboratory.'];
  it.each(STANDARD)('STORY-117 "%s" holds nothing, below the table or on another page', async (line) => {
    expect((await read(P(HEAD, NA, { at: line, gap: 40 }))).accepted).toEqual(['NA']);
    expect((await read(P(HEAD, NA), P(line))).accepted).toEqual(['NA']);
  });
});

describe('STORY-117 H-A M-B a label or a laboratory name carries no heading of another section past the rule', () => {
  it.each(['Report ID: Urine Lab', 'Date: Prev. Results Lab', 'Report ID: Prev Results', 'Age: Previous', 'Date: last year', 'Sex: QC', 'Referred by: Prev Results', 'Lab No: Older values', 'Collected: Before treatment',
    'Patient Name: Older Results', 'Previous Lab', 'Reference Lab', 'Outside Lab', 'Prev. Results Lab', 'Old Records Clinic'])('STORY-117 STORY-108 "%s" right above a table', async (line) => {
    await waits([P(line, HEAD, NA)]);
    await waits([P(HEAD, CHOL, { at: line, gap: 40 }, { at: HEAD, gap: 20 }, TG)], ['TG'], 2);
  });
  it.each(['Report ID: SYN-0001 Date: 12-01-2026', 'Age / Sex: 45 Y / Male', 'Referred By: Dr. Example Referrer', 'Collected on 12/01/2026'])('STORY-117 "%s" is still the patient block', async (line) => {
    expect((await read(P(line, HEAD, NA))).accepted).toEqual(['NA']);
  });
});

describe('STORY-117 controls for the exemptions (qa-lead)', () => {
  it('STORY-117 a titled heading of no panel, far above a row, holds nothing', async () => {
    expect((await read(P(HEAD, { at: 'Kidney Investigations Summary', gap: 40 }, { at: CHOL, gap: 60 }))).accepted).toEqual(['CHOL_TOTAL']);
  });
  it('STORY-117 a long footer sentence holds no later page', async () => {
    const footer = 'This report is an electronically generated document and needs no signature of any person.';
    expect((await read(P(HEAD, CHOL, { at: footer, gap: 40 }), P(HEAD, TG))).accepted.sort()).toEqual(['CHOL_TOTAL', 'TG']);
  });
  it('STORY-117 dashboard cards with nothing odd are accepted', async () => {
    const cards = P({ at: [{ t: 'Total Cholesterol', x: 40 }, { t: 'Triglycerides', x: 300 }], gap: 40 }, { at: [{ t: '182', x: 40 }, { t: '120', x: 300 }], gap: 14 },
      { at: [{ t: 'mg/dL', x: 40 }, { t: 'mg/dL', x: 300 }], gap: 12 }, { at: [{ t: 'Ref:', x: 40 }, { t: '125 - 200', x: 70 }, { t: 'Ref:', x: 300 }, { t: '40 - 150', x: 330 }], gap: 12 });
    expect((await read(cards)).accepted.sort()).toEqual(['CHOL_TOTAL', 'TG']);
  });
  it('STORY-117 a line in the range column under a row does not hold the next row', async () => {
    expect((await read(P(HEAD, CHOL, { at: [{ t: 'Adults', x: 420 }], gap: 12 }, { at: TG, gap: 30 }))).accepted).toContain('TG');
  });
});

describe('STORY-117 H-A a material named by another label, or alone on a line', () => {
  it.each(['Source: Bile', 'Fluid: Bile', 'Body Fluid: Bile', 'Fluid Type: Bile', 'Type of fluid: Bile', 'Nature of material: Bile', 'Source of sample: Bile', 'Sample Source: Bile', 'Site: Stomach', 'Site of collection: Knee joint',
    'Source - Bile', 'CSF', 'Urine', 'Pleural Fluid', 'ASCITIC FLUID', 'Synovial Fluid', 'Stool'])('STORY-117 STORY-108 "%s" below the table and on the next page', async (line) => {
    await waits([P(HEAD, NA, { at: line, gap: 40 })]);
    await waits([P(HEAD, NA), P(line)]);
  });
  it.each(['Source: Serum', 'Reference source: national guideline', 'Website: www.example.test', 'Open 24 Hours'])('STORY-117 "%s" holds nothing below the table or on the next page', async (line) => {
    expect((await read(P(HEAD, NA, { at: line, gap: 40 }))).accepted).toEqual(['NA']);
    expect((await read(P(HEAD, NA), P(line))).accepted).toEqual(['NA']);
  });
  // on the table's own page such a comment holds as before (security N1); it does not hold the file
  it.each(['Urine culture advised.', 'Please repeat with a urine examination if symptoms persist.'])('STORY-117 the comment "%s" on another page holds nothing', async (line) => {
    expect((await read(P(HEAD, NA), P(line))).accepted).toEqual(['NA']);
  });
});

describe('STORY-117 M-A every way a patient number is labelled is compared', () => {
  const two = (a: string, b: string) => read(P(a, HEAD, CHOL), P(b, HEAD, TG));
  it.each([['UHID No: 1001', 'UHID No: 1002'], ['UHID No. 1001', 'UHID No. 1002'], ['UHID/IP No: 1001', 'UHID/IP No: 1002'], ['Patient ID No: 1001', 'Patient ID No: 1002'], ['MRN No: 1001', 'MRN No: 1002'],
    ['UHID : AB.1001', 'UHID : AB.1002'], ['PID: 1001', 'PID: 1002'], ['Pat. ID: 1001', 'Pat. ID: 1002'], ['UHID: 100 001', 'UHID: 100 002'], ['UHID No: 1001', 'MRN: 1002']])(
    'STORY-117 STORY-108 "%s" then "%s": nothing accepted', async (a, b) => {
      await waits([P(a, HEAD, CHOL), P(b, HEAD, TG)], undefined, 2);
    });
  it.each([['UHID No: 1001', 'UHID No: 1001'], ['UHID/IP No: 1001', 'UHID No. 1001'], ['UHID: AB-1001', 'UHID No: AB 1001'], ['MRN No:1001', 'MRN No : 1001'], ['Patient ID No: AB/1001', 'Patient ID: AB1001']])(
    'STORY-117 one number, "%s" and "%s", holds nothing', async (a, b) => {
      expect((await two(a, b)).accepted.sort()).toEqual(['CHOL_TOTAL', 'TG']);
    });
});

// What an ordinary report prints (security re-test, 25 Dec 2026). Each form is a whole line; its twin says one thing more and still holds. The forms are UNVERIFIED (known-context.ts).
describe('STORY-117 the ordinary lines of a report hold nothing, and their twins still hold', () => {
  const both = async (pages: Line[][]) => expect((await read(...pages)).accepted.sort()).toEqual(['CHOL_TOTAL', 'TG']);
  const above = (line: string): Line[][] => [P(line, HEAD, CHOL, TG)];
  const between = (line: string): Line[][] => [P(HEAD, CHOL, { at: line, gap: 40 }, { at: HEAD, gap: 20 }, TG)];
  it.each<[string, string]>([
    ['Final Report', 'Previous Final Report'], ['FINAL TEST REPORT', 'Old Final Report'], ['Report Status: Final', 'Report Status: Previous'], ['Status : Final', 'Status: Final Urine'],
    ['NABL Accredited', 'NABL Accredited Urine Lab'], ['NABL Accredited Laboratory', 'NABL Accredited Previous'], ['ISO 9001:2015 Certified', 'ISO 9001:2015 Certified Fluid Lab'],
    
    ['This is a computer generated report.', 'This is a computer generated report of last year.'], ['Partial reproduction of this report is not permitted.', 'Partial reproduction of the previous report is not permitted.'],
    ['Kindly correlate clinically.', 'Kindly correlate with the previous report.'], ['Haemolysed samples may affect results.', 'Haemolysed urine samples may affect results.'],
    ['Haemolysed or lipaemic samples may interfere with the result.', 'Haemolysed fluid samples may interfere with the result.'],
    ['Method: CHOD-PAP', 'Method: Urine CHOD-PAP'], ['Method : Enzymatic', 'Method: Fluid'], ['(Method: GPO-PAP)', '(Method: GPO-PAP, old)'], ['Enzymatic Colorimetric', 'Enzymatic Urine'], ['CHOD-PAP', 'CHOD-PAP 2025'],
  ])('STORY-117 "%s" holds nothing, "%s" holds', async (line, twin) => {
    await both(above(line));
    await both(between(line));
    await waits(above(twin), ['CHOL_TOTAL']);
    await waits(between(twin), ['TG'], 2);
  });
  // labels of the patient block are read above the first table only: between two panels a new number may be a new sample
  it.each<[string, string]>([['Barcode No: 100001', 'Barcode No: Urine'], ['Bill No: 2001', 'Bill No: Previous'], ['Processed At: City Diagnostics Lab', 'Processed At: Previous Results Lab']])(
    'STORY-117 "%s" above the table holds nothing, "%s" holds', async (line, twin) => {
      await both(above(line));
      await waits(above(twin), ['CHOL_TOTAL']);
      await waits(between(line), ['TG'], 2);
    });
  it.each(['CHOD-PAP', 'Method: Enzymatic', '(Method: CHOD-PAP)', 'Photometry'])('STORY-117 the method line "%s" under each row holds neither', async (line) => {
    await both([P(HEAD, CHOL, { at: [{ t: line, x: 46 }], gap: 14 }, { at: TG, gap: 22 }, { at: [{ t: line, x: 46 }], gap: 14 })]);
  });
  it.each(['Direct', 'Calculated', 'Free', 'Indirect'])('STORY-117 "%s" alone is no method line: it may be half of a name, and holds', async (half) => {
    await waits([P(HEAD, { at: half, gap: 30 }, { at: row('Bilirubin', '0.8', 'mg/dL', '0.3 - 1.2'), gap: 12 })]);
  });
  it('STORY-117 an address with its PIN under the laboratory holds nothing; one with a date word does', async () => {
    const at = (address: string): Line[][] => [['City Diagnostics', address, ...ID, HEAD, CHOL, TG]];
    await both(at('12 Example Road, Pune 411001'));
    await waits(at('Last year, Example Road, Pune 411001'));
    await waits(at('Urine counter, Example Road, Pune 411001'));
  });
  // left holding on purpose: a slogan can say anything, and the word behind "Centre:" can be anything
  it.each(['Care you can trust', 'Centre: Example'])('STORY-117 "%s" is not a known line and holds', async (line) => {
    await waits([P(line, HEAD, CHOL, TG)]);
  });
});

// Security M-B2 (25 Dec 2026): ONE KNOWN PART NEVER MAKES THE WHOLE LINE KNOWN. For every recogniser: a line with something unknown in it holds, and its twin without it is accepted.
describe('STORY-117 a line is known only when everything on it is known', () => {
  const both = async (pages: Line[][]) => expect((await read(...pages)).accepted.sort()).toEqual(['CHOL_TOTAL', 'TG']);
  const above = (line: string | Cell[]): Line[][] => [[line, ...ID, HEAD, CHOL, TG]];
  const patient = (line: string | Cell[]): Line[][] => [P(line, HEAD, CHOL, TG)];
  const between = (line: string | Cell[]): Line[][] => [P(HEAD, CHOL, { at: line, gap: 40 }, { at: HEAD, gap: 20 }, TG)];

  it('STORY-117 a known heading beside a blood label holds nothing', async () => {
    await both(patient([{ t: 'Lipid Profile', x: 40 }, { t: 'Sample: Serum', x: 300 }]));
  });
  describe('STORY-117 M-B2 a blood sample label beside a heading that is not known', () => {
    const HEADINGS = ['Prev. Results', 'QC Level 1', 'January 2025', 'Earlier values', 'Old record'];
    const LABELS_SAID = ['Sample: Serum', 'Specimen: Whole Blood', 'Sample Type: Plasma', 'Sample Date: 12-01-2026'];
    it.each(HEADINGS)('STORY-117 "%s" beside or before any blood label holds', async (heading) => {
      for (const label of LABELS_SAID) {
        for (const line of [[{ t: heading, x: 40 }, { t: label, x: 300 }], `${heading}     ${label}`, `${label}     ${heading}`, `${label}. ${heading}`]) {
          await waits(patient(line), ['CHOL_TOTAL']);
          await waits(between(line), ['TG'], 2);
        }
      }
    }, 60000);
    it.each(LABELS_SAID)('STORY-117 "%s" alone is accepted', async (label) => {
      await both(patient(label));
      await both(between(label));
    });
  });

  it.each<[string, string]>([
    // a standard sentence with a second sentence or cell
    ['Haemolysed samples may affect results.', 'Haemolysed samples may affect results. Previous results'],
    ['Results relate only to the sample received.', 'Prev. Results. Results relate only to the sample received.'],
    ['Results relate only to the sample received.', 'Results relate only to the sample received. | QC Level 1'],
    ['Results relate only to the sample received.', 'Prev results Sample: Serum. Results relate only to the sample received.'],
    ['Sample collected at the lab.', 'Sample collected at the previous visit.'],
    ['Sample Date: 12-01-2026', 'Sample Date: 2 years old results'],
    ['Sample ID: AB 1001', 'Sample ID: 1001 old results'],
    ['Results relate only to the sample received.', '2019  Results relate only to the sample received.'],
    ['Results relate only to the sample received.', 'Visit 1  Results relate only to the sample received.'],
    ['Barcode No: AB123', 'Barcode No: BILE123'],
    ['12 MG Road, Pune 411001', '2019, Main Road, Pune 411001'],
    ['12 MG Road, Pune 411001', '12, MG Road, Pune Mrs. Beta Synthetic 411001'],
    ['12 MG Road, Pune 411001', '12, MG Road, Pune Bile juice 411001'],
    ['12 MG Road, Pune 411001', '12, MG Road, Pune for Beta Synthetic 411001'],
    ['Barcode No: 12345678', 'Barcode No: 12345678 2019'],
    ['Processed At: City Path Lab', 'Processed At: QC Path Lab'],
    // a page number
    ['City Diagnostics Lab | Page 1 of 1', 'Prev. Results Page 1 of 1'],
    ['Page 1 of 1', 'QC Level 1 | Page 1 of 1'],
    // a way to reach someone
    ['City Diagnostics Lab | www.citylab.example', 'Prev. Results www.citylab.example'],
    ['help@citylab.example', 'Prev. Results help@citylab.example'],
    ['Phone: 020 12345678', 'QC Level 1 Phone: 020 12345678'],
    // an address
    ['12 MG Road, Pune 411001', 'Earlier visit, MG Road, Pune 411001'],
    ['Shop 4, MG Road, Pune 411001', 'Beta Synthetic, 12 MG Road, Pune 411001'],
    // a signature
    ['Dr. Asha Rao, MD Pathology', 'Dr. Previous Results MD'],
    ['Dr. Asha Rao MD', 'Dr. Asha Rao MD Old Values'],
    // the laboratory's name
    ['City Diagnostics Lab', 'Prev. Results | City Diagnostics Lab'],
    ['City Diagnostics Lab', 'City Diagnostics Lab | Prev. Results'],
    ['City Diagnostics Lab', 'January 2025 City Diagnostics Lab'],
    ['City Diagnostics Lab', 'QC Level 1 City Diagnostics Lab'],
    ['Desirable: < 150 mg/dL', 'Control Desirable: < 150 mg/dL'],
    // the patient's block
    ['Barcode No: AB 12345678', 'Barcode No: 12345678 Last year'],
    ['Lab Name: City Diagnostics Lab', 'Lab Name: Previous Results Lab'],
    ['Referred by: Dr. Meena Iyer', 'Referred by: Dr. Last Visit'],
    // letters no recogniser reads
    ['Lipid Profile', 'Lipid Profile \u00e9ski'],
    ['Method: Enzymatic', 'Method: Enzymatic \u00e9ski'],
    ['Final Report', 'Final Report \u00e9ski'],
  ])('STORY-117 "%s" holds nothing above the table, "%s" holds', async (line, twin) => {
    await both(patient(line));
    await waits(patient(twin), ['CHOL_TOTAL']);
  }, 30000);
  it('STORY-117 the laboratory, its address and its telephone on one line above the patient hold nothing', async () => {
    await both(above('City Diagnostics Lab | 12 MG Road, Pune 411001 | Phone: 020 12345678'));
    await waits(above('Old record | 12 MG Road, Pune 411001 | Phone: 020 12345678'), ['CHOL_TOTAL']);
  });
  it('STORY-117 words in another script are unread: isKnownHeading, the column head, the method and the patient block refuse them', () => {
    const hindi = '\u092a\u0941\u0930\u093e\u0928\u093e';
    for (const [known, line] of [[isKnownHeading, 'Lipid Profile'], [isColumnLine, 'Test Result Unit'], [isMethodLine, 'Method: CHOD'], [(t: string) => isPatientLine(t, []), 'Age: 45 Years']] as const) {
      expect(known(line)).toBe(true);
      expect(known(`${line} ${hindi}`)).toBe(false);
    }
  });
  it('STORY-117 a table head is read cell by cell: a column of an earlier result holds, the usual heads do not', async () => {
    await both([P(['Test', 'Result', 'Unit', 'Bio. Ref. Range'], CHOL, TG)]);
    await waits([P(['Test', 'Result', 'Unit', 'Reference Range', 'Prev. Result'].map((t, i) => ({ t, x: [40, 260, 340, 420, 520][i]! })), CHOL, TG)], ['CHOL_TOTAL']);
  });
  it('STORY-117 a note under a row holds nothing; one that speaks of other results holds the rows below', async () => {
    const note = (t: string): Line[][] => [P(HEAD, CHOL, { at: [{ t, x: 46 }], gap: 12 }, { at: TG, gap: 22 })];
    await both(note('Method: Direct'));
    await waits(note('(previous results below)'), ['TG'], 2);
  });
  it('STORY-117 patient numbers behind two groups of letters are compared', async () => {
    await waits([P('UHID No: AB CD 1001', HEAD, CHOL), P('UHID No: AB CD 1002', HEAD, TG)], undefined, 2);
    await both([P('UHID No: AB CD 1001', HEAD, CHOL), P('UHID No: AB CD 1001', HEAD, TG)]);
  });
  it.each(['HOSPITAL', 'CITYLABS'])('STORY-117 patient numbers that start with %s are compared', async (prefix) => {
    await waits([P(`UHID: ${prefix}1001`, HEAD, CHOL), P(`UHID: ${prefix}1002`, HEAD, TG)], undefined, 2);
    await both([P(`UHID: ${prefix}1001`, HEAD, CHOL), P(`UHID: ${prefix}1001`, HEAD, TG)]);
  });
});

// The principle, not the list: words nobody wrote down. A seeded generator, so a failure names a case that can be run again.
describe('STORY-117 generated: no unknown sample word and no unknown heading is accepted', () => {
  let seed = 117;
  const next = (n: number): number => { seed = (seed * 48271) % 2147483647; return seed % n; };
  const word = (): string => Array.from({ length: 3 + next(7) }, (_, i) => (i % 2 ? 'aeiou'[next(5)]! : 'bcdfghjklmnpqrstvz'[next(18)]!)).join('');
  const cap = (w: string): string => w[0]!.toUpperCase() + w.slice(1);
  const phrase = (): string => {
    const w = cap(word());
    return [w, `${w} ${word()}`, w.toUpperCase(), `${w} Results`, `Serum ${w}`, `${w} Profile`, `Biochemistry - ${w}`][next(7)]!;
  };
  const labels = ['Sample: ', 'Specimen: ', 'Sample Type: ', 'Nature of specimen: ', 'Specimen ', 'Sample - ', 'Material: '];
  const bloodAnd = (w: string): string => [w, cap(w), `${cap(w)} blood`, `Serum ${w}`, `${w} plasma`][next(5)]!;
  it.each(Array.from({ length: 40 }, () => `${labels[next(labels.length)]}${bloodAnd(word())}`))('STORY-117 STORY-108 sample line "%s", before or after its table', async (line) => {
    await waits([next(2) ? P(line, HEAD, NA) : P(HEAD, NA, { at: line, gap: 40 })]);
  });
  it.each(Array.from({ length: 40 }, phrase))('STORY-117 STORY-108 heading "%s", above the first table and between two', async (line) => {
    await waits([P(line, HEAD, NA_URINE_RANGE.slice(0, 3).concat('136 - 145'))]);
    await waits([P(HEAD, CHOL, { at: line, gap: 40 }, { at: HEAD, gap: 20 }, TG)], ['TG'], 2);
  });
});
