// STORY-114 AC6, AC14, OD-037 (qa-lead acceptance): a result with a sign ("< 5") stays a result with a sign through a correction, in what is sent, on the chart and in the export.
// The one rule that must never break: when a sign is meant, no plain number is stored. Made-up values only.
import { describe, expect, it } from 'vitest';
import {
  buildSeries, checkCorrection, createCorrection, resultsOf, signedOf, startFields,
  type ChartRow, type CorrectionFields, type CorrectionRequest, type CorrectionValue, type ValueSign,
} from '../src/index.ts';
import { correctionEntry } from '../src/export/corrections.ts';

const now = (value: string) => ({ markerCode: 'LDL_C', value, unit: 'mg/dL' });
const sent = (stored: string, typed: Partial<CorrectionFields>) => {
  const r = checkCorrection(now(stored), { ...startFields(now(stored)), ...typed });
  if (!r.ok) throw new Error(`refused: ${r.issue}`);
  return r.body;
};
const SIGNS: ValueSign[] = ['<', '<=', '>', '>='];

describe('STORY-114 a sign that is meant is never stored as a plain number', () => {
  it.each(SIGNS)('STORY-114 5 with the sign %s chosen: no number to draw or compute with', (sign) => {
    const body = sent('5', { sign });
    expect(body).toMatchObject({ p_value_normalised: null, p_unit_normalised: null, p_value_original: `${sign}5` });
  });
  it.each(['< 5', '<5', '≤ 5', '>= 5', '> 5'])('STORY-114 "%s" with only the number changed keeps its sign and no number', (stored) => {
    const body = sent(stored, { value: '8' });
    expect(body.p_value_normalised).toBeNull();
    expect(body.p_value_original).toMatch(/^(<|≤|>=|>)8$/);
    expect(body.p_value_original.slice(0, -1)).toBe(stored.replace(/\s*5$/, ''));
  });
  it('STORY-114 "< 5" to 5 is chosen on purpose: the sign taken away gives a number again', () => {
    expect(sent('< 5', { sign: '' })).toMatchObject({ p_value_original: '5', p_value_normalised: 5, p_unit_normalised: 'mg/dL' });
  });
  it.each(['<8', '< 8', '8<', '≤8', '>8'])('STORY-114 "%s" typed in the number field sends nothing', (typed) => {
    expect(checkCorrection(now('5'), { ...startFields(now('5')), value: typed })).toEqual({ ok: false, issue: 'numberOnly' });
  });
  // a value nobody touched is not a correction, however its number is written
  it.each(['> 1,000', '< 0.50', '≥ 90', '<= 5'])('STORY-114 AC4 "%s" saved untouched is "Nothing was changed"', (stored) => {
    expect(checkCorrection(now(stored), startFields(now(stored)))).toEqual({ ok: false, issue: 'nothing' });
  });
});

const ID = '11111111-1111-4111-8111-111111111111';
const value = (printed: string): CorrectionValue => ({
  id: ID, documentId: 'd', profileId: 'p', pageNo: 1, bbox: null, rawText: 'LDL', markerCode: 'LDL_C', valueOriginal: printed, unitOriginal: 'mg/dL',
  valueNormalised: /^\d/.test(printed) ? Number(printed) : null, unitNormalised: /^\d/.test(printed) ? 'mg/dL' : null,
  refRangeText: null, refLow: null, refHigh: 100, flag: null, origin: 'parser', status: 'confirmed', version: 1, takenOn: '2026-06-14', noReport: false, docDate: '2026-06-14',
});

describe('STORY-114 AC5 what the store sends after the reason', () => {
  const run = async (printed: string, change: (s: ReturnType<typeof createCorrection>) => void) => {
    const requests: CorrectionRequest[] = [];
    const store = createCorrection({
      api: { read: async () => ({ ok: true, value: value(printed) }), correct: async (_t, r) => { requests.push(r); return { ok: true, version: 2 }; }, correctedIds: async () => new Set<string>() },
      token: async () => 't',
    });
    await store.open(ID); store.edit(); change(store); store.next(); store.setReason('read_wrong'); await store.save();
    return requests.map((r) => [r.p_value_original, r.p_value_normalised]);
  };
  it('STORY-114 "< 5" to 5', async () => { expect(await run('< 5', (s) => s.setSign(''))).toEqual([['5', 5]]); });
  it('STORY-114 5 to "< 5"', async () => { expect(await run('5', (s) => s.setSign('<'))).toEqual([['<5', null]]); });
  it('STORY-114 "< 5" to "< 8"', async () => { expect(await run('< 5', (s) => s.setValue('8'))).toEqual([['<8', null]]); });
});

describe('STORY-114 AC6 the chart and the export show the corrected result as it was saved', () => {
  const row = (printed: string): ChartRow => ({ id: ID, profile_id: 'p', document_id: 'd', page_no: 1, marker_code: 'LDL_C', value_normalised: null, unit_normalised: null, value_original: printed, unit_original: 'mg/dL', ref_low: null, ref_high: 100, ref_range_text: '< 100', flag: null, taken_on: '2026-06-14', verification_status: 'confirmed', source_deleted: false });
  it.each(['<8', '≤8', '>8'])('STORY-114 "%s" is listed with its sign and is not a point', (printed) => {
    const [series] = buildSeries([row(sent('5', { sign: printed.slice(0, -1) === '≤' ? '<=' : (printed.slice(0, -1) as ValueSign), value: '8' }).p_value_original)]);
    expect(series!.points).toEqual([]);
    expect(signedOf(series!)).toHaveLength(1);
    expect(resultsOf(series!)).toHaveLength(1);
  });
  it('STORY-114 the download says from "< 5" to "<8", never 5 to 8', () => {
    const content = (v: string) => ({ marker_code: 'LDL_C', value_original: v, unit_original: 'mg/dL', flag: null });
    const entry = correctionEntry({ id: 'c', at: '2026-12-23T10:00:00Z', profile_id: 'p', actor_account_id: 'a', action: 'correct', before: content('< 5'), after: content(sent('< 5', { value: '8' }).p_value_original), reason_code: 'read_wrong', reason: null, erased_at: null }, 'Asha', 'Ravi');
    expect([(entry.before as { value: string }).value, (entry.after as { value: string }).value]).toEqual(['< 5', '<8']);
  });
});
