// STORY-014 with OD-037 (design-manager, 23 Dec 2026, section 115): "Change this value" and the unreadable row keep the sign of a result. "<50" changed to 60 with its sign is never a plain 60. Made-up values.
import { describe, expect, it } from 'vitest';
import { createReview, type AnswerBody, type ReviewApi, type ReviewValue } from '../src/index.ts';

const ID = '00000000-0000-4000-8000-000000000001';
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
const TOKEN = `${b64({ alg: 'none' })}.${b64({ sub: 'acct-1' })}.sig`;
const value = (o: Partial<ReviewValue>): ReviewValue => ({ id: ID, documentId: 'd-1', profileId: 'p-1', pageNo: 1, bbox: null, rawText: 'LDL <50', markerCode: 'LDL_C', valueOriginal: '<50', unitOriginal: 'mg/dL', valueNormalised: null, unitNormalised: null, refRangeText: null, refLow: null, refHigh: null, flag: null, origin: 'parser', status: 'pending', ...o });

async function change(o: Partial<ReviewValue>, fields: { value: string; sign?: '' | '<' | '>'; unit?: string }) {
  const sent: AnswerBody[] = [];
  const api = { load: async () => ({ ok: true as const, values: [value(o)], docs: [{ id: 'd-1', status: 'ready', deletedAt: null, docDate: '2026-06-14', createdAt: '2026-06-15T10:00:00Z' }] }), stillWaiting: async () => ({ ok: true as const, waiting: true }), answer: async (_t: string, _i: string, body: AnswerBody) => { sent.push(body); return { ok: true as const }; } };
  const store = createReview({ api: api as unknown as ReviewApi, token: async () => TOKEN, durationMs: () => 15000, startTimer: () => 0, clearTimer: () => {} });
  await store.load('p-1');
  store.openById(ID);
  const ok = await store.change({ unit: 'mg/dL', markerCode: 'LDL_C', ...fields });
  return { ok, sent, problem: store.state().problem };
}
const body = (o: Partial<ReviewValue>, f: Parameters<typeof change>[1]) => change(o, f).then((r) => r.sent[0]);
const signedBody = (text: string) => expect.objectContaining({ value_original: text, value_normalised: null, unit_normalised: null, verification_status: 'confirmed' });

describe('STORY-014 a changed result keeps its sign', () => {
  it('STORY-014 "<50" to 60 is "<60", with no number to draw', async () => {
    expect(await body({}, { value: '60', sign: '<' })).toEqual(signedBody('<60'));
    expect(await body({ valueOriginal: '< 50' }, { value: '50', sign: '<' })).toEqual(signedBody('< 50'));
  });
  it('STORY-014 a plain number can get a sign, and lose it', async () => {
    expect(await body({ valueOriginal: '50', valueNormalised: 50 }, { value: '50', sign: '<' })).toEqual(signedBody('<50'));
    expect(await body({}, { value: '60', sign: '' })).toEqual(expect.objectContaining({ value_original: '60', value_normalised: 60, unit_normalised: 'mg/dL' }));
  });
  it('STORY-014 the unreadable row too', async () => {
    expect(await body({ markerCode: null, valueOriginal: '<50' }, { value: '60', sign: '<' })).toEqual(expect.objectContaining({ value_original: '<60', value_normalised: null, marker_code: 'LDL_C' }));
  });
  it('STORY-014 numbers with commas keep the form typed, with and without a sign', async () => {
    expect(await body({ valueOriginal: '1,50,000', valueNormalised: 150000 }, { value: '1,60,000', sign: '' })).toEqual(expect.objectContaining({ value_original: '1,60,000', value_normalised: 160000 }));
    expect(await body({ valueOriginal: '> 1,000', valueNormalised: null }, { value: '1,000', sign: '>' })).toEqual(signedBody('> 1,000'));
    expect(await change({}, { value: '1,5', sign: '<' })).toEqual({ ok: false, sent: [], problem: 'field' });
  });
  it('STORY-014 a sign typed with the number sends nothing', async () => {
    const r = await change({}, { value: '<60', sign: '<' });
    expect(r).toEqual({ ok: false, sent: [], problem: 'field' });
  });
  it('STORY-014 with no sign given for a signed result, nothing is sent: a plain number is never made by leaving it out', async () => {
    const r = await change({}, { value: '60' });
    expect(r).toEqual({ ok: false, sent: [], problem: 'field' });
  });
});
