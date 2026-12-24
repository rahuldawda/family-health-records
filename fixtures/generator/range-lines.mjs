// STORY-108: synthetic digital PDFs where the printed reference range takes more than one line, with controls. Only the value line's words are stored, ending in "…" when the range goes on. Rule: docs/clinical/range-scale-mismatch.md.
// Deterministic: fixed PDF dates, no clock, random or network input. No real person, lab or report.
// Run: npm ci && node range-lines.mjs [--out <dir>]   (default: ../range-lines)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PDFDocument, StandardFonts } from 'pdf-lib';

const here = path.dirname(fileURLToPath(import.meta.url));
const argOut = process.argv.indexOf('--out');
const outRoot = path.resolve(argOut > 0 ? process.argv[argOut + 1] : path.join(here, '..', 'range-lines'));
const DATE = new Date('2026-01-01T00:00:00Z');
const PH = 842;

// a line of the table: [y, name, value, unit, range]. '' prints nothing in that column.
const row = (y, name, value, unit, range) => [y, name, value, unit, range];
const under = (y, range) => [y, '', '', '', range];
// what is expected of one value: the stored range text, its bounds, whether it is held as a range that goes on, its status and its routing
const v = (marker_code, value_text, ref_range_text, goes_on, routing = 'pending', ref_low = null, ref_high = null, status = 'no_range') => ({ marker_code, value_text, ref_range_text, ref_low, ref_high, range_continues: goes_on, status, routing });

const TIERS = ['Desirable: below 200 mg/dL', 'Borderline high: 200 - 239 mg/dL', 'High: 240 and above mg/dL'];
const LONG = ['Desirable: below 200 mg/dL', 'Borderline: 200 - 219 mg/dL', 'Borderline high: 220 - 239 mg/dL', 'Moderate risk: 240 - 259 mg/dL', 'High risk: 260 - 279 mg/dL', 'High: 280 - 299 mg/dL', 'Very high: 300 - 319 mg/dL', 'Very high risk: 320 and above mg/dL'];

