// STORY-124: a row that waits only because the heading above it is not in the app's lists says so (`heading_unknown`); the check page may put it in a group. Old results, another person or sample, a
// control, or any second doubt about the row keep `row_context`. Synthetic values only.
import { describe, expect, it } from 'vitest';
import type { ExtractedValue } from '../src/extraction/extract.ts';
import { readLayouts } from '../src/extraction/values.ts';
import { checkup, type Block, type Printed } from './helpers/checkup.ts';

const CHOL: Printed = ['Total Cholesterol', '171', 'mg/dL', '< 200', 'CHOL_TOTAL'];
const SODIUM: Printed = ['Sodium', '140', 'mmol/L', '136 - 145', 'NA'];
const read = async (...blocks: Block[]): Promise<ExtractedValue[]> => (await readLayouts({ pages: checkup(blocks).map((b) => b.page) }))!.values;
/** The reason of each row under `heading`, which stands alone over them. */
const why = async (heading: string, ...rows: Printed[]) => (await read({ heading, rows: rows.length > 0 ? rows : [CHOL, SODIUM] })).map((v) => [v.hold, v.verification_status]);

const ONLY = ['heading_unknown', 'pending'], DOUBT = ['row_context', 'pending'];

describe('STORY-124 an unknown heading', () => {
  it('STORY-124 control: under a known heading the same rows are accepted', async () => { expect(await why('Lipid Profile')).toEqual([[null, 'auto_accepted'], [null, 'auto_accepted']]); });
  it.each(['Wellness Panel', 'Zyxin Study', 'ZYXIN MARKERS', 'Advanced Zyxin Profile'])('STORY-124 "%s": its rows wait, and only for it', async (h) => { expect(await why(h)).toEqual([ONLY, ONLY]); });
  it('STORY-124 a heading that shares a word with a test\'s name may be half of the name right under it: that row keeps the full doubt', async () => { expect(await why('Zyxin Screen')).toEqual([DOUBT, ONLY]); });
  it.each(['Previous Lipid Profile', 'Old Panel', 'Zyxin Trend Panel', 'Comparison Study', 'History Panel', 'Serial Tests', 'Zyxin Panel Summary', 'Family Screen', 'Past Zyxin Panel', 'Panel of March', 'Zyxin Profile 2024', 'Visit Panel', 'Repeat Panel', 'Baseline Study', 'QC Panel', 'Control Panel', 'Internal Quality Control', 'Urine Panel', 'Zyxin Panel - CSF',
    'Stool Examination', 'Mother Profile', 'Donor Screen', 'Mrs Beta Panel', 'Panel: Beta Synthetic', 'Lipide Pr\u00f6file Panel'])('STORY-124 "%s": a doubt about the rows themselves', async (h) => {
    for (const r of await why(h)) expect(r).toEqual(DOUBT);
  });
  it.each(['Beta Synthetic', 'BETA SYNTHETIC', 'Beta'])('STORY-124 words that may be a person\'s name ("%s") are no heading', async (h) => { expect(await why(h)).toEqual([DOUBT, DOUBT]); });
  it('STORY-124 when both stand above a row, the doubt wins, in either order', async () => {
    for (const pair of [['Previous Panel', 'Zyxin Panel'], ['Zyxin Panel', 'Donor'], ['Zyxin Panel', 'Beta Synthetic']]) for (const [a, b] of [pair, [...pair].reverse()]) {
      const got = (await read({ heading: a!, rows: [] }, { heading: b!, rows: [CHOL, SODIUM] })).map((v) => v.hold);
      expect(got, `${a} / ${b}`).toEqual(['row_context', 'row_context']);
    }
  });
  it('STORY-124 it does not go on to the next page: there the heading is not seen', async () => {
    const pages = checkup([{ heading: 'Lipid Profile', rows: [CHOL] }, { heading: 'Electrolytes', rows: [SODIUM] }], { perPage: 1, extra: { 1: ['Zyxin Panel'] } }).map((b) => b.page);
    expect((await readLayouts({ pages }))!.values.map((v) => v.hold)).not.toContain('heading_unknown');
  });
});

describe('STORY-124 a second doubt under an unknown heading', () => {
  const H = 'Zyxin Panel';
  it.each<[string, Printed]>([
    ['a bound', ['Total Cholesterol', '<50', 'mg/dL', '< 200', null]], ['a unit of another test', ['Sodium', '140', 'g/dL', '136 - 145', null]], ['no unit', ['Sodium', '140', '', '136 - 145', null]],
    ['a value that is not possible', ['Sodium', '14', 'mmol/L', '136 - 145', null]], ['limits the wrong way round', ['Sodium', '140', 'mmol/L', '145 - 136', null]],
    ['an unknown test', ['Zyxin Level', '4.5', 'mg/dL', '1.0 - 5.0', null]],
  ])('STORY-124 %s keeps the full doubt', async (_, row) => { for (const r of await why(H, CHOL, row).then((x) => x.slice(1))) expect(r).toEqual(DOUBT); });
  it('STORY-124 a reason of the app\'s own lists does not', async () => {
    expect(await why(H, CHOL, ['Lactate Dehydrogenase', '171', 'U/L', '< 246', null])).toEqual([ONLY, ONLY]);
  });
});
