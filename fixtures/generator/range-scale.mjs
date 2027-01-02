// S5-A12 (STORY-108): synthetic digital PDFs where the value and the printed range are in different scales (platelets in lakhs against a range in /cumm, and the like), with controls
// that include very low and very high results. Rule: docs/clinical/range-scale-mismatch.md. Deterministic: fixed PDF dates, no clock, random or network input. No real person, lab or report.
// Run: npm ci && node range-scale.mjs [--out <dir>]   (default: ../range-scale)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PDFDocument, StandardFonts } from 'pdf-lib';

const here = path.dirname(fileURLToPath(import.meta.url));
const argOut = process.argv.indexOf('--out');
const outRoot = path.resolve(argOut > 0 ? process.argv[argOut + 1] : path.join(here, '..', 'range-scale'));
const DATE = new Date('2026-01-01T00:00:00Z');
const PH = 842;

// id, printed name, value, printed flag, unit, printed range, marker, expected bounds (null: the range must not be used), expected status, expected routing
const c = (id, name, value, flag, unit, range, code, bounds, status, routing) => ({ id, name, value, flag, unit, range, code, bounds, status, routing });
// the range is in another scale than the value: no High or Low from it, and a person checks the value
const miss = (id, name, value, unit, range, code, flag = '') => c(id, name, value, flag, unit, range, code, null, flag === 'H' ? 'high' : flag === 'L' ? 'low' : 'no_range', 'pending');

