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
  c('rc04-wbc-very-high', 'Total Leucocyte Count', '100000', 'H', '/cumm', '4000 - 11000', 'WBC', [4000, 11000], 'high', 'pending'),
  c('rc05-wbc-very-low-thousands', 'Total Leucocyte Count', '0.1', 'L', '10^3/uL', '4.0 - 11.0', 'WBC', [4, 11], 'low', 'auto_accepted'),
  c('rc06-wbc-newborn-range', 'Total Leucocyte Count', '15000', '', '/cumm', '9000 - 30000', 'WBC', [9000, 30000], 'in_range', 'pending'),
  c('rc07-hba1c-very-high', 'HbA1c', '14.5', 'H', '%', '4.0 - 5.6', 'HBA1C', [4, 5.6], 'high', 'auto_accepted'),
  c('rc08-plt-lakhs-same-scale', 'Platelet Count', '2.5', '', 'lakhs/cumm', '1.5 - 4.1', 'PLT', [1.5, 4.1], 'in_range', 'auto_accepted'),
  c('rc09-plt-upper-bound-same-scale', 'Platelet Count', '250000', '', '/cumm', '< 450000', 'PLT', [null, 450000], 'in_range', 'auto_accepted'),
  c('rc10-rbc-same-scale', 'RBC Count', '4.5', '', 'million/cumm', '4.5 - 5.5', 'RBC', [4.5, 5.5], 'in_range', 'auto_accepted'),
  c('rc11-plt-lakh-grouping', 'Platelet Count', '250000', '', '/cumm', '1,50,000 - 4,10,000', 'PLT', [150000, 410000], 'in_range', 'auto_accepted'),
  c('rc12-hba1c-mmol-mol-same-scale', 'HbA1c', '36', '', 'mmol/mol', '20 - 42', 'HBA1C', [20, 42], 'in_range', 'auto_accepted'),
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