export const CASES = [
  {
    id: 'rl01-two-sex-lines', what: 'male and female on two lines', pages: [[row(172, 'Hemoglobin', '13.5', 'g/dL', 'Male: 13.0 - 17.0'), under(185, 'Female: 12.0 - 15.0')]],
    values: [v('HGB', '13.5', 'Male: 13.0 - 17.0\u2026', true)],
  },
  {
    id: 'rl02-three-tiers', what: 'three tiers, the first read as words only; the result right under them cannot be told apart from a fourth line', pages: [[row(172, 'Total Cholesterol', '210', 'mg/dL', 'Desirable: < 200'), under(185, 'Borderline: 200 - 239'), under(198, 'High: >= 240'), row(214, 'Triglycerides', '120', 'mg/dL', '< 150')]],
    values: [v('CHOL_TOTAL', '210', 'Desirable: < 200\u2026', true), v('TG', '120', '< 150\u2026', true)],
  },
  {
    id: 'rl03-comment-under-range', what: 'a comment right under the range is not joined', pages: [[row(172, 'HDL Cholesterol', '45', 'mg/dL', '> 40'), under(185, 'Interpret with history')]],
    values: [v('HDL_C', '45', '> 40\u2026', true)],
  },
  {
    id: 'rl04-next-row-without-value', what: 'the next row prints a range and no value: nothing of it is joined', pages: [[row(172, 'Hemoglobin', '13.5', 'g/dL', 'Male: 13.0 - 17.0'), row(185, 'ESR', '', '', '0 - 20')]],
    // (the name line under it also holds the marker, a rule that was there before: it may be the rest of a split name)
    values: [v(null, '13.5', 'Male: 13.0 - 17.0', true)],
  },
  {
    id: 'rl05-page-break', what: 'the second line is on the next page: the first line alone is not the limit', pages: [[row(760, 'Hemoglobin', '13.5', 'g/dL', '13.0 - 17.0')], [under(172, 'Female: 12.0 - 15.0')]],
    values: [v('HGB', '13.5', '13.0 - 17.0\u2026', true)],
  },
  {
    id: 'rl14-page-break-star', what: 'a "*" read against limits that the page break takes away gives no letter', pages: [[row(760, 'Hemoglobin', '12.5 *', 'g/dL', '13.0 - 17.0')], [under(172, 'Female: 12.0 - 15.0')]],
    values: [v('HGB', '12.5', '13.0 - 17.0\u2026', true)],
  },
  {
    id: 'rl06-longer-than-200', what: 'more lines than the stored text can hold', pages: [[row(172, 'Total Cholesterol', '210', 'mg/dL', LONG[0]), ...LONG.slice(1).map((t, i) => under(185 + i * 13, t))]],
    values: [v('CHOL_TOTAL', '210', `${LONG[0]}\u2026`, true)],
  },
  {
    id: 'rl07-limit-then-band', what: 'a first line read as a limit, then a band', pages: [[row(172, 'Total Cholesterol', '210', 'mg/dL', 'below 200'), under(185, '200 - 239 Borderline high'), under(198, '240 and above High')]],
    values: [v('CHOL_TOTAL', '210', 'below 200\u2026', true)],
  },
  {
    id: 'rl08-tiers-with-units', what: 'every band prints its unit', pages: [[row(172, 'Total Cholesterol', '210', 'mg/dL', TIERS[0]), under(185, TIERS[1]), under(198, TIERS[2])]],
    values: [v('CHOL_TOTAL', '210', `${TIERS[0]}\u2026`, true)],
  },
  {
    id: 'rl09-next-row-without-range', what: 'the next result prints no range on its own line: the line above it may be its own, so nothing is joined', pages: [[row(172, 'Total Cholesterol', '210', 'mg/dL', '< 200'), under(185, 'High: > 240'), row(198, 'Triglycerides', '120', 'mg/dL', ''), under(211, 'Desirable < 150')]],
    values: [v('CHOL_TOTAL', '210', '< 200\u2026', true), v('TG', '120', null, false)],
  },
  {
    id: 'rl10-centred-ranges', what: 'the next range is centred on its value: its upper line is not joined to the row above', pages: [[row(172, 'Hemoglobin', '13.5', 'g/dL', '13.0 - 17.0'), under(185, 'Male: 4.5 - 5.5'), row(198, 'RBC Count', '5.0', 'million/cumm', ''), under(211, 'Female: 3.8 - 4.8')]],
    values: [v('HGB', '13.5', '13.0 - 17.0\u2026', true), v('RBC', '5.0', null, false)],
  },
  {
    id: 'rl11-three-centred-lines', what: 'a centred range whose middle line is on the value line: neither row gets a range that looks whole', pages: [[row(172, 'Hemoglobin', '13.5', 'g/dL', '13.0 - 17.0'), under(185, 'Male: 4.5 - 5.5'), row(198, 'RBC Count', '5.0', 'million/cumm', 'Female: 3.8 - 4.8'), under(211, 'Child: 4.0 - 5.2')]],
    values: [v('HGB', '13.5', '13.0 - 17.0\u2026', true), v('RBC', '5.0', 'Female: 3.8 - 4.8\u2026', true)],
  },
  {
    id: 'rc03-bracket-name-below', what: 'control: a result whose name starts with a bracket leaves the limit of the row above', pages: [[row(172, 'Hemoglobin', '13.5', 'g/dL', '13.0 - 17.0'), row(185, '(Calculated) LDL Cholesterol', '90', 'mg/dL', 'Desirable < 100')]],
    values: [v('HGB', '13.5', '13.0 - 17.0', false, 'auto_accepted', 13, 17, 'in_range'), v(null, '90', 'Desirable < 100', false)],
  },
  {
    id: 'rl12-word-in-value-column', what: 'a word in the value column on a band line does not end the look', pages: [[row(172, 'Total Cholesterol', '210', 'mg/dL', '< 200'), row(185, '', '(Calculated)', '', 'High: > 240')]],
    values: [v('CHOL_TOTAL', '210', '< 200\u2026', true)],
  },
  {
    id: 'rl13-band-above', what: 'the printed range begins on the line above the value', pages: [[under(172, 'Male:'), row(185, 'Hemoglobin', '13.5', 'g/dL', '12.0 - 15.0')]],
    values: [v('HGB', '13.5', '12.0 - 15.0\u2026', true)],
  },
  {
    id: 'rc04-name-line-settles', what: 'control: the name line of the next test comes before its bands', pages: [[row(172, 'Hemoglobin', '13.5', 'g/dL', '13.0 - 17.0'), row(188, 'Total Cholesterol', '', '', ''), under(204, 'Desirable: < 200')]],
    // (the name line under it also holds the marker: it may be the rest of a split name)
    values: [v(null, '13.5', '13.0 - 17.0', false, 'pending', 13, 17, 'in_range')],
  },
  {
    id: 'rc01-one-line-words', what: 'control: one line of words, then another result', pages: [[row(172, 'Total Cholesterol', '180', 'mg/dL', 'Desirable: < 200'), row(185, 'Triglycerides', '120', 'mg/dL', '< 150')]],
    values: [v('CHOL_TOTAL', '180', 'Desirable: < 200', false), v('TG', '120', '< 150', false, 'auto_accepted', null, 150, 'in_range')],
  },
  {
    id: 'rc02-one-line-limits', what: 'control: two results with one-line ranges', pages: [[row(172, 'Hemoglobin', '13.5', 'g/dL', '13.0 - 17.0'), row(185, 'HDL Cholesterol', '45', 'mg/dL', '> 40')]],
    values: [v('HGB', '13.5', '13.0 - 17.0', false, 'auto_accepted', 13, 17, 'in_range'), v('HDL_C', '45', '> 40', false, 'auto_accepted', 40, null, 'in_range')],
  },
];

async function build(k) {
  const pdf = await PDFDocument.create({ updateMetadata: false });
  pdf.setTitle(k.id); pdf.setProducer('fixtures-generator'); pdf.setCreator('fixtures-generator');
  pdf.setCreationDate(DATE); pdf.setModificationDate(DATE);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  k.pages.forEach((lines, n) => {
    const page = pdf.addPage([595, PH]);
    const text = (x, y, s, size = 9) => { if (s) page.drawText(s, { x, y: PH - y - size * 0.8, size, font }); };
    if (n === 0) {
      text(40, 30, 'Example Diagnostics Lab', 15);
      text(40, 76, 'Patient Name: Test Patient A');
      text(340, 76, 'Sample Date: 05-01-2026');
    }
    text(40, 150, 'Test'); text(280, 150, 'Result'); text(350, 150, 'Unit'); text(430, 150, 'Reference Range');
    for (const [y, name, value, unit, range] of lines) { text(40, y, name); text(280, y, value); text(350, y, unit); text(430, y, range); }
    text(40, 800, 'SYNTHETIC TEST DOCUMENT - NOT A REAL REPORT', 8);
  });
  return Buffer.from(await pdf.save({ useObjectStreams: false }));
}

fs.rmSync(outRoot, { recursive: true, force: true });
for (const k of CASES) {
  const dir = path.join(outRoot, k.id);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'report.pdf'), await build(k));
  fs.writeFileSync(path.join(dir, 'expected.json'), JSON.stringify({ fixture_id: k.id, synthetic: true, description: k.what, values: k.values }, null, 2) + '\n');
}
console.log(`generated ${CASES.length} fixtures into ${outRoot}`);
