// STORY-124 test helper: made-up health check-ups in two layouts. In the first every test has its own heading ("Creatinine - Serum"), its row repeats the name with a short code in front and an
// abbreviation behind ("CREA CREATININE - (CREA)"), a method line follows, and a few lines of explanation may stand before the next test. In the second the patient's block stands on every page.
// The choice, order and wording of the tests, the columns, and every value, range, method and person are made up. No real laboratory or report is copied here.
import type { PositionedText, TextItem } from '../../src/extraction/parse.ts';

/** One printed row: label, value, unit, range, and the code it must get. */
export type Printed = [label: string, value: string, unit: string, range: string, code: string | null];
export interface Block { heading: string; rows: Printed[]; method?: string; text?: string[] }

const COLS = [40, 300, 370, 450] as const;
const H = 9, CW = 4.6;
export type Put = { text: string; kind: 'head' | 'columns' | 'heading' | 'row' | 'method' | 'text' | 'foot' };
export interface BuiltPage { page: PositionedText; lines: (Put & { y: number; of: number })[] }
/** `extra`: lines set under the last block of a page (1-based), 12 points apart after a gap of 24. */
export interface Options { lines?: string[]; perPage?: number; columns?: boolean; noText?: boolean; extra?: Record<number, string[]> }

export const HEAD = ['Alpha Diagnostics Laboratory', 'Patient Name : Alpha Synthetic', 'Age / Sex : 38 Years / Female', 'Collected : 12-01-2026', 'Reported : 13-01-2026'];

/** The pages of a report: the patient's block and the column heads on each, then `perPage` tests. */
export function checkup(blocks: readonly Block[], o: Options = {}): BuiltPage[] {
  const per = o.perPage ?? 4;
  const groups: { b: Block; i: number }[][] = [];
  blocks.forEach((b, i) => { const last = groups.at(-1); if (last && last.length < per) last.push({ b, i }); else groups.push([{ b, i }]); });
  return groups.map((group, p) => {
    const items: TextItem[] = [];
    const lines: BuiltPage['lines'] = [];
    let y = 24;
    const put = (text: string, kind: Put['kind'], of: number, gap: number, cells?: string[]): void => {
      y += gap;
      (cells ?? [text]).forEach((t, c) => { if (t !== '') items.push({ text: t, x: cells ? COLS[c]! : COLS[0], y, w: t.length * CW, h: H }); });
      lines.push({ text, kind, y, of });
    };
    for (const l of o.lines ?? HEAD) put(l, 'head', -1, 14);
    if (o.columns !== false) put('Test Name Result Unit Reference Range', 'columns', -1, 22, ['Test Name', 'Result', 'Unit', 'Reference Range']);
    for (const { b, i } of group) {
      put(b.heading, 'heading', i, 30);
      for (const r of b.rows) { put(r.slice(0, 4).join(' '), 'row', i, 16, r.slice(0, 4) as string[]); if (b.method) put(b.method, 'method', i, 12); }
      if (!o.noText) b.text?.forEach((t, k) => put(t, 'text', i, k === 0 ? 20 : 12));
    }
    o.extra?.[p + 1]?.forEach((t, k) => put(t, 'text', group.at(-1)!.i, k === 0 ? 24 : 12));
    y = Math.max(790, y + 20);
    put(`Page ${p + 1} of ${groups.length}`, 'foot', -1, 20);
    return { page: { page: p + 1, width: 595, height: Math.max(842, y + 32), items, images: [], invisibleText: false }, lines };
  });
}

const one = (heading: string, label: string, value: string, unit: string, range: string, code: string | null, method: string, ...text: string[]): Block => ({ heading, rows: [[label, value, unit, range, code]], method, text });

