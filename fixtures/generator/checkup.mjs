// STORY-123: one synthetic health check-up of 86 rows: a single test has a heading with its name and sample ("CPK - Serum"), a row with a short code, the full name and the abbreviation in brackets,
// and a method line; the panels are tables. The choice, the order and the wording of the tests, and every value, are made up; no real person, laboratory or report.
// Deterministic: fixed PDF dates, no clock, random or network input. Run: npm ci && node checkup.mjs [--out <dir>]   (default: ../checkup)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PDFDocument, StandardFonts } from 'pdf-lib';

const here = path.dirname(fileURLToPath(import.meta.url));
const argOut = process.argv.indexOf('--out');
const outRoot = path.resolve(argOut > 0 ? process.argv[argOut + 1] : path.join(here, '..', 'checkup'));
const DATE = new Date('2026-01-01T00:00:00Z');
const PH = 842;
const ID = 'ck01-health-check-per-test-headings-digital';

// [marker code, printed name, value, unit, printed range]
const one = (heading, method, ...row) => ({ heading, method, rows: [row] });
const BLOCKS = [
  { heading: 'Hemogram - Whole Blood', method: 'Method: Cell counter', rows: [
    ['HGB', 'HGB HEMOGLOBIN - (HB)', '12.9', 'g/dL', '12.0 - 15.0'], ['HCT', 'Packed Cell Volume (PCV)', '38.6', '%', '36 - 46'], ['RBC', 'RBC Count', '4.41', 'million/cumm', '3.8 - 4.8'], ['MCV', 'MCV', '87.5', 'fL', '80 - 100'],
    ['MCH', 'MCH', '29.3', 'pg', '27 - 33'], ['MCHC', 'MCHC', '33.4', 'g/dL', '32 - 36'], ['RDW_CV', 'RDW (CV)', '13.6', '%', '11.5 - 14.5'], ['PLT', 'PLATELETS', '2.63', 'lakhs/cumm', '1.5 - 4.5'],
    ['MPV', 'Mean Platelet Volume', '9.8', 'fL', '7.5 - 11.5'], ['WBC', 'Total WBC Count', '6900', '/cumm', '4000 - 11000']] },
  { heading: 'Differential Count - Whole Blood', method: 'Method: Cell counter, microscopy', rows: [
    ['LYMPH_PCT', 'Lymphocytes %', '31', '%', '20 - 45'], ['NEUT_PCT', 'Neutrophils %', '59', '%', '40 - 75'], ['EOS_PCT', 'Eosinophils %', '4', '%', '1 - 6'], ['MONO_PCT', 'Monocytes %', '5.5', '%', '2 - 10'], ['BASO_PCT', 'Basophils %', '0.5', '%', '0 - 1']] },
  one('ESR - Whole Blood', 'Method: Westergren', 'ESR', 'SED ERYTHROCYTE SEDIMENTATION RATE - (ESR)', '14', 'mm/hr', '0 - 20'),
  { heading: 'Coagulation Profile - Plasma', method: 'Method: Clotting, optical', rows: [
    ['PT', 'Prothrombin Time', '12.4', 'sec', '11.0 - 13.5'], ['INR', 'INR', '1.05', '', '0.8 - 1.2'], ['APTT', 'APTT', '31', 'sec', '25 - 37']] },
  { heading: 'Electrolytes - Serum', method: 'Method: Ion selective electrode', rows: [
    ['K', 'K POTASSIUM - (K+)', '4.4', 'mmol/L', '3.5 - 5.1'], ['NA', 'NA SODIUM - (NA+)', '138', 'mmol/L', '135 - 145'], ['CL', 'CL CHLORIDE - (CL-)', '101', 'mmol/L', '96 - 106'], ['HCO3', 'Bicarbonate', '25', 'mmol/L', '22 - 29']] },
  one('Calcium - Serum', 'Method: Photometric', 'CA', 'Calcium, Total', '9.6', 'mg/dL', '8.5 - 10.5'),
  one('Inorganic Phosphorus - Serum', 'Method: Photometric, UV', 'PHOS', 'Phosporus', '3.4', 'mg/dL', '2.5 - 4.5'),
  one('Magnesium - Serum', 'Method: Photometric', 'MG', 'Serum Magnesium', '1.94', 'mg/dL', '1.7 - 2.4'),
  { heading: 'Renal Function Test - Serum', method: 'Method: Photometric', rows: [
    ['UREA', 'UR UREA - (UR)', '29', 'mg/dL', '15 - 40'], ['BUN', 'BUN', '13.6', 'mg/dL', '7 - 20'], ['CREAT', 'CRE CREATININE - (CRE)', '0.77', 'mg/dL', '0.6 - 1.1'], ['URIC_ACID', 'URA URIC ACID - (UA)', '5.3', 'mg/dL', '2.6 - 6.0'],
    ['EGFR', 'eGFR', '95', 'mL/min/1.73m2', '> 60']] },
  { heading: 'Liver Function Test - Serum', method: 'Method: Photometric', rows: [
    ['ALT', 'SGPT (ALT)', '24', 'U/L', '0 - 45'], ['AST', 'SGOT (AST)', '27', 'U/L', '0 - 35'], ['ALP', 'Serum Alkaline Phosphatase', '83', 'U/L', '30 - 120'], ['GGT', 'GGTP', '22', 'U/L', '0 - 38'],
    ['BILI_DIRECT', 'Bilirubin - Direct', '0.15', 'mg/dL', '0.0 - 0.3'], ['BILI_TOTAL', 'Bilirubin - Total', '0.75', 'mg/dL', '0.1 - 1.2'], ['BILI_INDIRECT', 'Bilirubin - Indirect', '0.60', 'mg/dL', '0.2 - 0.9'],
    ['ALBUMIN', 'S. Albumin', '4.1', 'g/dL', '3.4 - 5.0'], ['PROTEIN_TOTAL', 'Total Protein', '6.9', 'g/dL', '6.0 - 8.0'], ['GLOBULIN', 'Globulin', '2.8', 'g/dL', '2.0 - 3.5'], ['AG_RATIO', 'A/G Ratio', '1.46', '', '1.1 - 2.2']] },
  { heading: 'Lipid Profile - Serum', method: 'Method: Enzymatic, colorimetric', rows: [
    ['TG', 'TRG TRIGLYCERIDE - (TG)', '121', 'mg/dL', '< 150'], ['CHOL_TOTAL', 'CHO CHOLESTEROL - (TC)', '184', 'mg/dL', '< 200'], ['LDL_C', 'LDL Cholesterol', '111', 'mg/dL', '< 130'], ['HDL_C', 'HDL Cholesterol', '49', 'mg/dL', '> 40'],
    ['NON_HDL_C', 'Cholesterol Non-HDL', '135', 'mg/dL', '< 160'], ['VLDL_C', 'VLDL Cholesterol', '24', 'mg/dL', '6 - 38'], ['CHOL_HDL_RATIO', 'TC/HDL Ratio', '3.8', '', '0.0 - 4.5']] },
  one('Lipoprotein (a) - Serum', 'Method: Immunoturbidimetry', 'LPA', 'Lp(a)', '17', 'mg/dL', '0 - 30'),
  one('Glycated Hemoglobin - Whole Blood', 'Method: HPLC', 'HBA1C', 'GHB GLYCATED HEMOGLOBIN - (A1C)', '5.5', '%', '4.0 - 6.0'),
  one('Blood Sugar Fasting (Fluoride Plasma)', 'Method: Hexokinase', 'GLU_FASTING', 'Fasting Blood Sugar', '94', 'mg/dL', '70 - 110'),
  one('Blood Sugar Post Prandial (Fluoride Plasma)', 'Method: Hexokinase', 'GLU_PP', 'Post Prandial Blood Sugar', '118', 'mg/dL', '70 - 140'),
  { heading: 'Thyroid Function Test - Serum', method: 'Method: Immunoassay', rows: [
    ['TSH', 'THY THYROID STIMULATING HORMONE - (THY)', '2.74', 'uIU/mL', '0.27 - 4.20'], ['FT4', 'FREE T4', '1.24', 'ng/dL', '0.93 - 1.70'], ['FT3', 'FREE T3', '3.1', 'pg/mL', '2.0 - 4.4']] },
  one('25 Hydroxy Vitamin D - Serum', 'Method: Immunoassay', 'VITD_25OH', '25-OH Vitamin D', '36.2', 'ng/mL', '30 - 100'),
  one('Cobalamin - Serum', 'Method: Immunoassay', 'VITB12', 'VB12 VITAMIN B12 - (VB12)', '441', 'pg/mL', '187 - 883'),
  one('Folate - Serum', 'Method: Immunoassay', 'FOLATE', 'Serum Folate', '9.7', 'ng/mL', '4.0 - 20.0'),
  { heading: 'Iron Profile - Serum', method: 'Method: Photometric', rows: [
    ['TIBC', 'Total Iron Binding Capacity', '334', 'ug/dL', '240 - 450'], ['IRON', 'IRO IRON - (IRO)', '79', 'ug/dL', '37 - 145'], ['TSAT', '% Saturation', '24', '%', '20 - 50'], ['FERRITIN', 'S. Ferritin', '61', 'ng/mL', '13 - 150']] },
  one('CPK - Serum', 'Method: UV kinetic', 'CK', 'CPK CREATINE PHOSPHOKINASE - (CPK)', '112', 'U/L', '26 - 192'),
  one('LDH - Serum', 'Method: UV kinetic', 'LDH', 'LDH', '176', 'U/L', '135 - 214'),
  one('Lipase - Serum', 'Method: Enzymatic', 'LIPASE', 'LIPA LIPASE - (LIPA)', '37', 'U/L', '13 - 60'),
  one('C Reactive Protein - Serum', 'Method: Immunoturbidimetry', 'CRP', 'CRP', '3.2', 'mg/L', '< 6.0'),
  one('Anti Streptolysin O - Serum', 'Method: Immunoturbidimetry', 'ASO', 'ASO Titre', '88', 'IU/mL', '0 - 200'),
  one('RA Factor - Serum', 'Method: Immunoturbidimetry', 'RF', 'RA Factor', '8', 'IU/mL', '< 20'),
  one('Prolactin - Serum', 'Method: Immunoassay', 'PROLACTIN', 'PROL PROLACTIN - (PROL)', '12.8', 'ng/mL', '4.8 - 23.3'),
  one('Cortisol Morning - Serum', 'Method: Immunoassay', 'CORTISOL_AM', 'Cortisol (Morning)', '13.1', 'ug/dL', '6.2 - 19.4'),
  one('Zinc - Serum', 'Method: Atomic absorption', 'ZN', 'Serum Zinc', '91', 'ug/dL', '70 - 120'),
  one('Parathyroid Hormone - Plasma', 'Method: Immunoassay', 'PTH', 'PTH', '38', 'pg/mL', '15 - 65'),
  one('Amylase - Serum', 'Method: Enzymatic', 'AMYLASE', 'AMYL AMYLASE - (AMYL)', '66', 'U/L', '28 - 100'),
  one('Progesterone - Serum', 'Method: Immunoassay', 'PROGESTERONE', 'Progesterone', '0.9', 'ng/mL', '0.2 - 1.5'),
  one('Copper - Serum', 'Method: Atomic absorption', 'CU', 'Serum Copper', '109', 'ug/dL', '80 - 155'),
  one('Ceruloplasmin - Serum', 'Method: Immunoturbidimetry', 'CERULOPLASMIN', 'Ceruloplasmin', '31', 'mg/dL', '20 - 60'),
  { heading: 'Complete Urine Examination - Urine', method: 'Method: Strip, microscopy', page: true, rows: [
    ['URINE_PH', 'Reaction (pH)', '6.5', '', '5.0 - 8.5'], ['URINE_SG', 'Sp. Gravity', '1.018', '', '1.003 - 1.035'], ['URINE_GLUCOSE', 'Sugar', 'Absent', '', 'Absent'], ['URINE_PROTEIN', 'Protein', 'Absent', '', 'Absent'], ['URINE_KETONE', 'Ketone Bodies', 'Absent', '', 'Absent'],
    ['URINE_PUS_CELLS', 'Pus Cells (WBC)', '1-3', '/HPF', '0 - 5'], ['URINE_EPITHELIAL', 'Squamous Epithelial Cells', '2-3', '/HPF', '0 - 5'], ['URINE_RBC', 'Red Blood Cells', 'Absent', '/HPF', 'Absent'], ['URINE_BACTERIA', 'Bacteria', 'Absent', '', 'Absent']] },
];

