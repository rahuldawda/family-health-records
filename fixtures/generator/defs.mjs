// Fixture definitions. All names, labs and doctors are fictional. Values are invented.
import { R } from './builder.mjs';

const LAB2 = 'Sample Path Labs', LAB3 = 'Fictional Health Centre';
const dx = (date, extra = {}) => ({ date, ...extra });

const lipidMg = (names = {}) => [
  R('CHOL_TOTAL', names.chol ?? 'Total Cholesterol', '212', 'mg/dL', '< 200', 'H'),
  R('TG', names.tg ?? 'Triglycerides', '168', 'mg/dL', '< 150', 'H'),
  R('HDL_C', names.hdl ?? 'HDL Cholesterol', '42', 'mg/dL', '> 40'),
  R('LDL_C', names.ldl ?? 'LDL Cholesterol', '136', 'mg/dL', '< 100', 'H'),
  R('VLDL_C', names.vldl ?? 'VLDL Cholesterol', '33.6', 'mg/dL', '< 30', 'H'),
  ...(names.nonhdl === false ? [] : [R('NON_HDL_C', 'Non-HDL Cholesterol', '170', 'mg/dL', '< 130', 'H')]),
];
const cbc = () => [
  R('HGB', 'Hemoglobin', '13.2', 'g/dL', '13.0 - 17.0'), R('RBC', 'RBC Count', '4.6', 'million/µL', '4.5 - 5.5'),
  R('WBC', 'Total WBC Count', '11.8', '10^3/µL', '4.0 - 10.0', 'H'), R('PLT', 'Platelet Count', '142', '10^3/µL', '150 - 410', 'L'),
  R('HCT', 'Hematocrit (PCV)', '40.1', '%', '40.0 - 50.0'), R('MCV', 'MCV', '87.2', 'fL', '83.0 - 101.0'),
];
const diff = () => [R('NEUT_PCT', 'Neutrophils', '68', '%', '40 - 80'), R('LYMPH_PCT', 'Lymphocytes', '24', '%', '20 - 40')];
const lft = (n = {}) => [
  R('BILI_TOTAL', n.bt ?? 'Bilirubin Total', '0.8', 'mg/dL', '0.3 - 1.2'), R('BILI_DIRECT', n.bd ?? 'Bilirubin Direct', '0.2', 'mg/dL', '0.0 - 0.3'),
  R('AST', n.ast ?? 'AST (SGOT)', '48', 'U/L', '< 40', 'H'), R('ALT', n.alt ?? 'ALT (SGPT)', '62', 'U/L', '< 41', 'H'),
  R('ALP', n.alp ?? 'Alkaline Phosphatase', '98', 'U/L', '44 - 147'), R('PROTEIN_TOTAL', n.tp ?? 'Total Protein', '7.1', 'g/dL', '6.0 - 8.3'),
  R('ALBUMIN', n.alb ?? 'Albumin', '4.2', 'g/dL', '3.5 - 5.2'),
];
const kft = (n = {}) => [
  R('CREAT', n.cr ?? 'Creatinine', '1.4', 'mg/dL', '0.7 - 1.3', 'H'), R('UREA', n.urea ?? 'Urea', '38', 'mg/dL', '17 - 43'),
  R('BUN', n.bun ?? 'BUN', '17.8', 'mg/dL', '8 - 20'), R('URIC_ACID', n.ua ?? 'Uric Acid', '7.4', 'mg/dL', '3.5 - 7.2', 'H'),
];
const lytes = () => [R('NA', 'Sodium (Na)', '138', 'mmol/L', '135 - 145'), R('K', 'Potassium (K)', '4.6', 'mmol/L', '3.5 - 5.1'), R('CL', 'Chloride (Cl)', '102', 'mmol/L', '98 - 107')];

function pairContent(f) {
  let p = f.page(); let y = p.header(); y = p.title(y, 'COMPLETE BLOOD COUNT'); y = p.section(y, 'Complete Blood Count'); y = p.rows(y, cbc()); y = p.section(y + 12, 'Differential Count'); p.rows(y, diff());
  p = f.page(); y = p.header(true); y = p.section(y, 'Lipid Profile'); p.rows(y, lipidMg({ nonhdl: false }));
}