/** 93 rows: single tests, panels and a urine examination. */
export const REPORT: readonly Block[] = [
  one('HbA1c - Whole Blood', 'HBA1C GLYCOSYLATED HEMOGLOBIN - (HBA1C)', '5.4', '%', '4.0 - 5.6', 'HBA1C', 'Method: HPLC', 'Interpretation', 'The test shows the average glucose of about three months.', 'Note: a low haemoglobin can change the result of this test.'),
  one('Apolipoprotein A1 - Serum', 'APOA APOLIPOPROTEIN A1 - (APO A1)', '142', 'mg/dL', '108 - 225', 'APO_A1', 'Method: Immunoturbidimetry'),
  one('CA 125 - Serum', 'CA125 CANCER ANTIGEN 125 - (CA 125)', '9.8', 'U/mL', '0.0 - 35.0', 'CA125', 'Method: CMIA'),
  one('Calcium - Serum', 'CA CALCIUM TOTAL - (CA)', '9.4', 'mg/dL', '8.6 - 10.2', 'CA', 'Method: Photometric'),
  one('Folate - Serum', 'FOL FOLIC ACID - (FOLATE)', '12.0', 'ng/mL', '3.1 - 20.5', 'FOLATE', 'Method: CMIA (Folate binding protein)'),
  one('Transferrin - Serum', 'TRF TRANSFERRIN - (TRF)', '246', 'mg/dL', '200 - 360', 'TRANSFERRIN', 'Method: Immunoturbidimetry'),
  one('Potassium - Serum', 'K POTASSIUM - (K)', '4.2', 'mmol/L', '3.5 - 5.1', 'K', 'Method: ISE, Indirect'),
  { heading: 'Liver Function Test - Serum', method: 'Method: Spectrophotometry', rows: [
    ['BILT BILIRUBIN TOTAL - (TBIL)', '0.7', 'mg/dL', '0.2 - 1.2', 'BILI_TOTAL'], ['BILD BILIRUBIN DIRECT - (DBIL)', '0.2', 'mg/dL', '0.0 - 0.3', 'BILI_DIRECT'], ['BILI BILIRUBIN INDIRECT - (IBIL)', '0.5', 'mg/dL', '0.1 - 1.0', 'BILI_INDIRECT'],
    ['SGOT ASPARTATE AMINOTRANSFERASE - (AST)', '21', 'U/L', '5 - 34', 'AST'], ['SGPT ALANINE AMINOTRANSFERASE - (ALT)', '18', 'U/L', '5 - 55', 'ALT'], ['ALKP ALKALINE PHOSPHATASE - (ALP)', '74', 'U/L', '40 - 150', 'ALP'],
    ['GGTP GAMMA GLUTAMYL TRANSPEPTIDASE - (GGTP)', '19', 'U/L', '5 - 40', 'GGT'], ['TPRO TOTAL PROTEIN - (TP)', '7.2', 'g/dL', '6.4 - 8.3', 'PROTEIN_TOTAL'], ['ALBU ALBUMIN - (ALB)', '4.3', 'g/dL', '3.5 - 5.0', 'ALBUMIN'], ['GLOB GLOBULIN - (GLOB)', '2.9', 'g/dL', '2.3 - 3.5', 'GLOBULIN'], ['AGR ALBUMIN GLOBULIN RATIO - (A/G)', '1.5', '', '1.0 - 2.1', 'AG_RATIO']] },
  one('Creatinine - Serum', 'CREA CREATININE - (CREA)', '0.84', 'mg/dL', '0.50 - 1.10', 'CREAT', 'Method: Jaffe Kinetic, IDMS traceable', 'Interpretation', 'Creatinine is made by muscle and cleared by the kidney.', 'Increased in: kidney disease, dehydration'),
  one('Lactate Dehydrogenase(LDH) - Serum', 'LDH LACTATE DEHYDROGENASE - (LDH)', '171', 'U/L', '120 - 246', 'LDH', 'Method: UV kinetic'),
  one('Iron Binding Capacity - Serum', 'TIBC TOTAL IRON BINDING CAPACITY - (TIBC)', '322', 'ug/dL', '250 - 425', 'TIBC', 'Method: Calculated'),
  one('Glucose Fasting - Plasma', 'GLUF GLUCOSE FASTING - (FBS)', '92', 'mg/dL', '70 - 100', 'GLU_FASTING', 'Method: Hexokinase'),
  one('Hs CRP - Serum', 'HSCRP HIGH SENSITIVE CRP - (HSCRP)', '0.7', 'mg/L', '0.0 - 3.0', 'HS_CRP', 'Method: Immunoturbidimetry, latex enhanced'),
  one('Prolactin - Serum', 'PRL PROLACTIN - (PRL)', '11.6', 'ng/mL', '5.2 - 26.5', 'PROLACTIN', 'Method: CMIA'),
  one('25 OH Vitamin D - Serum', 'VITD 25-OH VITAMIN D - (VIT D)', '33.1', 'ng/mL', '30 - 100', 'VITD_25OH', 'Method: CLIA, competitive'),
  one('Cortisol Morning - Serum', 'CORT CORTISOL MORNING - (CORT)', '11.4', 'ug/dL', '5.0 - 23.0', 'CORTISOL_AM', 'Method: CMIA'),
  one('GFR Estimated - Serum', 'EGFR GLOMERULAR FILTRATION RATE ESTIMATED - (EGFR)', '88', 'mL/min/1.73m2', '60 - 120', 'EGFR', 'Method: CKD-EPI, calculated'),
  one('Sodium - Serum', 'NA SODIUM - (NA)', '139', 'mmol/L', '136 - 145', 'NA', 'Method: ISE, Indirect'),
  { heading: 'Lipid Profile - Serum', method: 'Method: CHOD-PAP', rows: [
    ['CHO CHOLESTEROL TOTAL - (CHOL)', '171', 'mg/dL', '125 - 200', 'CHOL_TOTAL'], ['TRIG TRIGLYCERIDES - (TG)', '104', 'mg/dL', '40 - 150', 'TG'], ['HDLC HDL CHOLESTEROL - (HDL)', '52', 'mg/dL', '40 - 60', 'HDL_C'],
    ['LDLC LDL CHOLESTEROL - (LDL)', '98', 'mg/dL', '60 - 130', 'LDL_C'], ['VLDL VLDL CHOLESTEROL - (VLDL)', '21', 'mg/dL', '5 - 40', 'VLDL_C'], ['NHDL NON HDL CHOLESTEROL - (NON-HDL)', '119', 'mg/dL', '80 - 160', 'NON_HDL_C'],
    ['TCHR TOTAL CHOLESTEROL HDL RATIO - (TC/HDL)', '3.3', '', '0.0 - 5.0', 'CHOL_HDL_RATIO'], ['LHR LDL HDL RATIO - (LDL/HDL)', '1.9', 'ratio', '0.0 - 3.5', 'LDL_HDL_RATIO']] },
  one('Estimated Average Glucose - Whole Blood', 'EAG ESTIMATED AVERAGE GLUCOSE - (EAG)', '108', 'mg/dL', '68 - 126', 'EAG', 'Method: Calculated'),
  one('Ferritin - Serum', 'FERR FERRITIN - (FERR)', '48', 'ng/mL', '10 - 290', 'FERRITIN', 'Method: CMIA'),
  one('Urea Nitrogen - Serum', 'BUN UREA NITROGEN - (BUN)', '11.2', 'mg/dL', '7 - 20', 'BUN', 'Method: Calculated'),
  one('Total CPK - Serum', 'CPK CREATINE PHOSPHOKINASE - (CPK)', '96', 'U/L', '26 - 192', 'CK', 'Method: UV kinetic'),
  one('Homocysteine - Serum', 'HCY HOMOCYSTEINE - (HCY)', '9.8', 'umol/L', '5.0 - 13.9', 'HCY', 'Method: Enzymatic cycling'),
  one('Testosterone Total - Serum', 'TEST TESTOSTERONE TOTAL - (TESTO)', '28', 'ng/dL', '14 - 76', 'TESTO_TOTAL', 'Method: CMIA, competitive'),
  one('Vitamin B12 - Serum', 'B12 VITAMIN B12 - (B12)', '412', 'pg/mL', '200 - 900', 'VITB12', 'Method: CMIA (Intrinsic factor)'),
  one('Insulin Fasting - Serum', 'INS INSULIN FASTING - (INS)', '7.2', 'uIU/mL', '3.0 - 25.0', 'INSULIN_FASTING', 'Method: CMIA'),
  one('BUN Creatinine Ratio - Serum', 'BCR BUN CREATININE RATIO - (BUN/CREA)', '13.3', 'ratio', '6.0 - 22.0', 'BUN_CREAT_RATIO', 'Method: Calculated'),
  one('Magnesium - Serum', 'MG MAGNESIUM - (MG)', '2.0', 'mg/dL', '1.6 - 2.6', 'MG', 'Method: Photometric'),
  one('ESR - Whole Blood', 'SED ERYTHROCYTE SEDIMENTATION RATE - (SED)', '11', 'mm/hr', '0 - 20', 'ESR', 'Method: Westergren, automated'),
  one('Copper - Serum', 'CU COPPER - (CU)', '102', 'ug/dL', '80 - 155', 'CU', 'Method: ICP-MS'),
  one('Iron - Serum', 'FE IRON - (FE)', '78', 'ug/dL', '50 - 170', 'IRON', 'Method: Photometric'),
  { heading: 'Complete Blood Count - Whole Blood', method: 'Method: Impedance', rows: [
    ['HB HEMOGLOBIN - (HB)', '13.1', 'g/dL', '12.0 - 15.0', 'HGB'], ['RBC RED CELL COUNT - (RBC)', '4.5', 'million/uL', '3.8 - 4.8', 'RBC'], ['PCV PACKED CELL VOLUME - (PCV)', '39', '%', '36 - 46', 'HCT'], ['MCV MEAN CORPUSCULAR VOLUME - (MCV)', '87', 'fL', '83 - 101', 'MCV'],
    ['MCH MEAN CORPUSCULAR HEMOGLOBIN - (MCH)', '29', 'pg', '27 - 32', 'MCH'], ['MCHC MEAN CORPUSCULAR HEMOGLOBIN CONCENTRATION - (MCHC)', '33', 'g/dL', '32 - 36', 'MCHC'], ['RDW RED CELL DISTRIBUTION WIDTH - (RDW-CV)', '13.2', '%', '11.5 - 14.5', 'RDW_CV'],
    ['WBC TOTAL WBC COUNT - (WBC)', '6400', 'cells/cumm', '4000 - 10000', 'WBC'], ['PLAT PLATELETS - (PLAT)', '240000', '/cumm', '150000 - 410000', 'PLT'], ['MPV MEAN PLATELET VOLUME - (MPV)', '9.1', 'fL', '7.0 - 11.0', 'MPV'], ['PDW PLATELET DISTRIBUTION WIDTH - (PDW)', '12.1', 'fL', '9.0 - 17.0', 'PDW'], ['PCT PLATELETCRIT - (PCT)', '0.22', '%', '0.15 - 0.40', 'PLATELETCRIT'],
    ['NEUT NEUTROPHILS - (NEUT)', '58', '%', '40 - 80', 'NEUT_PCT'], ['LYMP LYMPHOCYTES - (LYMPH)', '33', '%', '20 - 40', 'LYMPH_PCT'], ['MONO MONOCYTES - (MONO)', '5', '%', '2 - 10', 'MONO_PCT'], ['EOSI EOSINOPHILS - (EOS)', '3', '%', '1 - 6', 'EOS_PCT'], ['BASO BASOPHILS - (BASO)', '1', '%', '0 - 2', 'BASO_PCT'],
    ['ANC NEUTROPHILS ABSOLUTE - (ANC)', '3.7', '10^3/uL', '1.8 - 7.7', 'NEUT_ABS'], ['ALC LYMPHOCYTES ABSOLUTE - (ALC)', '2.1', '10^3/uL', '1.0 - 4.8', 'LYMPH_ABS'], ['AEC EOSINOPHILS ABSOLUTE - (AEC)', '0.2', '10^3/uL', '0.0 - 0.5', 'EOS_ABS'], ['AMC MONOCYTES ABSOLUTE - (AMC)', '0.3', '10^3/uL', '0.1 - 0.9', 'MONO_ABS']] },
  one('Uric Acid - Serum', 'UA URIC ACID - (UA)', '4.6', 'mg/dL', '2.4 - 6.0', 'URIC_ACID', 'Method: Uricase, colorimetric', 'Interpretation', 'Some foods and medicines raise this value for a few days.'),
  one('Lipase - Serum', 'LIP LIPASE - (LIP)', '34', 'U/L', '12 - 53', 'LIPASE', 'Method: Colorimetric'),
  one('Lipoprotein (a) - Serum', 'LPA LIPOPROTEIN A - (LP(A))', '14', 'mg/dL', '0 - 30', 'LPA', 'Method: Immunoturbidimetry'),
  one('TSH - Serum', 'THY THYROID STIMULATING HORMONE - (THY)', '2.31', 'uIU/mL', '0.40 - 4.50', 'TSH', 'Method: CMIA, two step', 'Comments', 'The level of this hormone is highest at night and lowest in the afternoon.'),
  one('Apolipoprotein B - Serum', 'APOB APOLIPOPROTEIN B - (APO B)', '84', 'mg/dL', '60 - 117', 'APO_B', 'Method: Immunoturbidimetry'),
  one('CEA - Serum', 'CEA CARCINOEMBRYONIC ANTIGEN - (CEA)', '1.2', 'ng/mL', '0.0 - 5.0', 'CEA', 'Method: CMIA'),
  one('Phosphorus - Serum', 'PHOS PHOSPHORUS INORGANIC - (PHOS)', '3.6', 'mg/dL', '2.5 - 4.5', 'PHOS', 'Method: Photometric, UV'),
  one('Rheumatoid Factor - Serum', 'RF RHEUMATOID FACTOR - (RA)', '6', 'IU/mL', '0 - 14', 'RF', 'Method: Immunoturbidimetry'),
  one('Zinc - Serum', 'ZN ZINC - (ZN)', '84', 'ug/dL', '60 - 120', 'ZN', 'Method: ICP-MS'),
  one('Chloride - Serum', 'CL CHLORIDE - (CL)', '103', 'mmol/L', '98 - 107', 'CL', 'Method: ISE, Indirect'),
  { heading: 'Thyroid Profile - Serum', method: 'Method: CMIA', rows: [['T3 TRIIODOTHYRONINE TOTAL - (T3)', '1.1', 'ng/mL', '0.6 - 1.8', 'T3_TOTAL'], ['T4 THYROXINE TOTAL - (T4)', '7.9', 'ug/dL', '4.9 - 11.7', 'T4_TOTAL'],
    ['FT3 FREE TRIIODOTHYRONINE - (FT3)', '2.9', 'pg/mL', '1.7 - 3.7', 'FT3'], ['FT4 FREE THYROXINE - (FT4)', '1.1', 'ng/dL', '0.7 - 1.5', 'FT4']] },
  one('Urea - Serum', 'UREA UREA - (UREA)', '24', 'mg/dL', '15 - 40', 'UREA', 'Method: Urease, kinetic'),
  one('Amylase - Serum', 'AMY AMYLASE - (AMY)', '61', 'U/L', '30 - 118', 'AMYLASE', 'Method: Enzymatic'),
  one('Transferrin Saturation - Serum', 'TSAT TRANSFERRIN SATURATION - (TSAT)', '24', '%', '15 - 50', 'TSAT', 'Method: Calculated'),
  // the other sample: nothing in it may ever be accepted, and its page holds
  { heading: 'Urine Routine Examination - Urine', method: 'Method: Dipstick', rows: [['USG SPECIFIC GRAVITY - (SG)', '1.015', '', '1.005 - 1.030', 'URINE_SG'], ['UPH REACTION - (PH)', '6.0', '', '4.6 - 8.0', 'URINE_PH'], ['UPRO PROTEIN - (PRO)', 'Nil', '', 'Nil', 'URINE_PROTEIN'], ['UGLU GLUCOSE - (GLU)', 'Nil', '', 'Nil', 'URINE_GLUCOSE'],
    ['UWBC PUS CELLS - (WBC)', '2-4', '/hpf', '0-5', 'URINE_PUS_CELLS'], ['URBC RED BLOOD CELLS - (RBC)', 'Nil', '/hpf', '0-2', 'URINE_RBC']] },
];
export const rowsOf = (blocks: readonly Block[]): Printed[] => blocks.flatMap((b) => b.rows);