export const CASES = [
  miss('rs01-plt-lakhs-range-per-cumm', 'Platelet Count', '2.5', 'lakhs/cumm', '150000 - 410000', 'PLT'),
  miss('rs02-plt-lakhs-upper-bound-per-cumm', 'Platelet Count', '9.0', 'lakhs/cumm', '< 450000', 'PLT'),
  miss('rs03-plt-per-cumm-range-lakhs', 'Platelet Count', '250000', '/cumm', '1.5 - 4.1', 'PLT'),
  miss('rs04-wbc-per-cumm-range-thousands', 'Total Leucocyte Count', '7500', '/cumm', '4.0 - 11.0', 'WBC'),
  miss('rs05-neut-per-cumm-range-thousands', 'Absolute Neutrophil Count', '4000', '/cumm', '2.0 - 7.0', 'NEUT_ABS'),
  miss('rs06-lymph-thousands-range-per-cumm', 'Absolute Lymphocyte Count', '2.0', '10^3/uL', '1000 - 3000', 'LYMPH_ABS'),
  miss('rs07-rbc-millions-range-per-cumm', 'RBC Count', '4.5', 'million/cumm', '4500000 - 5500000', 'RBC'),
  miss('rs08-hba1c-percent-range-mmol-mol', 'HbA1c', '5.4', '%', '20 - 42', 'HBA1C'),
  miss('rs09-hba1c-mmol-mol-range-percent', 'HbA1c', '36', 'mmol/mol', '4.0 - 5.6', 'HBA1C'),
  miss('rs10-plt-range-with-own-unit', 'Platelet Count', '2.5', 'lakhs/cumm', '150000 - 410000 /cumm', 'PLT'),
  miss('rs11-plt-no-unit', 'Platelet Count', '2.5', '', '150000 - 410000', 'PLT'),
  miss('rs12-hct-percent-range-fraction', 'Hematocrit', '42', '%', '0.36 - 0.46', 'HCT'),
  miss('rs13-plt-printed-flag-kept', 'Platelet Count', '0.5', 'lakhs/cumm', '150000 - 410000', 'PLT', 'L'),
  miss('rs14-plt-lower-bound-range-lakhs', 'Platelet Count', '5000', '/cumm', '> 1.5', 'PLT'),

  // controls: same scale. The range is used however far the result lies from it, so a very low or very high result is still shown as Low or High.
  c('rc01-plt-very-low-no-flag', 'Platelet Count', '0.05', '', 'lakhs/cumm', '1.5 - 4.1', 'PLT', [1.5, 4.1], 'low', 'pending'),
  c('rc02-plt-very-low-per-cumm', 'Platelet Count', '5000', 'L', '/cumm', '150000 - 410000', 'PLT', [150000, 410000], 'low', 'auto_accepted'),
  c('rc03-plt-very-high-lakhs', 'Platelet Count', '20.0', 'H', 'lakhs/cumm', '1.5 - 4.5', 'PLT', [1.5, 4.5], 'high', 'auto_accepted'),
  c('rc04-wbc-very-high', 'Total Leucocyte Count', '100000', 'H', '/cumm', '4000 - 11000', 'WBC', [4000, 11000], 'high', 'auto_accepted'),
  c('rc05-wbc-very-low-thousands', 'Total Leucocyte Count', '0.1', 'L', '10^3/uL', '4.0 - 11.0', 'WBC', [4, 11], 'low', 'auto_accepted'),
  c('rc06-wbc-newborn-range', 'Total Leucocyte Count', '15000', '', '/cumm', '9000 - 30000', 'WBC', [9000, 30000], 'in_range', 'auto_accepted'),
  c('rc07-hba1c-very-high', 'HbA1c', '14.5', 'H', '%', '4.0 - 5.6', 'HBA1C', [4, 5.6], 'high', 'auto_accepted'),
  c('rc08-plt-lakhs-same-scale', 'Platelet Count', '2.5', '', 'lakhs/cumm', '1.5 - 4.1', 'PLT', [1.5, 4.1], 'in_range', 'auto_accepted'),
  c('rc09-plt-upper-bound-same-scale', 'Platelet Count', '250000', '', '/cumm', '< 450000', 'PLT', [null, 450000], 'in_range', 'auto_accepted'),
  c('rc10-rbc-same-scale', 'RBC Count', '4.5', '', 'million/cumm', '4.5 - 5.5', 'RBC', [4.5, 5.5], 'in_range', 'auto_accepted'),
  c('rc11-plt-lakh-grouping', 'Platelet Count', '250000', '', '/cumm', '1,50,000 - 4,10,000', 'PLT', [150000, 410000], 'in_range', 'auto_accepted'),
  c('rc12-hba1c-mmol-mol-same-scale', 'HbA1c', '36', '', 'mmol/mol', '20 - 42', 'HBA1C', [20, 42], 'in_range', 'auto_accepted'),
  // conventional against SI units, the range printing no unit of its own
  miss('rs15-ldl-mmol-range-mg-dl', 'LDL Cholesterol', '3.7', 'mmol/L', '< 100', 'LDL_C'),
  miss('rs16-chol-mmol-range-mg-dl', 'Total Cholesterol', '5.0', 'mmol/L', '< 200', 'CHOL_TOTAL'),
  miss('rs17-ldl-mg-dl-range-mmol', 'LDL Cholesterol', '140', 'mg/dL', '< 3.4', 'LDL_C'),
  miss('rs18-tg-mmol-range-mg-dl', 'Triglycerides', '1.5', 'mmol/L', '< 150', 'TG'),
  miss('rs19-hdl-mmol-range-mg-dl', 'HDL Cholesterol', '1.2', 'mmol/L', '> 40', 'HDL_C'),
  miss('rs20-hdl-mg-dl-range-mmol', 'HDL Cholesterol', '50', 'mg/dL', '> 1.0', 'HDL_C'),
  miss('rs21-glucose-mmol-range-mg-dl', 'Fasting Blood Sugar', '5.4', 'mmol/L', '70 - 100', 'GLU_FASTING'),
  miss('rs22-glucose-mg-dl-range-mmol', 'Fasting Blood Sugar', '126', 'mg/dL', '< 5.5', 'GLU_FASTING'),
  miss('rs23-creatinine-umol-range-mg-dl', 'Creatinine', '88', 'umol/L', '0.7 - 1.3', 'CREAT'),
  miss('rs24-creatinine-mg-dl-range-umol', 'Creatinine', '2.0', 'mg/dL', '< 110', 'CREAT'),
  miss('rs25-hgb-g-l-range-g-dl', 'Hemoglobin', '132', 'g/L', '13 - 17', 'HGB'),
  miss('rs26-hgb-g-dl-range-g-l', 'Hemoglobin', '9.0', 'g/dL', '< 170', 'HGB'),
  miss('rs27-urea-mmol-range-mg-dl', 'Blood Urea', '7.0', 'mmol/L', '< 40', 'UREA'),
  miss('rs28-uric-acid-mg-dl-range-umol', 'Uric Acid', '9.0', 'mg/dL', '< 420', 'URIC_ACID'),
  // markers with a window from a cited usual upper limit; vitamin D holds (its sources disagree)
  miss('rs29-bilirubin-range-umol', 'Bilirubin Total', '1.0', 'mg/dL', '< 21', 'BILI_TOTAL'),
  miss('rs31-vitamin-d-range-nmol', 'Vitamin D 25-OH', '20', 'ng/mL', '< 250', 'VITD_25OH'),

  // same scale, mg/dL and SI, including very low and very high results
  c('rc13-ldl-very-high', 'LDL Cholesterol', '390', 'H', 'mg/dL', '< 100', 'LDL_C', [null, 100], 'high', 'auto_accepted'),
  c('rc14-ldl-mmol-same-scale', 'LDL Cholesterol', '9.5', 'H', 'mmol/L', '< 3.4', 'LDL_C', [null, 3.4], 'high', 'auto_accepted'),
  c('rc15-chol-same-scale', 'Total Cholesterol', '180', '', 'mg/dL', '< 200', 'CHOL_TOTAL', [null, 200], 'in_range', 'auto_accepted'),
  c('rc16-hdl-lower-bound', 'HDL Cholesterol', '50', '', 'mg/dL', '> 40', 'HDL_C', [40, null], 'in_range', 'auto_accepted'),
  c('rc17-tg-extreme', 'Triglycerides', '1500', 'H', 'mg/dL', '< 150', 'TG', [null, 150], 'high', 'pending'),
  c('rc18-glucose-very-high', 'Fasting Blood Sugar', '600', 'H', 'mg/dL', '70 - 100', 'GLU_FASTING', [70, 100], 'high', 'auto_accepted'),
  c('rc19-glucose-mmol-very-high', 'Fasting Blood Sugar', '28', 'H', 'mmol/L', '3.9 - 5.5', 'GLU_FASTING', [3.9, 5.5], 'high', 'auto_accepted'),
  c('rc20-creatinine-very-high', 'Creatinine', '12.0', 'H', 'mg/dL', '0.7 - 1.3', 'CREAT', [0.7, 1.3], 'high', 'auto_accepted'),
  c('rc21-creatinine-umol-very-high', 'Creatinine', '900', 'H', 'umol/L', '60 - 110', 'CREAT', [60, 110], 'high', 'auto_accepted'),
  c('rc22-hgb-very-low', 'Hemoglobin', '4.0', 'L', 'g/dL', '13 - 17', 'HGB', [13, 17], 'low', 'auto_accepted'),
  c('rc23-hgb-g-l-same-scale', 'Hemoglobin', '132', '', 'g/L', '130 - 170', 'HGB', [130, 170], 'in_range', 'auto_accepted'),
  c('rc24-urea-same-scale', 'Blood Urea', '30', '', 'mg/dL', '15 - 40', 'UREA', [15, 40], 'in_range', 'auto_accepted'),
  c('rc25-tsh-very-high', 'TSH', '90', 'H', 'uIU/mL', '0.4 - 4.2', 'TSH', [0.4, 4.2], 'high', 'auto_accepted'),
  c('rc26-bilirubin-same-scale', 'Bilirubin Total', '1.0', '', 'mg/dL', '0.2 - 1.2', 'BILI_TOTAL', [0.2, 1.2], 'in_range', 'auto_accepted'),
  c('rc27-bun-same-scale', 'Blood Urea Nitrogen', '14', '', 'mg/dL', '6 - 24', 'BUN', [6, 24], 'in_range', 'auto_accepted'),
  c('rc28-t4-same-scale', 'Total T4', '8.0', '', 'ug/dL', '5 - 12', 'T4_TOTAL', [5, 12], 'in_range', 'auto_accepted'),
  c('rc29-ft4-very-high', 'Free T4', '7.0', 'H', 'ng/dL', '0.9 - 2.4', 'FT4', [0.9, 2.4], 'high', 'auto_accepted'),
  c('rc30-t4-high-same-scale', 'Total T4', '14', 'H', 'ug/dL', '5 - 12', 'T4_TOTAL', [5, 12], 'high', 'pending'),
  miss('rs32-bun-mg-dl-range-mmol', 'Blood Urea Nitrogen', '14', 'mg/dL', '2.1 - 8.5', 'BUN'),
  miss('rs33-t4-ug-dl-range-nmol', 'Total T4', '8.0', 'ug/dL', '66 - 181', 'T4_TOTAL'),
  miss('rs34-ft4-ng-dl-range-pmol', 'Free T4', '1.2', 'ng/dL', '12 - 22', 'FT4'),
  // STORY-124 (qa-lead): the value lies inside the range of urea, so only the rule about that range can hold it
  miss('rs35-bun-mg-dl-range-urea', 'Blood Urea Nitrogen', '18', 'mg/dL', '15 - 40', 'BUN'),
];

