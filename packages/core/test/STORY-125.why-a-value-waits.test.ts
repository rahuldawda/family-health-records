// STORY-125, ADR-014 part 2: why a value waits, as one code that is stored with it, and what a screen asks the person to check. Synthetic lines only.
import { describe, expect, it } from 'vitest';
import raw from '../src/extraction/thresholds.json' with { type: 'json' };
import { parseThresholds } from '../src/extraction/route.ts';
import { readLayouts, valueRows } from '../src/extraction/values.ts';
import { doubtOf, ownTestFields, toReviewValue, waitReasonOf } from '../src/index.ts';
import type { ExtractedValue } from '../src/extraction/extract.ts';
import { withIdentity } from './helpers/identity.ts';
import { cells, pageOf, type Row } from './helpers/page.ts';

const ON = parseThresholds({ ...raw, autoAcceptOn: true });
/** One page of a digital file, read as the apps do, with the switch on; its rows as they are stored. */
async function stored(rows: Row[]) {
  const pages = withIdentity([{ ...pageOf(rows), images: [], invisibleText: false }]);
  const r = await readLayouts({ pages }, ON);
  return valueRows(r!.values, { documentId: 'd1', profileId: 'p1', takenOn: null }).rows;
}
const sodium = cells('Sodium', '140', 'mmol/L', '135 - 145');
const chol = cells('Total Cholesterol', '182', 'mg/dL', '125 - 200');
const v = (o: Partial<ExtractedValue> = {}) => ({ verification_status: 'pending' as const, marker_code: 'NA', review_reason: null, hold: null, source: 'digital' as const, ...o });

describe('STORY-125 what is stored with a value', () => {
  it('STORY-125 a test the app does not know keeps its printed name and says so; the row that was read clearly has no reason', async () => {
    const rows = await stored([sodium, cells('Canary Index', '12.5', 'zz/mL', '10 - 20')]);
    expect(rows.map((r) => [r.printed_name, r.marker_code, r.verification_status, r.wait_reason])).toEqual([['Sodium', expect.any(String), 'auto_accepted', null], ['Canary Index', null, 'pending', 'name_unknown']]);
  });
  it('STORY-125 what only the whole file shows is named too', async () => {
    const rows = await stored([sodium, chol, cells('Sodium', '150', 'mmol/L', '135 - 145')]);
    expect(rows.map((r) => [r.printed_name, r.wait_reason])).toEqual([['Sodium', 'two_values'], ['Total Cholesterol', null], ['Sodium', 'two_values']]);
  });
  it('STORY-125 a printed text that does not fit whole is left out, and the value is still stored', () => {
    const one = { raw_text: 'x', value_original: '1', unit_original: '', page: 1, bbox: [0, 0, 1, 1], confidence: 1, value_normalised: 1, unit_normalised: '', ref_range_text: null, ref_low: null, ref_high: null, flag: null, ...v() };
    const { rows, leftOut } = valueRows([{ ...one, raw_name: 'n'.repeat(201), panel: ' Canary\u202E  panel ' } as unknown as ExtractedValue], { documentId: 'd1', profileId: 'p1', takenOn: null });
    expect([leftOut, rows[0]!.printed_name, rows[0]!.printed_heading, rows[0]!.wait_reason]).toEqual([0, null, expect.stringMatching(/^Canary +panel$/), 'low_confidence']);
  });
});

describe('STORY-125 the one reason', () => {
  it.each([
    [{ verification_status: 'auto_accepted' as const }, null], [{ hold: 'unit' as const }, 'unit'], [{ review_reason: 'qualifier' as const }, 'qualifier'], [{ source: 'on_device_ocr' as never }, 'not_digital'],
    [{ marker_code: null, hold: 'lookalike' as const }, 'name_unknown'], [{ marker_code: null, hold: 'fuzzy' as const }, 'fuzzy'], [{ marker_code: null, hold: 'row_context' as const }, 'row_context'],
    [{ marker_code: null, review_reason: 'value_unreadable' as const }, 'value_unreadable'], [{ hold: 'lookalike' as const, file_hold: 'two_people' as const }, 'two_people'], [{ file_hold: 'two_people' as const }, 'two_people'],
  ])('STORY-125 %o', (o, code) => {
    expect(waitReasonOf(v(o as Partial<ExtractedValue>))).toBe(code);
  });
});

describe('STORY-125 what to check', () => {
  it.each([['lookalike', 'name'], ['inequality', 'sign'], ['value_unreadable', 'number'], ['range_reversed', 'range'], ['unit_plausibility', 'fit'], ['row_context', 'heading'], ['two_people', 'all'], ['not_digital', null]])('STORY-125 %s', (waitReason, doubt) => {
    expect(doubtOf({ waitReason, unitOriginal: 'mg/dL' })).toBe(doubt);
  });
  it('STORY-125 a unit the app does not take is another doubt than no unit', () => {
    expect([doubtOf({ waitReason: 'unit', unitOriginal: 'mg/dL' }), doubtOf({ waitReason: 'unit', unitOriginal: ' ' }), doubtOf({ waitReason: 'unit', unitOriginal: null })]).toEqual(['fit', 'noUnit', 'noUnit']);
  });
  it('STORY-125 a value from before, and a reason this version does not know, are doubtful; never clearly read', () => {
    for (const waitReason of [null, undefined, '', 'a_later_reason', 'toString']) expect(doubtOf({ waitReason, unitOriginal: 'mg/dL' })).toBe('all');
  });
});

describe('STORY-125 the screen gets them', () => {
  const row = { id: 'a', profile_id: 'p', verification_status: 'pending', printed_name: 'Canary Index', printed_heading: 'Canary panel', wait_reason: 'name_unknown', version: 0, value_original: '12.5', unit_original: 'zz/mL', ref_range_text: '10 - 20' };
  it('STORY-125 name, heading, reason and version come with the value, and the form starts with the printed name', () => {
    const value = toReviewValue(row)!;
    expect(value).toMatchObject({ printedName: 'Canary Index', printedHeading: 'Canary panel', waitReason: 'name_unknown', version: 0 });
    expect(ownTestFields(value)).toEqual({ name: 'Canary Index', value: '12.5', unit: 'zz/mL', range: '10 - 20' });
  });
  it('STORY-125 a value from before has none of them', () => {
    expect(toReviewValue({ id: 'a', profile_id: 'p', verification_status: 'pending' })).toMatchObject({ printedName: null, printedHeading: null, waitReason: null });
  });
});
