// STORY-124, the security review of 1 Jan 2027 (M1, M2, L2): on a page with the patient's own name, day and blood sample, a heading or a sentence that says more than the app knows never vouches for
// the rows under it, and a line under the last row that says they are old or another person's holds them. Synthetic persons and values.
import { describe, expect, it } from 'vitest';
import type { ExtractedValue } from '../src/extraction/extract.ts';
import { readLayouts } from '../src/extraction/values.ts';
import { PACKAGE, packageReport, type Sheet, type SheetRow } from './helpers/checkup.ts';

const row = (name: string, value: string, unit: string, range: string, code: string): SheetRow => ({ name, value, unit, range: [range], code });
const KIDNEY = [row('Uric Acid', '5.2', 'mg/dL', '3.4 - 7.0', 'URIC_ACID'), row('Sodium', '138', 'mmol/L', '135 - 145', 'NA')];
const MORE = [row('Total Protein', '7.1', 'g/dL', '6.0 - 8.0', 'PROTEIN_TOTAL'), row('Calcium, Total', '9.4', 'mg/dL', '8.5 - 10.5', 'CA')];
/** The page of `body`, between two ordinary pages of the same person. */
const on = async (body: Sheet['body']): Promise<ExtractedValue[]> => {
  const pages = packageReport([PACKAGE[0]!, { sample: 'Serum', body }, PACKAGE[3]!], { cover: false });
  return (await readLayouts({ pages }))!.values.filter((v) => v.page === 2);
};
const sure = (vs: ExtractedValue[]) => vs.filter((v) => v.verification_status === 'auto_accepted').map((v) => v.marker_code);

describe('STORY-124 M1: every word of a heading is known, or its rows wait', () => {
  it.each(['Renal Function Test', 'Renal Profile', 'Thyroid Profile (FT3, FT4 and TSH)', 'Renal Function Test (Photometric)'])('STORY-124 control: under "%s" they are accepted', async (h) => { expect(sure(await on([h, ...KIDNEY]))).toEqual(['URIC_ACID', 'NA']); });
  it.each(['Spouse Profile', 'Partner Profile', 'Baby Profile', 'Beta Synthetic Panel', 'Retest Panel', 'Ward 4 Panel', 'Target Profile', 'Kidney Function Test (Beta Synthetic)', 'Kidney Function Test (Partner)', 'Renal Studies (Spouse)', 'Thyroid Profile (FT3, Partner)', 'Spouse Profile (T3, T4)'])(
    'STORY-124 under "%s" none is', async (h) => {
      const vs = await on([h, ...KIDNEY]);
      expect(vs).toHaveLength(2);
      expect(sure(vs)).toEqual([]);
      for (const v of vs) expect(['heading_unknown', 'row_context']).toContain(v.hold);
    });
  it('STORY-124 a heading of one test with another word in brackets does not vouch for it', async () => {
    for (const h of ['Creatinine (Target)', 'Creatinine (Partner)', 'Creatinine (Beta Synthetic)']) expect(sure(await on([h, row('S. Creatinine', '0.9', 'mg/dL', '0.6 - 1.2', 'CREAT')])), h).toEqual([]);
  });
});

describe('STORY-124 M2: a sentence between two tables that speaks of other results', () => {
  const between = (text: string): Sheet['body'] => ['Renal Function Test', ...KIDNEY, { text }, 'Liver Function Test', ...MORE];
  it.each(['The value is lower after many hours without food and with some medicines.', 'Note: fasting for ten hours is best for this test.'])('STORY-124 control: "%s" holds nothing', async (t) => { expect(sure(await on(between(t)))).toEqual(['URIC_ACID', 'NA', 'PROTEIN_TOTAL', 'CA']); });
  it.each(['The results of the last visit are given below for the doctor.', 'Results from the earlier visit are shown below for the doctor.', 'The results in this table are of the control sample and not of the patient.', 'Results of his wife are printed below for the doctor.',
    'The results below were measured in the urine of the patient.', 'Values in the next part were entered by hand from a paper of 12/Jan/2025.', 'Note: values below are of the spouse', 'Remark: the next table is from an older report', 'Comment: his father, same tests'])('STORY-124 "%s" holds the rows below it', async (t) => {
    expect(sure(await on(between(t))).filter((c) => c === 'PROTEIN_TOTAL' || c === 'CA')).toEqual([]);
  });
});

describe('STORY-124 L2: a line under the last row', () => {
  it.each(['Result of last year', 'Duplicate copy of old report', 'Beta Synthetic (Son)'])('STORY-124 "%s" holds the rows above it', async (text) => { expect(sure(await on(['Renal Function Test', ...KIDNEY, { text }]))).toEqual([]); });
  it('STORY-124 the name of a doctor there does not', async () => { expect(sure(await on(['Renal Function Test', ...KIDNEY, { text: 'Dr. Gamma Synthetic, MD Pathology' }]))).toEqual(['URIC_ACID', 'NA']); });
});