async function build(k) {
  const pdf = await PDFDocument.create({ updateMetadata: false });
  pdf.setTitle(k.id); pdf.setProducer('fixtures-generator'); pdf.setCreator('fixtures-generator');
  pdf.setCreationDate(DATE); pdf.setModificationDate(DATE);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const page = pdf.addPage([595, PH]);
  const text = (x, y, s, size = 9) => { if (s) page.drawText(s, { x, y: PH - y - size * 0.8, size, font }); };
  text(40, 30, 'Example Diagnostics Lab', 15);
  text(40, 76, 'Patient Name: Test Patient A');
  text(340, 76, 'Sample Date: 05-01-2026');
  text(40, 150, 'Test'); text(280, 150, 'Result'); text(350, 150, 'Unit'); text(440, 150, 'Reference Range');
  text(40, 172, k.name); text(280, 172, k.value); text(315, 172, k.flag); text(350, 172, k.unit); text(440, 172, k.range);
  text(40, 800, 'SYNTHETIC TEST DOCUMENT - NOT A REAL REPORT', 8);
  return Buffer.from(await pdf.save({ useObjectStreams: false }));
}

fs.rmSync(outRoot, { recursive: true, force: true });
for (const k of CASES) {
  const dir = path.join(outRoot, k.id);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'report.pdf'), await build(k));
  const expected = {
    fixture_id: k.id, synthetic: true, control: k.bounds !== null,
    value: {
      printed_name: k.name, value_text: k.value, unit: k.unit, flag: k.flag || null, ref_range_text: k.range, marker_code: k.code,
      ref_low: k.bounds?.[0] ?? null, ref_high: k.bounds?.[1] ?? null, status: k.status, routing: k.routing,
    },
  };
  fs.writeFileSync(path.join(dir, 'expected.json'), JSON.stringify(expected, null, 2) + '\n');
}
console.log(`generated ${CASES.length} fixtures into ${outRoot}`);
