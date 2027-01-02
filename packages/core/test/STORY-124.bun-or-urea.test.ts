// STORY-124: urea printed under the name of urea nitrogen is about 2.14 times as much. The range and the other test of the same file say which it is (docs/clinical/bun-or-urea.md, "Examples").
// Synthetic values only.
import { describe, expect, it } from 'vitest';
import { extractValues, parseDocumentYielding, type ExtractedValue } from '../src/extraction/extract.ts';
import { cells, pageOf } from './helpers/page.ts';

type Row = [name: string, value: string, unit: string, range?: string, flag?: string];
type Kind = 'digital' | 'embedded-ocr' | 'ocr';
const pageWith = (rows: Row[], page = 1) => ({ ...pageOf(rows.map((r) => cells(...r))), page, images: [], invisibleText: false });
const read = (rows: Row[], source: Kind = 'digital'): ExtractedValue[] => extractValues([pageWith(rows)], { source });
const got = (rows: Row[], source?: Kind) => read(rows, source).map((v) => [v.marker_code, v.verification_status, v.hold]);
const bun = (value: string, range?: string, flag?: string): Row => ['Blood Urea Nitrogen', value, 'mg/dL', range, flag];
const OK = ['BUN', 'auto_accepted', null], ALIKE = ['BUN', 'pending', 'lookalike'];

describe('STORY-124 the printed range of a BUN', () => {
  it.each([['14', '6 - 24'], ['18', '8 - 20'], ['18', '10 - 20'], ['18', '7.0 - 18.7'], ['18', '7 - 25'], ['18', '8.0 - 25.0']])('STORY-124 %s in %s is accepted', (value, range) => { expect(got([bun(value, range)])).toEqual([OK]); });
  it.each(['10 - 33', '9 - 33', '13 - 31', '10 - 25', '13 - 27', '7.0 - 30.0', '8 - 26', '8.1 - 25', '8 - 25.1'])('STORY-124 18 in %s waits, and keeps its limits', (range) => {
    expect(got([bun('18', range)])).toEqual([ALIKE]);
    const [low, high] = range.split(' - ').map(Number);
    expect(read([bun('18', range)])[0]).toMatchObject({ ref_low: low, ref_high: high, chart_eligible: false });
  });
  it.each(['15 - 40', '17 - 43', '10 - 50'])('STORY-124 18 in %s, a range of urea, waits with no limits', (range) => {
    expect(read([bun('18', range)])[0]).toMatchObject({ marker_code: 'BUN', verification_status: 'pending', hold: 'range_scale', ref_low: null, ref_high: null });
  });
  it.each<[string, Row]>([['no range', bun('14')], ['one limit', bun('14', '< 20')], ['a value outside it', bun('30', '6 - 24')], ['a mark', bun('14', '6 - 24', 'H')]])('STORY-124 with %s it waits', (_, row) => { expect(got([row])).toEqual([ALIKE]); });
  it.each(['ocr', 'embedded-ocr'] as const)('STORY-124 the accepted row waits in text read by OCR (%s)', (source) => { expect(got([bun('14', '6 - 24')], source)).toEqual([ALIKE]); });
  it('STORY-124 in mmol/L the range does not tell them apart and is not asked', () => { expect(got([['Blood Urea Nitrogen', '5.0', 'mmol/L', '2.5 - 9.0']])[0]![1]).toBe('auto_accepted'); });
});

describe('STORY-124 a BUN and a urea in one file', () => {
  const urea = (value: string, range = '15 - 40'): Row => ['Blood Urea', value, 'mg/dL', range];
  const BOTH = [OK, ['UREA', 'auto_accepted', null]], NEITHER = [ALIKE, ['UREA', 'pending', 'lookalike']];
  it.each([['14', '30'], ['14', '29'], ['14', '31'], ['11.2', '24'], ['11.2', '24.0']])('STORY-124 BUN %s and urea %s fit each other: both are accepted', (b, u) => { expect(got([bun(b, '6 - 24'), urea(u)])).toEqual(BOTH); });
  it.each([['24', '24'], ['14', '33'], ['14', '27'], ['14.0', '31.0'], ['11.2', '25']])('STORY-124 BUN %s and urea %s do not: both wait, though their ranges are fine', (b, u) => { expect(got([bun(b, '6 - 24'), urea(u)])).toEqual(NEITHER); });
  it('STORY-124 also on two pages, in either order, and in the read the apps use', async () => {
    for (const rows of [[bun('24', '6 - 24'), urea('24')], [urea('24'), bun('24', '6 - 24')]] as Row[][]) {
      const pages = rows.map((r, i) => pageWith([r], i + 1));
      for (const values of [extractValues(pages, { source: 'digital' }), (await parseDocumentYielding(pages, { source: 'digital' })).values]) expect(values.map((v) => v.hold)).toEqual(['lookalike', 'lookalike']);
    }
  });
  it('STORY-124 every pair is asked: one urea that does not fit holds itself and the BUN', () => {
    expect(extractValues([pageWith([bun('14', '6 - 24')], 1), pageWith([urea('30')], 2), pageWith([urea('20')], 3)], { source: 'digital' }).map((v) => v.hold)).toEqual(['lookalike', null, 'lookalike']);
  });
  it('STORY-124 mmol/L and mg/dL are compared as the same amount', () => {
    expect(got([['Blood Urea Nitrogen', '5.0', 'mmol/L', '2.5 - 9.0'], urea('30')]).map((g) => g[1])).toEqual(['auto_accepted', 'auto_accepted']);
    expect(got([['Blood Urea Nitrogen', '5.0', 'mmol/L', '2.5 - 9.0'], urea('20')]).map((g) => g[1])).toEqual(['pending', 'pending']);
  });
  it('STORY-124 a bound is no number to compare, a doubt of its own stays the reason, and no row changes its test', () => {
    expect(got([bun('<14', '6 - 24'), urea('20')])[1]).toEqual(['UREA', 'auto_accepted', null]);
    expect(got([bun('18', '15 - 40'), urea('18')])).toEqual([['BUN', 'pending', 'range_scale'], ['UREA', 'pending', 'lookalike']]);
  });
});
