// STORY-124 (security L1, clinical rule of 2 Jan 2027, docs/clinical/far-outside-range.md): a digital value more than five times outside its printed range, with no mark beside it, waits for a person.
// Read on the patient's own page in a file that marks nothing, where a value outside its range is otherwise accepted. Synthetic values only.
import { describe, expect, it } from 'vitest';
import type { ExtractedValue } from '../src/extraction/extract.ts';
import { readLayouts } from '../src/extraction/values.ts';
import { doubtOf, waitReasonOf } from '../src/extraction/wait-reason.ts';
import { PACKAGE, packageReport, type Sheet, type SheetRow } from './helpers/checkup.ts';

type Row = [name: string, value: string, unit: string, range: string, flag?: string];
const sheet = ([name, value, unit, range]: Row, heading = 'Biochemistry'): Sheet => ({ sample: 'Serum', body: [heading, { name, value, unit, range: [range], code: null } satisfies SheetRow] });
/** Enough printed ranges to show that the file marks nothing; none of these tests is asked about below. */
const OTHERS: Sheet = { sample: 'Serum', body: ['Electrolytes', ...([['Sodium', '138', 'mmol/L', '135 - 145'], ['Potassium', '4.4', 'mmol/L', '3.5 - 5.1'], ['Chloride', '102', 'mmol/L', '96 - 106'], ['Calcium, Total', '9.4', 'mg/dL', '8.5 - 10.5'], ['Uric Acid', '5.2', 'mg/dL', '3.4 - 7.0'], ['Total Protein', '7.1', 'g/dL', '6.0 - 8.0']] as const).map(([name, value, unit, range]) => ({ name, value, unit, range: [range], code: null }))] };
const read = async (r: Row, o: { heading?: string } = {}): Promise<ExtractedValue> => {
  const pages = packageReport([PACKAGE[0]!, sheet(r, o.heading), PACKAGE[2]!, OTHERS], { cover: false });
  if (r[4]) { const v = pages[1]!.items.find((i) => i.text === r[1])!; v.text = `${r[1]} ${r[4]}`; v.w = v.text.length * 4.6; }
  const got = (await readLayouts({ pages }))!.values.filter((v) => v.page === 2);
  expect(got, r.join(' ')).toHaveLength(1);
  return got[0]!;
};
const CREAT = (value: string, flag?: string): Row => ['S. Creatinine', value, 'mg/dL', '0.5 - 1.1', flag], TSH = (value: string): Row => ['TSH', value, 'uIU/mL', '0.27 - 4.2'];

describe('STORY-124 a value far outside its printed range, without a mark', () => {
  it.each<Row>([CREAT('9'), CREAT('5.51'), TSH('23.1'), TSH('0.05'), ['SGPT (ALT)', '180', 'U/L', '< 35'], ['Triglycerides', '760', 'mg/dL', '< 150'], ['CRP', '26', 'mg/L', '0 - 5'], ['HDL Cholesterol', '7', 'mg/dL', '> 40']])('STORY-124 %s %s %s (%s) waits', async (...r) => {
    const v = await read(r);
    expect(v).toMatchObject({ verification_status: 'pending', hold: 'far_outside_range', chart_eligible: false });
    expect(waitReasonOf(v)).toBe('far_outside_range');
  });
  it.each<Row>([CREAT('0.9'), CREAT('1.9'), CREAT('5.5'), TSH('0.06'), TSH('20.9'), ['SGPT (ALT)', '175', 'U/L', '< 35'], ['Triglycerides', '750', 'mg/dL', '< 150'], ['CRP', '25', 'mg/L', '0 - 5'], ['HDL Cholesterol', '8', 'mg/dL', '> 40']])(
    'STORY-124 %s %s %s (%s) is not far: at the border, nearer, or with no limit on that side', async (...r) => { expect(await read(r)).toMatchObject({ verification_status: 'auto_accepted', hold: null }); });
  it('STORY-124 with the laboratory\'s own mark it is accepted as before', async () => {
    for (const r of [['SGPT (ALT)', '180', 'U/L', '< 35', 'H'], CREAT('9', 'H')] as Row[]) expect(await read(r), r.join(' ')).toMatchObject({ flag: 'H', verification_status: 'auto_accepted', hold: null });
  });
  it('STORY-124 another reason stays and comes first; an unknown heading does not hide it', async () => {
    expect(waitReasonOf(await read(['S. Creatinine', '9', 'mg/dL', '0.5 - 1.1'], { heading: 'Zyxin Panel' }))).toBe('row_context');
    expect((await read(CREAT('900'))).hold).toBe('outside_possible_range');
    // no sourced possible range says less than a value far outside: the stored reason is the more doubtful one
    expect(waitReasonOf(await read(['Lactate Dehydrogenase', '1300', 'U/L', '120 - 246']))).toBe('far_outside_range');
  });
  it('STORY-124 the person is asked to check every part of the row', () => { expect(doubtOf({ waitReason: 'far_outside_range', unitOriginal: 'mg/dL' })).toBe('all'); });
});
