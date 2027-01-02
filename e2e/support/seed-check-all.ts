// STORY-127: one made-up report of several pages with more than 90 rows, for the page that checks a whole report: headings, columns, clearly read rows, rows in doubt, tests the app does not know, one row without a
// number, and one printed row that was missed (`MISSED`). The file is drawn here, so the strips are cut from a real page. Invented names of a laboratory and invented values only; nothing here is anyone's.
import { randomUUID } from 'node:crypto';
import { IDS, type Db } from './seed.ts';
import { makeReviewPdf, uploadStored, valueId, type PdfLine } from './seed-review-data.ts';

/** code, name on the paper, value, unit, low, high, then why it waits (default: a clear scan) and the mark on the paper. An empty code: a test the app does not know. */
type Row = [code: string, name: string, value: string, unit: string, low: number | null, high: number | null, why?: string, flag?: string];
const SECTIONS: [heading: string, rows: Row[]][] = [
  ['COMPLETE BLOOD COUNT', [
    ['HGB', 'HAEMOGLOBIN', '13.8', 'g/dL', 13, 17], ['RBC', 'RED BLOOD CELL COUNT', '4.9', 'million/uL', 4.5, 5.5], ['HCT', 'PACKED CELL VOLUME', '41.2', '%', 40, 50], ['MCV', 'MCV', '84.1', 'fL', 83, 101],
    ['MCH', 'MCH', '28.2', 'pg', 27, 32], ['MCHC', 'MCHC', '33.5', 'g/dL', 31.5, 34.5], ['WBC', 'TOTAL LEUCOCYTE COUNT', '6800', '/uL', 4000, 10000], ['PLT', 'PLATELET COUNT', '245000', '/uL', 150000, 410000],
    ['NEUT_PCT', 'NEUTROPHILS', '58', '%', 40, 80], ['LYMPH_PCT', 'LYMPHOCYTES', '32', '%', 20, 40], ['', 'MONOCYTES', '6', '%', 2, 10], ['', 'EOSINOPHILS', '3.5', '%', 1, 6], ['', 'BASOPHILS', '0.5', '%', 0, 2],
    ['NEUT_ABS', 'NEUTROPHILS - ABSOLUTE', '3944', '/uL', 2000, 7000], ['LYMPH_ABS', 'LYMPHOCYTES - ABSOLUTE', '2176', '/uL', 1000, 3000], ['', 'RED CELL DISTRIBUTION WIDTH (RDW-CV)', '13.1', '%', 11.6, 14],
    ['', 'MEAN PLATELET VOLUME', '9.8', 'fL', 7.5, 11.5], ['ESR', 'ERYTHROCYTE SEDIMENTATION RATE', '12', 'mm/hr', 0, 15],
  ]],
  ['LIPID PROFILE - SERUM', [
    ['CHOL_TOTAL', 'CHOLESTEROL - TOTAL', '186', 'mg/dL', 0, 200], ['TG', 'TRIGLYCERIDES', '112', 'mg/dL', 0, 150], ['HDL_C', 'HDL CHOLESTEROL - DIRECT', '46', 'mg/dL', 40, 60, 'lookalike'], ['LDL_C', 'LDL CHOLESTEROL - DIRECT', '118', 'mg/dL', 0, 130, 'lookalike'],
    ['VLDL_C', 'VLDL CHOLESTEROL', '22', 'mg/dL', 7, 35], ['NON_HDL_C', 'NON HDL CHOLESTEROL', '140', 'mg/dL', 0, 160], ['CHOL_HDL_RATIO', 'CHOLESTEROL / HDL RATIO', '4.0', 'ratio', 3, 5, 'range_scale'],
  ]],
  ['LIVER FUNCTION - SERUM', [
    ['BILI_TOTAL', 'BILIRUBIN - TOTAL', '0.8', 'mg/dL', 0.3, 1.2], ['BILI_DIRECT', 'BILIRUBIN - DIRECT', '0.2', 'mg/dL', 0, 0.3], ['BILI_INDIRECT', 'BILIRUBIN - INDIRECT', '0.6', 'mg/dL', 0.2, 0.9], ['ALT', 'S.G.P.T. (ALT)', '31', 'U/L', 5, 45],
    ['AST', 'S.G.O.T. (AST)', '27', 'U/L', 5, 40], ['ALP', 'ALKALINE PHOSPHATASE', '84', 'U/L', 40, 129], ['GGT', 'GAMMA GT', '24', 'U/L', 8, 61], ['PROTEIN_TOTAL', 'PROTEIN - TOTAL', '7.2', 'g/dL', 6.4, 8.3],
    ['ALBUMIN', 'ALBUMIN', '4.3', 'g/dL', 3.5, 5.2], ['GLOBULIN', 'GLOBULIN', '2.9', 'g/dL', 2, 3.5], ['AG_RATIO', 'A : G RATIO', '1.5', 'ratio', 1, 2, 'unitless'],
  ]],
  ['KIDNEY FUNCTION - SERUM', [
    ['CREAT', 'CREATININE', '0.9', 'mg/dL', 0.6, 1.2], ['UREA', 'BLOOD UREA', '28', 'mg/dL', 15, 45], ['BUN', 'BLOOD UREA NITROGEN', '13', 'mg/dL', 7, 21], ['URIC_ACID', 'URIC ACID', '7.9', 'mg/dL', 3.5, 7.2, undefined, 'H'],
    ['NA', 'SODIUM', '139', 'mmol/L', 136, 145], ['K', 'POTASSIUM', '4.4', 'mmol/L', 3.5, 5.1], ['CL', 'CHLORIDE', '102', 'mmol/L', 98, 107], ['', 'CALCIUM', '9.4', 'mg/dL', 8.6, 10.2], ['', 'PHOSPHORUS', '3.5', 'mg/dL', 2.5, 4.5],
  ]],
  ['MAGNESIUM - SERUM', [['', 'MAGNESIUM', '2.1', 'mg/dL', 1.6, 2.6]]],
  ['MUSCLE - SERUM', [['', 'CREATINE KINASE', '96', 'U/L', 30, 200]]],
  ['DIABETES', [
    ['GLU_FASTING', 'GLUCOSE - FASTING', '94', 'mg/dL', 70, 100], ['GLU_PP', 'GLUCOSE - POST PRANDIAL', '128', 'mg/dL', 70, 140], ['HBA1C', 'HBA1C - GLYCATED HB', '5.6', '%', 4, 6], ['EAG', 'ESTIMATED AVERAGE GLUCOSE', '114', 'mg/dL', null, null, 'low_confidence'],
    ['', 'INSULIN - FASTING', '8.2', 'uIU/mL', 2.6, 24.9], ['', 'C-PEPTIDE', '1.9', 'ng/mL', 1.1, 4.4],
  ]],
  ['THYROID - SERUM', [
    ['T3_TOTAL', 'TRIIODOTHYRONINE (T3)', '118', 'ng/dL', 80, 200], ['T4_TOTAL', 'THYROXINE (T4)', '7.9', 'ug/dL', 5.1, 14.1], ['TSH', 'TSH (ULTRASENSITIVE)', '2.40', 'uIU/mL', 0.4, 4.5], ['FT3', 'FREE T3', '3.1', 'pg/mL', 2, 4.4],
    ['FT4', 'FREE T4', '1.2', 'ng/dL', 0.9, 1.7], ['', 'ANTI TPO ANTIBODIES', '9', 'IU/mL', 0, 34],
  ]],
  ['VITAMINS - SERUM', [
    ['VITB12', 'VITAMIN B12', '<150', 'pg/mL', 200, 900, 'inequality'], ['VITD_25OH', 'VITAMIN D (25 - OH)', '31', '', 30, 100, 'unit'], ['', 'FOLIC ACID', '9.6', 'ng/mL', 4.6, 18.7], ['', 'VITAMIN B1', '4.1', 'ug/dL', 2.5, 7.5],
    ['', 'VITAMIN B6', '11', 'ng/mL', 5, 50], ['', 'VITAMIN E', '9.2', 'ug/mL', 5.5, 17],
  ]],
  ['TRACE ELEMENTS - SERUM', [['', 'ZINC', '88', 'ug/dL', 60, 120], ['', 'COPPER', '104', 'ug/dL', 70, 140], ['', 'SELENIUM', '96', 'ug/L', 70, 150], ['', 'IONISED CALCIUM', '4.9', 'mg/dL', 4.5, 5.3]]],
  ['IRON STUDIES - SERUM', [['', 'TOTAL IRON BINDING CAPACITY', '332', 'ug/dL', 250, 425], ['', 'TRANSFERRIN SATURATION', '25.3', '%', 13, 45], ['', 'FERRITIN', '64', 'ng/mL', 30, 400]]],
  ['HEART AND INFLAMMATION', [
    ['', 'HS - CRP', '1.1', 'mg/L', 0, 3], ['', 'HOMOCYSTEINE', '11.4', 'umol/L', 5, 15], ['', 'LIPOPROTEIN (A)', '18', 'mg/dL', 0, 30], ['', 'APOLIPOPROTEIN A1', '142', 'mg/dL', 104, 202], ['', 'APOLIPOPROTEIN B', '92', 'mg/dL', 66, 133],
    ['', 'LACTATE DEHYDROGENASE', '182', 'U/L', 135, 225], ['', 'AMYLASE', '61', 'U/L', 28, 100], ['', 'LIPASE', '33', 'U/L', 13, 60],
  ]],
  ['HORMONES - SERUM', [['', 'CORTISOL - MORNING', '12.6', 'ug/dL', 6, 18], ['', 'TESTOSTERONE - TOTAL', '486', 'ng/dL', 249, 836], ['', 'PROLACTIN', '9.1', 'ng/mL', 4, 15], ['', 'PARATHYROID HORMONE', '38', 'pg/mL', 15, 65]]],
  ['URINE CHEMISTRY', [
    ['URINE_PH', 'PH', '6.0', 'pH', 5, 8, 'row_context'], ['', 'CALCIUM', '11.2', 'mg/dL', null, null], ['', 'CREATININE - SPOT', '98', 'mg/dL', 40, 278], ['', 'MICRO ALBUMIN', '12', 'mg/L', 0, 20], ['', 'ALBUMIN / CREATININE RATIO', '12.2', 'mg/g', 0, 30],
    ['', 'SODIUM', '86', 'mmol/L', 40, 220], ['', 'SPECIFIC GRAVITY', '', '', null, null, 'value_unreadable'], ['', 'UROBILINOGEN', '0.4', 'mg/dL', 0.2, 1],
  ]],
  // a heading the app does not know: its rows are a group of their own, with the heading above
  ['WELLNESS EXTRA', [['CRP', 'C REACTIVE PROTEIN', '2.1', 'mg/L', 0, 5, 'heading_unknown'], ['GLU_RANDOM', 'GLUCOSE - RANDOM', '108', 'mg/dL', 70, 140, 'heading_unknown']]],
];
/** Printed under IRON STUDIES and not in the app: what "Add a missing value" is for. */
export const MISSED = { heading: 'IRON STUDIES - SERUM', name: 'ZYXIN', value: '84', unit: 'ug/dL', range: '60 - 170' };

