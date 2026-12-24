// STORY-014 acceptance (qa-lead, 24 Dec 2026): a result printed with a sign ("<50") stays a result with a sign when it is changed in Values to check.
// "<50" changed to "<60" is never stored as 60. Through the public review store, the body that would be written. Made-up values.
import { describe, expect, it } from 'vitest';
import { createReview, type AnswerBody, type ReviewApi, type ReviewValue } from '../src/index.ts';

const ID = '00000000-0000-4000-8000-000000000001';
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
const TOKEN = `${b64({ alg: 'none' })}.${b64({ sub: 'acct-1' })}.sig`;
const value = (o: Partial<ReviewValue>): ReviewValue => ({ id: ID, documentId: 'd-1', profileId: 'p-1', pageNo: 1, bbox: null, rawText: 'Synthetic LDL row', markerCode: 'LDL_C', valueOriginal: '<50', unitOriginal: 'mg/dL', valueNormalised: null, unitNormalised: null, refRangeText: null, refLow: null, refHigh: null, flag: null, origin: 'parser', status: 'pending', ...o });

/** Every body the store writes for one change (or one typed unreadable row). */
async function written(stored: Partial<ReviewValue>, typed: { value: string; sign?: '' | '<' | '<=' | '>' | '>=' }): Promise<AnswerBody[]> {
  const sent: AnswerBody[] = [];
  const api = { load: async () => ({ ok: true as const, values: [value(stored)], docs: [{ id: 'd-1', status: 'ready', deletedAt: null, docDate: '2026-06-14', createdAt: '2026-06-15T10:00:00Z' }] }), stillWaiting: async () => ({ ok: true as const, waiting: true }), answer: async (_t: string, _i: string, body: AnswerBody) => { sent.push(body); return { ok: true as const }; } };
  const store = createReview({ api: api as unknown as ReviewApi, token: async () => TOKEN, durationMs: () => 15000, startTimer: () => 0, clearTimer: () => {} });
  await store.load('p-1');
  store.openById(ID);
  await store.change({ unit: 'mg/dL', markerCode: 'LDL_C', ...typed });
  return sent;
}
const signed = (text: string) => expect.objectContaining({ value_original: text, value_normalised: null, unit_normalised: null, verification_status: 'confirmed' });

describe('STORY-014 a changed signed result is never stored as a plain number', () => {
  it.each([['<50', '<', '<60'], ['< 50', '<', '<60'], ['≤50', '<=', '≤60'], ['>50', '>', '>60'], ['>=50', '>=', '>=60']] as const)('STORY-014 "%s" with the number changed to 60 is written once, as "%s" 60, with no number to draw', async (stored, sign, out) => {
    expect(await written({ valueOriginal: stored }, { value: '60', sign })).toEqual([signed(out)]);
  });
  it('STORY-014 the same for a row whose test was not read', async () => {
    expect(await written({ markerCode: null }, { value: '60', sign: '<' })).toEqual([signed('<60')]);
  });
  it('STORY-014 a caller that leaves the sign out, or puts it in the number, writes nothing', async () => {
    expect(await written({}, { value: '60' })).toEqual([]);
    expect(await written({}, { value: '<60' })).toEqual([]);
    expect(await written({}, { value: '<60', sign: '<' })).toEqual([]);
  });
  it('STORY-014 only choosing "No sign" makes it a plain number', async () => {
    expect(await written({}, { value: '60', sign: '' })).toEqual([expect.objectContaining({ value_original: '60', value_normalised: 60, unit_normalised: 'mg/dL' })]);
  });
});
