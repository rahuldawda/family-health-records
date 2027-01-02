// STORY-108: the holds on "Urea" and on the label "TGL" are lifted (clinical sources, 23 Dec 2026), on these conditions (team lead). Synthetic values only, the auto-accept switch on.
import { withIdentity } from './helpers/identity.ts';
import { describe, expect, it } from 'vitest';
import raw from '../src/extraction/thresholds.json' with { type: 'json' };
import { parseThresholds } from '../src/extraction/route.ts';
import { readLayouts } from '../src/extraction/values.ts';
import { extractValues } from '../src/extraction/extract.ts';
import { cells, pageOf } from './helpers/page.ts';

const ON = parseThresholds({ ...raw, autoAcceptOn: true });
const FLOOR_0 = parseThresholds({ ...raw, autoAcceptOn: true, autoAccept: { ...raw.autoAccept, digital: 0 } });
async function read(...row: Parameters<typeof cells>) {
  const page = { ...pageOf([cells('Test', 'Result', 'Unit', 'Reference Range'), cells(...row)]), images: [], invisibleText: false };
  const r = await readLayouts({ pages: withIdentity([page]) }, ON);
  if (!r) throw new Error('unreadable');
  return r.values;
}
const status = async (...row: Parameters<typeof cells>) => (await read(...row)).map((v) => v.verification_status);
const held = async (...row: Parameters<typeof cells>) => { const s = await status(...(row as [string, ...string[]])); expect(s.length).toBeGreaterThan(0); expect(s).not.toContain('auto_accepted'); };

describe('STORY-108 Urea', () => {
  it.each([['Urea', '38', 'mg/dL', '17 - 43'], ['Urea', '6.4', 'mmol/L', '2.8 - 7.2']])('STORY-108 control: %s %s %s in its own range is accepted', async (...row) => {
    expect(await status(...(row as [string, ...string[]]))).toEqual(['auto_accepted']);
  });
  it('STORY-108 condition 1: with no printed range it waits', async () => { await held('Urea', '38', 'mg/dL'); });
  it('STORY-108 condition 1: with no printed range it is held whatever the score (floor 0), by its own reason', () => {
    const one = (range?: string) => extractValues([pageOf([cells('Blood Urea', '38', 'mg/dL', range)])], { thresholds: FLOOR_0, source: 'digital' })[0]!;
    expect(one()).toMatchObject({ marker_code: 'UREA', verification_status: 'pending', hold: 'urea_no_range' });
    expect(one('17 - 43')).toMatchObject({ verification_status: 'auto_accepted', hold: null });
  });
  it.each(['7 - 20', '8 - 25', '13 - 31', '6 - 33', '< 20'])('STORY-108 condition 2: a BUN-like upper limit "%s" waits', async (range) => { await held('Urea', '18', 'mg/dL', range); });
  it.each(['g/L', 'mg/L', 'umol/L', 'IU/L', '%'])('STORY-108 condition 3: the unit %s waits', async (unit) => { await held('Urea', '38', unit, '17 - 43'); });
  it.each(['BUN', 'Urea nitrogen', 'Blood urea nitrogen', 'Blood Urea Nitrogen (BUN)'])('STORY-108 STORY-124 condition 4: "%s" is accepted inside its own two limits, and waits with a range of urea, outside its range or without one', async (name) => {
    expect(await status(name, '17.8', 'mg/dL', '8 - 20')).toEqual(['auto_accepted']);
    for (const range of ['17 - 43', '15 - 40', '10 - 50', '10 - 33']) await held(name, '30', 'mg/dL', range);
    await held(name, '24', 'mg/dL', '8 - 20');
    await held(name, '17.8', 'mg/dL');
  });
});

describe('STORY-108 the label TGL', () => {
  it('STORY-108 control: TGL in mg/dL is accepted', async () => { expect(await status('TGL', '140', 'mg/dL', '< 150')).toEqual(['auto_accepted']); });
  it.each([['TGL', '140', '< 150'], ['TGL', '140', 'g/L', '< 150'], ['TGL', '140', '%', '< 150'], ['TGL', '140', 'IU/L', '< 150'], ['TGL', '1.6', 'mg/L', '< 1.7']])('STORY-108 condition 5: %s waits without its unit', async (...row) => { await held(...(row as [string, ...string[]])); });
});
