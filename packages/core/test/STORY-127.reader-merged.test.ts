// STORY-127: the reader that accepts certain rows (STORY-124) and what is stored beside a value (STORY-125) together: why a row waits, and which sample it is from. Made-up reports only.
import { describe, expect, it } from 'vitest';
import { readLayouts, valueRows } from '../src/extraction/values.ts';
import { doubtOf, waitReasonOf } from '../src/extraction/wait-reason.ts';
import { checkup, PACKAGE, packageReport, type Block, type Sheet, type SheetRow } from './helpers/checkup.ts';

const row = (name: string, value: string, unit: string, range: string, code: string): SheetRow => ({ name, value, unit, range: [range], code });
const URIC = row('Uric Acid', '5.2', 'mg/dL', '3.4 - 7.0', 'URIC_ACID'); const SODIUM = row('Sodium', '138', 'mmol/L', '135 - 145', 'NA');
const stored = async (pages: Parameters<typeof readLayouts>[0]['pages'], only?: number) => valueRows((await readLayouts({ pages }))!.values.filter((v) => only === undefined || v.page === only), { documentId: 'd', profileId: 'p', takenOn: null }).rows;
const on = (body: Sheet['body']) => stored(packageReport([PACKAGE[0]!, { sample: 'Serum', body }, PACKAGE[3]!], { cover: false }), 2);
const block = (heading: string, label: string, range = '8.6 - 10.2'): Block => ({ heading, rows: [[label, '9.4', 'mg/dL', range, null]] });

describe('STORY-127 why a row of the new reader waits', () => {
  it('STORY-127 an accepted row has no reason; under a heading that is not known the reason is the heading', async () => {
    expect((await on(['Renal Function Test', URIC, SODIUM])).map((r) => [r.verification_status, r.wait_reason])).toEqual([['auto_accepted', null], ['auto_accepted', null]]);
    expect((await on(['Wellness Panel', URIC])).map((r) => [r.verification_status, r.wait_reason, r.printed_heading])).toEqual([['pending', 'heading_unknown', 'Wellness Panel']]);
  });
  it('STORY-127 every unknown heading above a row is kept with it, also when a known one follows', async () => {
    const rows = await on(['Wellness Panel', URIC, 'Zyxin Study', SODIUM]);
    expect(rows.map((r) => r.printed_heading)).toEqual(['Wellness Panel', 'Wellness Panel / Zyxin Study']);
  });
  it('STORY-127 a value far outside its range is a doubt of its own, also under an unknown heading', async () => {
    const far = row('Uric Acid', '52', 'mg/dL', '3.4 - 7.0', 'URIC_ACID');
    expect((await on(['Renal Function Test', far])).map((r) => [r.verification_status, r.wait_reason === 'heading_unknown', r.wait_reason === null])).toEqual([['pending', false, false]]);
    expect(doubtOf({ waitReason: 'far_outside_range', unitOriginal: 'mg/dL', digital: true })).toBe('all');
  });
  it('STORY-127 what the file says wins over the heading', async () => {
    const pages = packageReport([PACKAGE[0]!, { sample: 'Serum', body: ['Wellness Panel', URIC] }, PACKAGE[3]!], { cover: false });
    const v = (await readLayouts({ pages }))!.values.find((x) => x.page === 2)!;
    expect(v.hold).toBe('heading_unknown');
    for (const file_hold of ['two_people', 'two_dates', 'other_sample', 'page_not_certain', 'two_values'] as const) expect(waitReasonOf({ ...v, file_hold })).toBe(file_hold);
  });
});

describe('STORY-127 the sample of a row, with the headings and notes the new reader knows', () => {
  it('STORY-127 a note that speaks of urine does not make the blood rows under it urine', async () => {
    const rows = await on(['Renal Function Test', URIC, { text: 'Note: the level in the urine is of use as well for this test.' }, 'Renal Function Test', SODIUM]);
    expect(rows.map((r) => r.printed_sample)).toEqual(['blood', 'blood']);
  });
  it('STORY-127 a test measured in urine and the same one in blood keep their own samples', async () => {
    const rows = await stored(checkup([block('Calcium - Serum', 'CA CALCIUM TOTAL - (CA)'), block('Calcium - Urine', 'CA CALCIUM TOTAL - (CA)', '1.0 - 20.0'), block('Canary - Serum', 'CANARY INDEX')]).map((p) => p.page));
    expect(rows.map((r) => r.printed_sample)).toEqual(['blood', 'urine', 'blood']);
  });
});