// ---------- the second layout: a package report. The patient's block is a grid on every page, with the sample of that page; a test's heading has no sample, a "Method:" and an "Instrument:" line stand
// under each row, a range can go on in its own column, results can be words, and pages of explanation have no row. One letterhead picture as large as the page lies under the text of all of them.
const GRID = [40, 140, 320, 430] as const;
const TABLE_X = { heading: 40, name: 48, method: 48, value: 280, unit: 350, range: 430 } as const;
/** `range`: each text is one line of the range column. `wrap`: the rest of the name, on the next line. */
export interface SheetRow { name: string; wrap?: string; value: string; unit?: string; range?: string[]; code: string | null }
export interface Sheet { sample: string; department?: string; /** In order: a heading, a row, or a line of text. */ body: (string | SheetRow | { text: string })[] }
export const LETTERHEAD = { x: 0, y: 0, w: 595, h: 842, samePicture: 'letterhead', onPages: 9 };

const r = (name: string, value: string, unit: string, range: string | string[], code: string | null, wrap?: string): SheetRow => ({ name, value, unit, range: Array.isArray(range) ? range : [range], code, ...(wrap ? { wrap } : {}) });
const say = (...texts: string[]): { text: string }[] => texts.map((text) => ({ text }));
/** Headings and names are ordinary words; the package, the instruments and every value are made up. */
export const PACKAGE: readonly Sheet[] = [
  { sample: 'Fluoride Plasma', body: ['Blood Sugar', r('Fasting Blood Sugar', '93.0', 'mg/dl', '70 - 110', 'GLU_FASTING'), ...say('The value is lower after many hours without food and with some medicines.')] },
  { sample: 'EDTA Blood', body: ['Glycated Hemoglobin', r('HbA1c (Glycated Hemoglobin)', '6.3', '%', '4.0 - 6.0', 'HBA1C'), { name: 'Estimated Average Glucose', value: '134.1', code: 'EAG' },
    ...say('INTERPRETATION:', 'GUIDE OF THE EXAMPLE SOCIETY (EXS):', 'Age > 18 Years', 'The result stands for the sugar of some three months and may be low in kidney disease.', 'anaemia.')] },
  { sample: 'EDTA Blood', department: 'HAEMATOLOGY', body: ['Hemogram', r('Hemoglobin', '14.4', 'g/dL', '13.5-17.5', 'HGB'), r('Total WBC Count', '6.7', '10^3/uL', '4.0-11.0', 'WBC'), r('Packed Cell Volume (PCV)', '43.6', '%', '41.0-53.0', 'HCT'),
    { name: 'Mentzer Index', value: '19', unit: 'Ratio', code: 'MENTZER' }, 'Differential Count', r('Lymphocytes, Absolute', '2.2', '10^3/uL', '1.0-4.8', 'LYMPH_ABS'), r('Platelets', '236', '10^3/uL', '150-450', 'PLT')] },
  { sample: 'Serum', body: ['Renal Function Test', r('S. Creatinine', '0.9', 'mg/dl', '0.6 - 1.2', 'CREAT'), r('Uric Acid', '5.2', 'mg/dl', '3.4 - 7.0', 'URIC_ACID'), r('Sodium', '138.0', 'mmol/L', '135 - 145', 'NA'),
    r('Chloride', '102.0', 'mmol/L', '96 - 106', 'CL'), r('Urea', '28.0', 'mg/dl', '15 - 40', 'UREA'), { name: 'Urea Creatinine Ratio', value: '31.1', unit: 'Ratio', code: 'UREA_CREAT_RATIO' }] },
  { sample: 'Serum', body: [...say('This value depends on the muscles and on how well the kidneys work.', 'Heavy Exercise', 'Fever And Thirst')] },
  { sample: 'Serum', body: ['Lipid Panel', r('Cholesterol', '173.0', 'mg/dl', ['Desirable : <200', 'Borderline: 200-239', 'High : >/=240'], 'CHOL_TOTAL'),
    r('Triglycerides', '116.0', 'mg/dl', ['Desirable : <150', 'Borderline : 150-199', 'High : >=200'], 'TG'), r('HDL Cholesterol', '46.0', 'mg/dl', '40 - 60', 'HDL_C'),
    r('VLDL', '23.2', 'mg/dl', '<30', 'VLDL_C'), r('TC/HDL Ratio', '3.8', 'Ratio', '3.0 - 5.0', 'CHOL_HDL_RATIO')] },
  { sample: 'EDTA Blood', department: 'HAEMATOLOGY', body: ['Sedimentation Rate', r('ESR (Westergren)', '8', 'mm/hr', '0-15', 'ESR')] },
  { sample: 'Urine', department: 'CLINICAL PATHOLOGY', body: ['Complete Urine Examination', 'PHYSICAL EXAMINATION', r('Color', 'Straw', '', 'Straw', 'URINE_COLOUR'), { name: 'Quantity', value: '25.0', unit: 'mL', code: 'URINE_VOLUME' }, 'CHEMICAL EXAMINATION', r('Urine pH', '6.5', '', '5.0 - 8.5', 'URINE_PH'), r('Nitrites', 'Absent', '', 'Absent', 'URINE_NITRITE')] },
  { sample: 'Serum', department: 'IMMUNOLOGY', body: ['CRP', r('CRP', '1.4', 'mg/L', '<6', 'CRP', '(quantitative)'), ...say('The level goes up with an infection and comes down when it ends.'),
    'Cardiac Markers', r('hsCRP (CRP, High', '0.5', 'mg/L', '< 1.0', 'HS_CRP', 'Sensitivity)')] },
  { sample: 'Serum', department: 'IMMUNOLOGY', body: ['Thyroid Panel', r('TSH', '2.46', 'uIU/ml', '0.27-4.20', 'TSH'), r('Total T4', '8.2', 'ug/dl', '5.1-14.1', 'T4_TOTAL'), 'Vitamins', r('Vit B12', '418', 'pg/ml', '211 - 946', 'VITB12')] },
  { sample: 'Serum', department: 'SEROLOGY', body: ['Viral Markers', r('HBsAg', 'Non Reactive', '', 'Non-Reactive', 'HBSAG'), ...say('A reactive result of this test has to be confirmed by another method.', '*** End Of Report ***')] },
];
export const sheetRows = (sheets: readonly Sheet[]): SheetRow[] => sheets.flatMap((s) => s.body.filter((b): b is SheetRow => typeof b !== 'string' && 'code' in b));
export interface PackageOptions { name?: (page: number) => string; /** Lines of the grid, in place of the made-up ones. */ grid?: (page: number, sample: string) => string[][]; product?: string; cover?: boolean; images?: unknown[] }
/** One page for each sheet, behind a cover with no row. */
export function packageReport(sheets: readonly Sheet[], o: PackageOptions = {}): PositionedText[] {
  const pages: PositionedText[] = [];
  const page = (fill: (put: (text: string, x: number, y: number) => void) => void): void => {
    const items: TextItem[] = [];
    fill((text, x, y) => items.push({ text, x, y, w: text.length * CW, h: H }));
    pages.push({ page: pages.length + 1, width: 595, height: 842, items, images: (o.images ?? [LETTERHEAD]) as never, invisibleText: false });
  };
  if (o.cover !== false) page((put) => { put('Annual Health Checkup', 200, 300); put('Alpha Synthetic', 200, 340); put('Male, 38 Yrs', 200, 356); put('Bill No : 1001', 200, 372); });
  sheets.forEach((s, n) => page((put) => {
    const grid = o.grid?.(n + 1, s.sample) ?? [['Patient Name', `: ${o.name?.(n + 1) ?? 'Alpha Synthetic'}`, 'Lab No', ': EX100101'], ['Age/Gender', ': 38Y 3M 2D /Male', 'Collected On', ': 12/Jan/2026 08:10AM'], ['Bill No', ': 1001', 'Received On', ': 12/Jan/2026 02:15PM'],
      ['Referred By', ': Self', 'Reported On', ': 13/Jan/2026 09:30AM'], ['Member Since', ': 04/Mar/2024', 'Sample Temperature', ': Ambient'], ['Sample Type', `: ${s.sample}`, 'Report Status', ': Final Report']];
    grid.forEach((cells, i) => cells.forEach((t, c) => put(t, GRID[c]!, 84 + i * 13)));
    put(`DEPARTMENT OF ${s.department ?? 'BIOCHEMISTRY'}`, 40, 176);
    put(o.product ?? 'Alpha Silver Male Checkup Plan', 40, 192);
    for (const [t, x] of [['Test Name', TABLE_X.heading], ['Result', TABLE_X.value], ['Unit', TABLE_X.unit], ['Reference Range', TABLE_X.range]] as const) put(t, x, 212);
    let y = 232;
    for (const b of s.body) {
      if (typeof b === 'string') { y += 18; put(b, TABLE_X.heading, y); continue; }
      if (!('code' in b)) { y += 13; put(b.text, TABLE_X.heading, y); continue; }
      y += 16; const at = y;
      put(b.name, TABLE_X.name, at); put(b.value, TABLE_X.value, at);
      if (b.unit) put(b.unit, TABLE_X.unit, at);
      b.range?.forEach((t, i) => put(t, TABLE_X.range, at + i * 13));
      if (b.wrap) { y += 13; put(b.wrap, TABLE_X.name, y); }
      put('Method: Example Blue, Direct', TABLE_X.method, y + 11); put('Instrument: Example Analyser EA 400', TABLE_X.method, y + 22);
      y = Math.max(y + 22, at + ((b.range?.length ?? 1) - 1) * 13);
    }
    put(`Page ${n + 1} of ${sheets.length}`, 480, 806); put('Lab No : EX100101', 40, 806);
  }));
  return pages;
}