const pdf = await PDFDocument.create({ updateMetadata: false });
pdf.setTitle(ID); pdf.setProducer('fixtures-generator'); pdf.setCreator('fixtures-generator');
pdf.setCreationDate(DATE); pdf.setModificationDate(DATE);
const font = await pdf.embedFont(StandardFonts.Helvetica);
const values = [];
let page; let n = 0; let y = 0;
const text = (x, at, s, size = 9) => { if (s) page.drawText(s, { x, y: PH - at - size * 0.8, size, font }); };
function open() {
  page = pdf.addPage([595, PH]); n++;
  text(40, 24, 'Example Diagnostics Laboratory', 13);
  text(40, 50, 'Patient Name : Test Patient A'); text(340, 50, 'Collected : 05-01-2026');
  text(40, 64, 'Age / Sex : 38 Years / Female'); text(340, 64, 'Reported : 06-01-2026');
  text(40, 86, 'Test Name'); text(300, 86, 'Result'); text(370, 86, 'Unit'); text(460, 86, 'Reference Range');
  text(40, 812, 'SYNTHETIC TEST DOCUMENT - NOT A REAL REPORT', 8);
  y = 92;
}
for (const b of BLOCKS) {
  const need = 30 + b.rows.length * 16 + 14;
  if (!page || b.page || y + need > 790) open();
  y += 28; text(40, y, b.heading, 10);
  for (const [code, name, value, unit, range] of b.rows) {
    y += 16; text(40, y, name); text(300, y, value); text(370, y, unit); text(460, y, range);
    values.push({ marker_code: code, raw_name: name, value_text: value, value: /^\d+(\.\d+)?$/.test(value) ? Number(value) : null, unit, ref_range_text: range, page: n, panel: b.heading });
  }
  y += 12; text(40, y, b.method, 8);
}
const dir = path.join(outRoot, ID);
fs.rmSync(outRoot, { recursive: true, force: true });
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, 'report.pdf'), Buffer.from(await pdf.save({ useObjectStreams: false })));
fs.writeFileSync(path.join(dir, 'expected.json'), JSON.stringify({ fixture_id: ID, synthetic: true, description: 'Health check-up with a heading, a row and a method line for each test, and tables for the panels.', source_type: 'digital_pdf', pages: n, values }, null, 2) + '\n');
process.stdout.write(`${ID}: ${n} pages, ${values.length} rows\n`);
