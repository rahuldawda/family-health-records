// S5-A12 (STORY-108): synthetic digital PDFs for the security findings H-A (another specimen), H-B (a test name on two lines) and M-D (an impossible number), with controls.
// Deterministic: fixed PDF dates, no clock, random or network input. No real person, lab or report. Run: npm ci && node holds.mjs [--out <dir>]   (default: ../holds)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PDFDocument, StandardFonts } from 'pdf-lib';

const here = path.dirname(fileURLToPath(import.meta.url));
const argOut = process.argv.indexOf('--out');
const outRoot = path.resolve(argOut > 0 ? process.argv[argOut + 1] : path.join(here, '..', 'holds'));
const DATE = new Date('2026-01-01T00:00:00Z');
const PH = 842;

// a row: [name, value, unit, range, marker_code, outcome]   outcome: 'wait' (must not be auto-accepted) | 'ok' (a control: nothing here is a reason to hold it)
const row = (name, value, unit, range, code, outcome = 'wait', flag = '') => ({ name, value, unit, range, code, outcome, flag });
const chol = (name, value, outcome) => row(name, value, 'mg/dL', '40 - 200', null, outcome);
// every H-A and H-B value lies inside its possible range (possible-ranges.json), so a case waits for its own finding only; impossible numbers are the M-D cases
const creat = (outcome) => row('Creatinine', '1.2', 'mg/dL', '0.7 - 1.3', 'CREAT', outcome);
const sodium = row('Sodium', '140', 'mmol/L', '40 - 220', 'NA');
const protein = row('Total Protein', '7.0', 'g/dL', '1.0 - 8.0', 'PROTEIN_TOTAL');
const glucose = row('Fasting Blood Sugar', '95', 'mg/dL', '60 - 110', 'GLU_FASTING');

const specimen = (id, heading, rows, extra = {}) => ({ id, finding: 'H-A', heading, rows, ...extra });
// `lone` is the name line with no value, printed 11 pt above or below the row, in the name column
const twoLine = (id, lone, place, r) => ({ id, finding: 'H-B', lone, place, rows: [r] });
const possible = (id, r) => ({ id, finding: 'M-D', rows: [r] });

export const CASES = [
  specimen('ha01-urine-biochemistry-title', 'URINE BIOCHEMISTRY', [creat('wait'), sodium]),
  specimen('ha02-sample-type-urine', 'Sample Type: Urine', [creat('wait')]),
  specimen('ha03-urine-albumin-creatinine-ratio', 'Urine Albumin Creatinine Ratio', [creat('wait')]),
  specimen('ha04-24-hours-urine', '24 HOURS URINE', [creat('wait')]),
  specimen('ha05-pleural-fluid', 'PLEURAL FLUID ANALYSIS', [glucose, protein]),
  specimen('ha06-ascitic-fluid', 'ASCITIC FLUID', [protein]),
  specimen('ha07-csf', 'CSF EXAMINATION', [protein, sodium]),
  specimen('ha08-stool', 'STOOL EXAMINATION', [protein]),
  specimen('ha09-semen', 'SEMEN ANALYSIS', [protein]),
  specimen('ha10-control-24-hours-service', 'Open 24 Hours', [creat('ok')], { control: true }),
  specimen('ha11-control-serum', 'Sample Type: Serum', [creat('ok')], { control: true }),
  twoLine('hb01-cholesterol-then-hdl', 'HDL', 'below', chol('Cholesterol,', '52', 'wait')),
  twoLine('hb02-ldl-above-cholesterol', 'LDL', 'above', chol('Cholesterol', '110', 'wait')),
  twoLine('hb03-non-hdl-above-cholesterol', 'Non HDL', 'above', chol('Cholesterol', '130', 'wait')),
  twoLine('hb04-hdl-above-cholesterol', 'HDL', 'above', chol('Cholesterol', '58', 'wait')),
  twoLine('hb05-creatinine-above-urine', 'Urine', 'below', creat('wait')),
  possible('md01-hgb-132', row('Hemoglobin', '132', 'g/dL', '13.0 - 17.0', 'HGB', 'wait', 'H')),
  possible('md02-fasting-glucose-5-4', row('Fasting Blood Sugar', '5.4', 'mg/dL', '70 - 100', 'GLU_FASTING', 'wait', 'L')),
  possible('md03-control-hgb', row('Hemoglobin', '13.2', 'g/dL', '13.0 - 17.0', 'HGB', 'ok')),
  possible('md04-control-fasting-glucose', row('Fasting Blood Sugar', '98', 'mg/dL', '70 - 100', 'GLU_FASTING', 'ok')),
];

async function build(c) {
  const pdf = await PDFDocument.create({ updateMetadata: false });
  pdf.setTitle(c.id); pdf.setProducer('fixtures-generator'); pdf.setCreator('fixtures-generator');
  pdf.setCreationDate(DATE); pdf.setModificationDate(DATE);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const page = pdf.addPage([595, PH]);
  const text = (x, y, s, size = 9) => page.drawText(s, { x, y: PH - y - size * 0.8, size, font });
  text(40, 30, 'Example Diagnostics Lab', 15);
  text(40, 76, 'Patient Name: Test Patient A');
  text(340, 76, 'Sample Date: 05-01-2026');
  if (c.heading) text(40, 110, c.heading, 11);
  text(40, 150, 'Test'); text(280, 150, 'Result'); text(350, 150, 'Unit'); text(455, 150, 'Reference Range');
  let y = 172;
  for (const r of c.rows) {
    if (c.lone && c.place === 'above') { text(40, y, c.lone); y += 11; }
    text(40, y, r.name); text(280, y, r.value); if (r.flag) text(315, y, r.flag); text(350, y, r.unit); text(455, y, r.range);
    if (c.lone && c.place === 'below') { y += 11; text(40, y, c.lone); }
    y += 32;
  }
  text(40, 800, 'SYNTHETIC TEST DOCUMENT - NOT A REAL REPORT', 8);
  return Buffer.from(await pdf.save({ useObjectStreams: false }));
}

fs.rmSync(outRoot, { recursive: true, force: true });
for (const c of CASES) {
  const dir = path.join(outRoot, c.id);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'report.pdf'), await build(c));
  const expected = {
    fixture_id: c.id, synthetic: true, finding: c.finding, control: c.rows.every((r) => r.outcome === 'ok'),
    ...(c.heading ? { heading: c.heading } : {}), ...(c.lone ? { lone_line: c.lone, lone_place: c.place } : {}),
    values: c.rows.map((r) => ({ printed_name: r.name, value_text: r.value, unit: r.unit, marker_code: r.code, outcome: r.outcome })),
  };
  fs.writeFileSync(path.join(dir, 'expected.json'), JSON.stringify(expected, null, 2) + '\n');
}
console.log(`generated ${CASES.length} fixtures into ${outRoot}`);
