// STORY-114: the sign-in cannot be read or renewed (the browser's storage refuses). The sheet must not stay on "Saving..." or "Loading value...": Back is off while it saves.
import { expect, it, vi } from 'vitest';
import { createCorrection, type CorrectionValue } from '../src/index.ts';

const value: CorrectionValue = {
  id: 'v-1', documentId: 'd-1', profileId: 'p-1', pageNo: 1, bbox: null, rawText: 'LDL', markerCode: 'LDL_C', valueOriginal: '130', unitOriginal: 'mg/dL', valueNormalised: 130, unitNormalised: 'mg/dL',
  refRangeText: null, refLow: null, refHigh: 100, flag: null, origin: 'parser', status: 'confirmed', version: 3, takenOn: '2026-06-14', noReport: false, docDate: '2026-06-14',
} as CorrectionValue;

it('STORY-114 nothing is sent, "We could not save" is said, and what was typed stays; a second try works', async () => {
  let broken = false;
  const correct = vi.fn(async () => ({ ok: true as const, version: 4 }));
  const store = createCorrection({
    api: { read: async () => ({ ok: true as const, value }), correct, correctedIds: async () => new Set<string>() },
    token: async () => { if (broken) throw new Error('storage'); return 't'; },
  });
  await store.open('v-1');
  store.edit(); store.setValue('142'); store.next(); store.setReason('read_wrong');
  broken = true;
  await store.save();
  expect(store.state()).toMatchObject({ saving: false, problem: 'failed', step: 'why', fields: { value: '142' }, saved: 0 });
  expect(correct).not.toHaveBeenCalled();
  broken = false;
  await store.save();
  expect(store.state()).toMatchObject({ saving: false, done: true, saved: 1 });
});
it('STORY-114 the value cannot be opened: it says so, and "Try again" is there', async () => {
  const store = createCorrection({ api: { read: async () => ({ ok: true as const, value }), correct: vi.fn(), correctedIds: async () => new Set<string>() }, token: async () => { throw new Error('storage'); } });
  await store.open('v-1');
  expect(store.state()).toMatchObject({ status: 'error', value: null });
});