export const FIXTURES = [
  {
    id: 'fx01-lipid-single-column-digital', source: 'digital_pdf', tags: ['single-column-table', 'look-alikes', 'flags-HL', 'digital-text-layer'],
    desc: 'One-page digital lipid profile in a single-column table. Total, HDL, LDL, VLDL and non-HDL cholesterol on one page.',
    doc: dx('2026-03-14'), mustNotMerge: [['CHOL_TOTAL', 'HDL_C', 'LDL_C', 'VLDL_C', 'NON_HDL_C']],
    build(f) { const p = f.page(); let y = p.header(); y = p.title(y, 'LIPID PROFILE'); y = p.section(y, 'Lipid Profile'); p.rows(y, lipidMg()); },
  },
  {
    id: 'fx02-two-column-kidney-electrolytes-digital', source: 'digital_pdf', tags: ['two-column', 'digital-text-layer', 'flags-HL'],
    desc: 'Two side-by-side column blocks on one page: kidney function beside electrolytes, CBC beside glucose.', doc: dx('2026-01-22', { lab_name: LAB2 }),
    build(f) {
      const p = f.page(); let y = p.header(); y = p.title(y, 'COMBINED PANEL REPORT');
      let a = p.section(y, 'Kidney Function', 'two', 40); a = p.rows(a, kft(), 'two', 40);
      let b = p.section(y, 'Electrolytes', 'two', 300); b = p.rows(b, lytes(), 'two', 300);
      y = Math.max(a, b) + 14;
      a = p.section(y, 'Hematology', 'two', 40); a = p.rows(a, [cbc()[0], cbc()[2], cbc()[3]], 'two', 40);
      b = p.section(y, 'Blood Glucose', 'two', 300);
      p.rows(b, [R('GLU_FASTING', 'Glucose Fasting', '96', 'mg/dL', '70 - 100'), R('HBA1C', 'HbA1c', '5.4', '%', '4.0 - 5.6')], 'two', 300);
    },
  },
  {
    id: 'fx03-cbc-multipage-header-footer-digital', source: 'digital_pdf', tags: ['multi-page', 'header-footer-repeat', 'continued-table', 'disclaimer-page', 'digital-text-layer'],
    desc: 'Three pages: CBC, continued differential count and liver panel with repeated header and footer, then a disclaimer page.', doc: dx('2025-11-05', { lab_name: LAB3 }),
    build(f) {
      let p = f.page(); let y = p.header(); y = p.title(y, 'COMPLETE BLOOD COUNT'); y = p.section(y, 'Complete Blood Count'); p.rows(y, cbc());
      p = f.page(); y = p.header(true); y = p.section(y, 'Complete Blood Count (continued) - Differential Count'); y = p.rows(y, diff());
      y = p.section(y + 14, 'Liver Function Test'); p.rows(y, lft().slice(0, 4));
      p = f.page('disclaimer', { keep: false }); y = p.header(true);
      p.paragraph(40, y + 10, ['IMPORTANT INFORMATION', 'This is a synthetic document made for software testing.', 'Results must be interpreted by a doctor.', 'The laboratory is not liable for misuse of this report.', 'Sample stability, transport and collection notes apply.', '*** End of Report ***']);
    },
  },
  {
    id: 'fx04-mixed-units-mmol-umol-digital', source: 'digital_pdf', tags: ['mixed-units', 'single-column-table', 'digital-text-layer', 'look-alikes'],
    desc: 'SI units: lipids in mmol/L, glucose in mmol/L, creatinine in umol/L, urea in mmol/L.', doc: dx('2026-05-02', { lab_name: LAB2 }),
    mustNotMerge: [['CHOL_TOTAL', 'HDL_C', 'LDL_C']],
    build(f) {
      const p = f.page(); let y = p.header(); y = p.title(y, 'BIOCHEMISTRY (SI UNITS)');
      y = p.section(y, 'Lipids', 'single'); y = p.rows(y, [
        R('CHOL_TOTAL', 'Cholesterol, Total', '5.5', 'mmol/L', '< 5.2', 'H'), R('TG', 'TG', '1.9', 'mmol/L', '< 1.7', 'H'),
        R('HDL_C', 'Cholesterol, HDL', '1.1', 'mmol/L', '> 1.0'), R('LDL_C', 'Cholesterol, LDL', '3.6', 'mmol/L', '< 3.4', 'H')]);
      y = p.section(y + 12, 'Glucose and Renal'); p.rows(y, [
        R('GLU_FASTING', 'Glucose, Fasting', '5.9', 'mmol/L', '3.9 - 5.5', 'H'), R('CREAT', 'Creatinine', '88', 'µmol/L', '62 - 106'),
        R('UREA', 'Urea', '6.4', 'mmol/L', '2.8 - 7.2')]);
    },
  },
  {
    id: 'fx05-thyroid-free-vs-total-pmol-digital', source: 'digital_pdf', tags: ['look-alikes', 'mixed-units', 'single-column-table', 'digital-text-layer'],
    desc: 'Thyroid panel with free and total T3 and T4 on one page, in SI units (pmol/L, nmol/L).', doc: dx('2026-04-18'),
    mustNotMerge: [['T3_TOTAL', 'FT3'], ['T4_TOTAL', 'FT4']],
    build(f) {
      const p = f.page(); let y = p.header(); y = p.title(y, 'THYROID PROFILE'); y = p.section(y, 'Thyroid Profile');
      p.rows(y, [R('T3_TOTAL', 'Total T3', '2.0', 'nmol/L', '1.2 - 3.1'), R('T4_TOTAL', 'Total T4', '108', 'nmol/L', '66 - 181'),
        R('FT3', 'Free T3', '4.8', 'pmol/L', '3.1 - 6.8'), R('FT4', 'Free T4', '14.2', 'pmol/L', '12.0 - 22.0'), R('TSH', 'TSH (Ultrasensitive)', '6.2', 'mIU/L', '0.27 - 4.20', 'H')]);
    },
  },
  {
    id: 'fx06-vitamin-d-b12-ng-pg-digital', source: 'digital_pdf', tags: ['mixed-units', 'single-column-table', 'digital-text-layer', 'flags-HL'],
    desc: 'Vitamin D in ng/mL and vitamin B12 in pg/mL.', doc: dx('2026-06-09', { lab_name: LAB3 }),
    build(f) {
      const p = f.page(); let y = p.header(); y = p.title(y, 'VITAMIN PROFILE'); y = p.section(y, 'Vitamins');
      p.rows(y, [R('VITD_25OH', 'Vitamin D, 25-Hydroxy (Total)', '18.4', 'ng/mL', '30.0 - 100.0', 'L'), R('VITB12', 'Vitamin B12 (Cyanocobalamin)', '245', 'pg/mL', '211 - 911')]);
    },
  },
  {
    id: 'fx07-vitamin-d-d2-d3-nmol-pmol-digital', source: 'digital_pdf', tags: ['look-alikes', 'mixed-units', 'single-column-table', 'digital-text-layer'],
    desc: 'Vitamin D total, D2 and D3 on one page in nmol/L; vitamin B12 in pmol/L. D2 and D3 carry no reference range.', doc: dx('2026-07-21'),
    mustNotMerge: [['VITD_25OH', 'VITD2_25OH', 'VITD3_25OH']],
    build(f) {
      const p = f.page(); let y = p.header(); y = p.title(y, 'VITAMIN D AND B12'); y = p.section(y, 'Vitamins (SI units)');
      p.rows(y, [R('VITD_25OH', '25-OH Vitamin D Total', '46', 'nmol/L', '75 - 250', 'L'), R('VITD2_25OH', '25-OH Vitamin D2', '5', 'nmol/L', ''), R('VITD3_25OH', '25-OH Vitamin D3', '41', 'nmol/L', ''),
        R('VITB12', 'Vitamin B12', '181', 'pmol/L', '156 - 672')]);
    },
  },
  {
    id: 'fx08-liver-abbreviations-sgpt-sgot-digital', source: 'digital_pdf', tags: ['abbreviations', 'single-column-table', 'digital-text-layer', 'flags-HL'],
    desc: 'Liver function using SGPT, SGOT and "S." prefix abbreviations.', doc: dx('2026-02-27', { lab_name: LAB2 }),
    build(f) {
      const p = f.page(); let y = p.header(); y = p.title(y, 'LIVER FUNCTION TEST'); y = p.section(y, 'Liver Function Test');
      p.rows(y, lft({ bt: 'S. Bilirubin (Total)', bd: 'S. Bilirubin (Direct)', ast: 'SGOT', alt: 'SGPT', alp: 'Alk. Phos.', tp: 'S. Protein, Total', alb: 'S. Albumin' }));
    },
  },
  {
    id: 'fx09-lipid-misspellings-tgl-digital', source: 'digital_pdf', tags: ['misspellings', 'single-column-table', 'look-alikes', 'digital-text-layer'],
    desc: 'Lipid profile with misspelled and abbreviated names: Triglycides, Cholestrol, V.L.D.L.', doc: dx('2025-09-12', { lab_name: LAB3 }),
    mustNotMerge: [['CHOL_TOTAL', 'HDL_C', 'LDL_C', 'VLDL_C']],
    build(f) {
      const p = f.page(); let y = p.header(); y = p.title(y, 'LIPID PROFILE'); y = p.section(y, 'Lipid Profile');
      p.rows(y, lipidMg({ chol: 'Cholestrol - Total', tg: 'Triglycides', hdl: 'HDL Cholestrol', ldl: 'LDL Cholestrol', vldl: 'V.L.D.L.', nonhdl: false }));
    },
  },
  {
    id: 'fx10-kidney-screatinine-bun-digital', source: 'digital_pdf', tags: ['abbreviations', 'look-alikes', 'single-column-table', 'digital-text-layer'],
    desc: 'Kidney function with S.Creatinine, Blood Urea and BUN on one page, plus electrolytes.', doc: dx('2025-12-03'),
    mustNotMerge: [['UREA', 'BUN']],
    build(f) {
      const p = f.page(); let y = p.header(); y = p.title(y, 'RENAL FUNCTION TEST');
      y = p.section(y, 'Kidney Function Test'); y = p.rows(y, kft({ cr: 'S.Creatinine', urea: 'Blood Urea', bun: 'Blood Urea Nitrogen (BUN)', ua: 'S. Uric Acid' }));
      y = p.section(y + 12, 'Serum Electrolytes'); p.rows(y, lytes());
    },
  },
  {
    id: 'fx11-glucose-lookalikes-urine-glucose-digital', source: 'digital_pdf', tags: ['look-alikes', 'single-column-table', 'ordinal-values', 'digital-text-layer', 'flags-HL'],
    desc: 'Fasting, post-prandial and random glucose, HbA1c, and a urine glucose row (1+) named just "Glucose".', doc: dx('2026-08-11', { lab_name: LAB2 }),
    mustNotMerge: [['GLU_FASTING', 'GLU_PP', 'GLU_RANDOM'], ['GLU_FASTING', 'URINE_GLUCOSE']],
    build(f) {
      const p = f.page(); let y = p.header(); y = p.title(y, 'DIABETES PROFILE');
      y = p.section(y, 'Blood Sugar'); y = p.rows(y, [R('GLU_FASTING', 'Glucose - Fasting', '112', 'mg/dL', '70 - 100', 'H'), R('GLU_PP', 'Glucose - Post Prandial (2 hr)', '168', 'mg/dL', '< 140', 'H'),
        R('GLU_RANDOM', 'Glucose - Random', '135', 'mg/dL', '70 - 140'), R('HBA1C', 'Glycosylated Hemoglobin (HbA1c)', '6.4', '%', '4.0 - 5.6', 'H')]);
      y = p.section(y + 12, 'Urine Examination'); p.rows(y, [R('URINE_GLUCOSE', 'Glucose', '1+', '', 'Nil'), R('URINE_PH', 'pH', '6.0', '', '5.0 - 8.0')]);
    },
  },
  {
    id: 'fx12-urine-ordinal-values-digital', source: 'digital_pdf', tags: ['ordinal-values', 'single-column-table', 'digital-text-layer', 'non-dictionary-rows'],
    desc: 'Urine routine with ordinal values (Nil, Trace), a count range (2-4) and rows with a result in words (colour, appearance) that carry no expected value.', doc: dx('2026-09-30', { lab_name: LAB3 }),
    build(f) {
      const p = f.page(); let y = p.header(); y = p.title(y, 'URINE ROUTINE EXAMINATION');
      y = p.section(y, 'Physical Examination'); y = p.rows(y, [R(null, 'Colour', 'Pale Yellow', '', ''), R(null, 'Appearance', 'Clear', '', '')]);
      y = p.section(y + 10, 'Chemical Examination'); y = p.rows(y, [R('URINE_PH', 'pH', '6.0', '', '5.0 - 8.0'), R('URINE_SG', 'Specific Gravity', '1.015', '', '1.005 - 1.030'),
        R('URINE_PROTEIN', 'Protein', 'Trace', '', 'Nil'), R('URINE_GLUCOSE', 'Glucose', 'Nil', '', 'Nil'), R('URINE_KETONE', 'Ketones', 'Nil', '', 'Nil')]);
      y = p.section(y + 10, 'Microscopic Examination'); p.rows(y, [R('URINE_PUS_CELLS', 'Pus Cells', '2-4', '/HPF', '0-5'), R('URINE_EPITHELIAL', 'Epithelial Cells', '1-2', '/HPF', '0-5')]);
    },
  },
  {
    id: 'fx13-flags-and-inequalities-digital', source: 'digital_pdf', tags: ['flags-HL', 'flag-star', 'inequality-values', 'single-column-table', 'digital-text-layer'],
    desc: 'H and L flags, "*" markers, and values printed as <0.1, <3.0 and >2000.', doc: dx('2026-10-15'),
    build(f) {
      const p = f.page(); let y = p.header(); y = p.title(y, 'SELECTED RESULTS'); y = p.section(y, 'Mixed Panel');
      p.rows(y, [R('HGB', 'Hemoglobin', '11.2', 'g/dL', '13.0 - 17.0', 'L'), R('WBC', 'Total WBC Count', '12.4', '10^3/µL', '4.0 - 10.0', '*'),
        R('PLT', 'Platelet Count', '480', '10^3/µL', '150 - 410', '*'), R('CREAT', 'Creatinine', '0.6', 'mg/dL', '0.7 - 1.3', '*'),
        R('BILI_DIRECT', 'Bilirubin Direct', '<0.1', 'mg/dL', '0.0 - 0.3'), R('VITD_25OH', 'Vitamin D, 25-OH', '<3.0', 'ng/mL', '30 - 100', 'L'),
        R('VITB12', 'Vitamin B12', '>2000', 'pg/mL', '211 - 911', 'H'), R('MCV', 'MCV', '87.2', 'fL', '83.0 - 101.0')]);
    },
  },
  {
    id: 'fx14-summary-of-abnormal-with-values-digital', source: 'digital_pdf', tags: ['summary-with-values', 'multi-page', 'digital-text-layer', 'flags-HL'],
    desc: 'Page 2 is titled "Summary of abnormal results" but holds three values that appear nowhere else. It must be kept.', doc: dx('2026-03-30', { lab_name: LAB2 }),
    build(f) {
      let p = f.page(); let y = p.header(); y = p.title(y, 'LIPID PROFILE'); y = p.section(y, 'Lipid Profile'); p.rows(y, lipidMg({ nonhdl: false }));
      p = f.page('summary_with_values'); y = p.header(true); y = p.title(y, 'SUMMARY OF ABNORMAL RESULTS', 13);
      p.paragraph(40, y, ['The following results are outside the reference range. See your doctor.']); y += 26;
      y = p.section(y, 'Abnormal Results'); p.rows(y, [R('HBA1C', 'HbA1c', '6.4', '%', '4.0 - 5.6', 'H'), R('GLU_FASTING', 'Glucose Fasting', '112', 'mg/dL', '70 - 100', 'H'), R('VITD_25OH', 'Vitamin D (25-OH)', '18.4', 'ng/mL', '30 - 100', 'L')]);
    },
  },
  {
    id: 'fx15-dashboard-boxes-digital', source: 'digital_pdf', tags: ['summary-with-values', 'dashboard-boxes', 'digital-text-layer', 'flags-HL'],
    desc: 'Dashboard-style "Health Snapshot" page: nine values in boxes, each with unit and reference. Looks like a summary; must be kept.', doc: dx('2026-11-08', { lab_name: LAB3 }),
    build(f) {
      const p = f.page('summary_with_values'); let y = p.header(); y = p.title(y, 'YOUR HEALTH SNAPSHOT', 14);
      p.tiles(y, [R('HGB', 'Hemoglobin', '13.2', 'g/dL', '13.0 - 17.0'), R('WBC', 'WBC Count', '11.8', '10^3/µL', '4.0 - 10.0', 'H'), R('PLT', 'Platelets', '142', '10^3/µL', '150 - 410', 'L'),
        R('GLU_FASTING', 'Glucose Fasting', '112', 'mg/dL', '70 - 100', 'H'), R('HBA1C', 'HbA1c', '6.4', '%', '4.0 - 5.6', 'H'), R('CHOL_TOTAL', 'Total Cholesterol', '212', 'mg/dL', '< 200', 'H'),
        R('CREAT', 'Creatinine', '1.0', 'mg/dL', '0.7 - 1.3'), R('TSH', 'TSH', '2.4', 'µIU/mL', '0.27 - 4.20'), R('VITD_25OH', 'Vitamin D', '18.4', 'ng/mL', '30 - 100', 'L')]);
    },
  },
  {
    id: 'fx16-graph-with-value-table-digital', source: 'digital_pdf', tags: ['graph-with-values', 'digital-text-layer', 'single-column-table'],
    desc: 'Cholesterol trend bar chart on top and the current lipid values in a table underneath. Must be kept.', doc: dx('2026-12-01'),
    build(f) {
      const p = f.page('graph'); let y = p.header(); y = p.title(y, 'LIPID TREND', 12);
      y = p.bars(60, y, 480, 190, 'Total Cholesterol (mg/dL) by year', [2020, 2021, 2022, 2023, 2024, 2025].map((l, i) => ({ label: String(l), v: [231, 224, 219, 226, 214, 208][i] })), [0, 100, 200, 300]);
      y = p.section(y + 6, 'Current Lipid Values'); p.rows(y, lipidMg({ nonhdl: false }).slice(0, 4));
    },
  },
  {
    id: 'fx17-graph-only-page-removed-digital', source: 'digital_pdf', tags: ['graph-only', 'multi-page', 'digital-text-layer'],
    desc: 'Page 1 holds values; page 2 is a trend line chart with axis labels only and no result table. Page 2 should be removed.', doc: dx('2026-10-01', { lab_name: LAB2 }),
    build(f) {
      let p = f.page(); let y = p.header(); y = p.title(y, 'DIABETES PROFILE'); y = p.section(y, 'Blood Sugar');
      p.rows(y, [R('GLU_FASTING', 'Glucose Fasting', '104', 'mg/dL', '70 - 100', 'H'), R('HBA1C', 'HbA1c', '6.0', '%', '4.0 - 5.6', 'H')]);
      p = f.page('graph', { keep: false, removed: true }); y = p.header(true);
      p.lines(60, y + 20, 480, 260, 'HbA1c trend (last 6 results)', ['Jan', 'Mar', 'May', 'Jul', 'Sep', 'Oct'].map((l, i) => ({ label: l, v: [5.6, 5.7, 5.9, 5.8, 6.1, 6.0][i] })), [5.0, 5.5, 6.0, 6.5, 7.0]);
    },
  },
  {
    id: 'fx18-cover-summary-blank-removed-digital', source: 'digital_pdf', tags: ['cover-page', 'summary-no-values', 'blank-page', 'multi-page', 'digital-text-layer'],
    desc: 'Four pages: cover page, values page, fully blank page, and a text-only overview page. Pages 1, 3 and 4 should be removed.', doc: dx('2026-02-14', { lab_name: LAB3 }),
    build(f) {
      let p = f.page('cover', { keep: false, removed: true }); p.footer = false;
      p.text(297, 250, f.doc.lab_name, { size: 24, bold: true, align: 'c' }); p.text(297, 290, 'Annual Health Check Report', { size: 16, align: 'c' });
      p.text(297, 330, `Prepared for: ${f.doc.patient_name}`, { size: 12, align: 'c' }); p.text(297, 350, 'Confidential - synthetic test document', { size: 10, align: 'c' });
      p = f.page(); let y = p.header(); y = p.title(y, 'RENAL AND ELECTROLYTES'); y = p.section(y, 'Kidney Function'); y = p.rows(y, kft().slice(0, 3)); y = p.section(y + 12, 'Electrolytes'); p.rows(y, lytes());
      p = f.page('blank', { keep: false, removed: true }); p.footer = false;
      p = f.page('summary', { keep: false, removed: true }); y = p.header(true); y = p.title(y, 'REPORT OVERVIEW', 13);
      p.paragraph(40, y, ['This report covers the kidney function and electrolyte panels.', 'Samples were received and processed by the laboratory.', 'Detailed results are on the previous pages.', 'Please consult your doctor to discuss the findings.']);
    },
  },
  {
    id: 'fx19-scanned-skewed-image-png', source: 'image', upper: true, tags: ['scanned', 'skewed', 'noisy', 'blurred', 'single-column-table', 'image-png'],
    desc: 'Flatbed-scan style PNG of a CBC page: rotated 3.2 degrees, blurred, noisy, with speckles. Upper case only because the renderer has an upper-case font.', doc: dx('2025-10-20', { lab_name: LAB2 }),
    raster: { S: 2.5, format: 'png', angle: 3.2, scale: 0.98, blur: true, noise: 22, speckles: 90, light: [0.93, 1.0], ink: [12, 12, 12], paper: [238, 238, 236], bg: [190, 190, 190] },
    build(f) { const p = f.page(); let y = p.header(); y = p.title(y, 'COMPLETE BLOOD COUNT'); y = p.section(y, 'Complete Blood Count'); y = p.rows(y, cbc()); y = p.section(y + 12, 'Differential Count'); p.rows(y, diff()); },
  },
  {
    id: 'fx20-phone-photo-jpeg', source: 'image', upper: true, tags: ['phone-photo', 'skewed', 'uneven-lighting', 'background-visible', 'single-column-table', 'image-jpeg'],
    desc: 'Phone-photo style JPEG of a liver panel: page rotated -2.6 degrees, shrunk on a dark table, uneven lighting, warm tint, slight blur.', doc: dx('2026-01-09', { lab_name: LAB3 }),
    raster: { S: 3, format: 'jpg', quality: 72, angle: -2.6, scale: 0.9, blur: true, noise: 14, speckles: 0, light: [0.7, 1.08], ink: [20, 18, 16], paper: [250, 244, 228], bg: [62, 46, 34] },
    build(f) { const p = f.page(); let y = p.header(); y = p.title(y, 'LIVER FUNCTION TEST'); y = p.section(y, 'Liver Function Test'); p.rows(y, lft()); },
  },
  {
    id: 'fx21-scanned-pdf-no-text-layer', source: 'scanned_pdf', upper: true, tags: ['scanned', 'no-text-layer', 'multi-page', 'skewed', 'single-column-table', 'pair-with-fx22'],
    desc: 'Image-only PDF (no text layer), two pages, slightly skewed. Same content as fx22 (digital) except upper-casing.', doc: dx('2026-02-10'),
    raster: { S: 2.5, format: 'jpg', quality: 55, angle: 0.8, scale: 0.99, blur: true, noise: 16, speckles: 30, light: [0.95, 1.0], ink: [14, 14, 14], paper: [240, 240, 238], bg: [200, 200, 200] },
    build: pairContent,
  },
  {
    id: 'fx22-digital-pdf-text-layer', source: 'digital_pdf', tags: ['digital-text-layer', 'multi-page', 'single-column-table', 'pair-with-fx21'],
    desc: 'Digital PDF with a real text layer; same content as fx21 which is image-only.', doc: dx('2026-02-10'), reportId: 'EX-21-0001',
    build: pairContent,
  },
  {
    id: 'fx23-same-day-lipid-digital', source: 'digital_pdf', tags: ['same-day-pair', 'abbreviations', 'single-column-table', 'digital-text-layer'],
    desc: 'First of two reports for Test Patient A on 2026-03-14 (see fx24). Lipid profile with TGL and short names.', doc: dx('2026-03-14', { lab_name: LAB2 }), reportId: 'SP-4410',
    mustNotMerge: [['CHOL_TOTAL', 'HDL_C', 'LDL_C', 'VLDL_C']],
    build(f) { const p = f.page(); let y = p.header(); y = p.title(y, 'LIPID PROFILE'); y = p.section(y, 'Lipid Profile'); p.rows(y, lipidMg({ chol: 'T. Cholesterol', tg: 'TGL', hdl: 'HDL-C', ldl: 'LDL-C', vldl: 'VLDL', nonhdl: false })); },
  },
  {
    id: 'fx24-same-day-thyroid-digital', source: 'digital_pdf', tags: ['same-day-pair', 'single-column-table', 'digital-text-layer', 'look-alikes'],
    desc: 'Second of two reports for Test Patient A on 2026-03-14 (see fx23), issued by the same lab with a different report ID.', doc: dx('2026-03-14', { lab_name: LAB2 }), reportId: 'SP-4411',
    mustNotMerge: [['T3_TOTAL', 'FT3'], ['T4_TOTAL', 'FT4']],
    build(f) {
      const p = f.page(); let y = p.header(); y = p.title(y, 'THYROID FUNCTION TEST'); y = p.section(y, 'Thyroid Function Test');
      p.rows(y, [R('T3_TOTAL', 'T3, Total', '1.3', 'ng/mL', '0.8 - 2.0'), R('T4_TOTAL', 'T4, Total', '8.4', 'µg/dL', '5.1 - 14.1'), R('FT3', 'T3, Free', '3.1', 'pg/mL', '2.0 - 4.4'), R('FT4', 'T4, Free', '1.1', 'ng/dL', '0.93 - 1.70'), R('TSH', 'TSH', '3.1', 'µIU/mL', '0.27 - 4.20')]);
    },
  },
  {
    id: 'fx25-trend-2014-lipid-digital', source: 'digital_pdf', tags: ['trend-pair', 'old-layout', 'single-column-table', 'digital-text-layer', 'look-alikes'],
    desc: 'Lipid profile from 2014 for Test Patient A (age 33), in mg/dL. Trend partner of fx26 (2026, mmol/L).', doc: dx('2014-06-17', { lab_name: LAB2 }), age: '33 Y / Male', reportId: 'SP-0912',
    mustNotMerge: [['CHOL_TOTAL', 'HDL_C', 'LDL_C', 'VLDL_C']],
    build(f) {
      const p = f.page(); let y = p.header(); y = p.title(y, 'LIPID PROFILE'); y = p.section(y, 'Lipid Profile');
      p.rows(y, [R('CHOL_TOTAL', 'Total Cholesterol', '238', 'mg/dL', '< 200', 'H'), R('TG', 'Triglycerides', '190', 'mg/dL', '< 150', 'H'), R('HDL_C', 'HDL Cholesterol', '38', 'mg/dL', '> 40', 'L'),
        R('LDL_C', 'LDL Cholesterol', '162', 'mg/dL', '< 100', 'H'), R('VLDL_C', 'VLDL Cholesterol', '38', 'mg/dL', '< 30', 'H')]);
    },
  },
  {
    id: 'fx26-trend-2026-lipid-mmol-digital', source: 'digital_pdf', tags: ['trend-pair', 'mixed-units', 'single-column-table', 'digital-text-layer', 'look-alikes'],
    desc: 'Lipid profile from 2026 for Test Patient A (age 45), in mmol/L. Same person as fx25; unit conversion needed for the trend.', doc: dx('2026-06-20', { lab_name: LAB3 }), reportId: 'FH-77310',
    mustNotMerge: [['CHOL_TOTAL', 'HDL_C', 'LDL_C']],
    build(f) {
      const p = f.page(); let y = p.header(); y = p.title(y, 'LIPID PROFILE'); y = p.section(y, 'Lipid Profile');
      p.rows(y, [R('CHOL_TOTAL', 'Total Cholesterol', '5.3', 'mmol/L', '< 5.2', 'H'), R('TG', 'Triglyceride', '1.6', 'mmol/L', '< 1.7'), R('HDL_C', 'HDL Cholesterol', '1.2', 'mmol/L', '> 1.0'), R('LDL_C', 'LDL Cholesterol', '3.4', 'mmol/L', '< 3.4')]);
    },
  },
  {
    id: 'fx27-prescription-handwritten-jpeg', source: 'image', upper: true, tags: ['handwritten', 'prescription', 'no-values', 'phone-photo', 'image-jpeg'],
    desc: 'Handwritten-style prescription photo with jittered strokes on lined paper. Stored and labelled only; no values or medicine names are expected from it.',
    doc: { type: 'prescription', date: '2026-03-14', lab_name: 'Example Family Clinic', doctor: 'Dr. Example Physician', handwritten: true }, reportId: 'N/A',
    raster: { S: 2, format: 'jpg', quality: 70, angle: 1.5, scale: 0.94, blur: true, noise: 10, speckles: 10, light: [0.82, 1.05], ink: [26, 38, 120], paper: [250, 247, 235], bg: [70, 58, 48] },
    build(f) {
      const p = f.page('other'); p.footer = false;
      for (let i = 0; i < 16; i++) p.line(50, 150 + i * 36, 545, 150 + i * 36, 0.3, 0.75);
      const H = (x, y, s, size = 15) => p.text(x, y, s, { size, hand: true });
      H(60, 70, 'DR. EXAMPLE PHYSICIAN', 17); H(60, 98, 'EXAMPLE FAMILY CLINIC', 12); H(380, 98, 'DATE: 14/03/2026', 12);
      H(60, 150, 'PT: TEST PATIENT A   45 Y / M', 14); H(60, 200, 'RX', 22);
      H(90, 240, '1. MEDICINE A  1-0-1  X 5 DAYS'); H(90, 276, '2. MEDICINE B  0-0-1  X 10 DAYS'); H(90, 312, '3. MEDICINE C  SOS');
      H(90, 384, 'REVIEW AFTER 1 WEEK'); H(380, 520, 'DR. E. PHYSICIAN', 13);
    },
  },
];