/** The sample as the reader would store it: what the heading says; `C-PEPTIDE` stands for a row where the paper leaves it open. */
const sampleOf = (heading: string, name: string): string => (name === 'C-PEPTIDE' ? 'unclear' : heading.startsWith('URINE') ? 'urine' : /SERUM|BLOOD/.test(heading) ? 'blood' : 'none');

const TOP = 0.09; const STEP = 0.0255; const LAST = 0.95;
const range = (low: number | null, high: number | null): string => (low === null || high === null ? '' : `${low} - ${high}`);
export interface CheckRowSpec { id: string; code: string; name: string; heading: string; value: string; unit: string; low: number | null; high: number | null; why: string; flag: string | null; page: number; y: number }
/** Where every row stands, and the lines of the file. */
export function layOut(): { rows: CheckRowSpec[]; pages: PdfLine[][] } {
  const rows: CheckRowSpec[] = []; const pages: PdfLine[][] = [];
  let y = LAST;
  const line = (text: string, x: number): void => { if (text !== '') pages[pages.length - 1]!.push({ text, box: [x, y, 0.3, 0.018] }); };
  const next = (need = 1): void => {
    y += STEP;
    if (pages.length > 0 && y + STEP * (need - 1) <= LAST) return;
    pages.push([]); y = 0.03; line(`SYNTHETIC LABORATORY    Made-up report, page ${pages.length}`, 0.08); y = 0.06; line('TEST', 0.1); line('RESULT', 0.52); line('UNIT', 0.64); line('REFERENCE RANGE', 0.77); y = TOP;
  };
  for (const [heading, list] of SECTIONS) {
    if (y < LAST) y += STEP * 0.3;
    next(2); line(heading, 0.08);
    const row = (name: string, value: string, unit: string, text: string, flag = ''): void => { next(); line(name, 0.1); line([value, flag].filter(Boolean).join(' '), 0.52); line(unit, 0.64); line(text, 0.77); };
    if (heading === MISSED.heading) row(MISSED.name, MISSED.value, MISSED.unit, MISSED.range);
    for (const [code, name, value, unit, low, high, why, flag] of list) {
      row(name, value, unit, range(low, high), flag);
      rows.push({ id: valueId(rows.length, 27), code, name, heading, value, unit, low, high, why: why ?? (code === '' ? 'name_unknown' : 'not_digital'), flag: flag ?? null, page: pages.length, y });
    }
  }
  return { rows, pages };
}
const q = (s: string | null): string => (s === null || s === '' ? 'null' : `'${s.replace(/'/g, "''")}'`);
export interface CheckAllWorld { documentId: string; rows: CheckRowSpec[]; pages: number; closely: string[]; newTests: string[]; clear: string[] }
/** Adds the report for the owner's own person. `take`: only the first rows of it, for a short list. */
export async function seedCheckAll(db: Db, o: { take?: (r: CheckRowSpec) => boolean; profile?: string } = {}): Promise<CheckAllWorld> {
  const all = layOut();
  const rows = all.rows.filter(o.take ?? (() => true));
  const profile = o.profile ?? IDS.ownerProfile;
  const doc = await uploadStored(db, 'owner', profile, makeReviewPdf(all.pages, randomUUID()), { key: 'A', date: '2026-12-12', pages: all.pages.length });
  // the file is digital: a ratio that waits only because it has no unit was read clearly
  await db.exec(all.pages.map((_, i) => `insert into public.document_pages (document_id, page_no, text, text_source) values ('${doc.id}', ${i + 1}, 'Made-up page', 'text_layer') on conflict do nothing;`).join('\n'));
  await db.exec(rows.map((r) => `insert into public.lab_values (id, document_id, profile_id, page_no, bbox, raw_text, marker_code, printed_name, printed_heading, printed_sample, wait_reason, value_original, unit_original, value_normalised, unit_normalised, ref_range_text, ref_low, ref_high, flag, confidence, origin, verification_status, taken_on)
    values ('${r.id}', '${doc.id}', '${profile}', ${r.page}, array[0.095, ${(r.y - 0.001).toFixed(4)}, 0.84, 0.021]::real[], ${q([r.name, r.value, r.unit, range(r.low, r.high)].filter(Boolean).join(' '))}, ${q(r.code)}, ${q(r.name)}, ${q(r.heading)}, '${sampleOf(r.heading, r.name)}', '${r.why}',
      ${q(r.value)}, ${q(r.unit)}, ${r.code !== '' && /^[\d.]+$/.test(r.value) && r.unit !== '' ? r.value : 'null'}, ${r.code !== '' && /^[\d.]+$/.test(r.value) ? q(r.unit) : 'null'}, ${q(range(r.low, r.high))}, ${r.low ?? 'null'}, ${r.high ?? 'null'}, ${q(r.flag)}, 0.5, 'parser', 'pending', '2026-12-12');`).join('\n'));
  const newTests = rows.filter((r) => r.why === 'name_unknown').map((r) => r.id); const clear = rows.filter((r) => ['not_digital', 'unitless', 'heading_unknown'].includes(r.why)).map((r) => r.id);
  return { documentId: doc.id, rows, pages: all.pages.length, newTests, clear, closely: rows.map((r) => r.id).filter((id) => !newTests.includes(id) && !clear.includes(id)) };
}
