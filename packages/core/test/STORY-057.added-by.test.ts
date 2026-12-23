// STORY-057 AC-6 (S5-B9, core): who added a report, as data, so both apps write the same sentence from the catalogue. Plan: docs/testing/s5/S5-B9.md (RC-6). Contract: docs/design/contracts/S5-B9.md section 2 (`report-added-by`) and question 11.
// Module under test (proposed by the qa-lead; tell the qa-lead before renaming): packages/core/src/insights/added-by.ts
//   addedBy({ uploadedBy: string | null, readerId: string, names: Record<string, string> /* account id -> display name, only accounts the reader can see */, personName: string, createdAt: string /* ISO */ })
//     -> { adder: { kind: 'member'; name: string } | { kind: 'you' } | { kind: 'former' }; person: string; on: string /* 'YYYY-MM-DD' in India time, the day it was added */ }
import { describe, expect, it } from 'vitest';
import { addedBy } from '../src/insights/added-by.ts';

const base = { readerId: 'acc-reader', names: { 'acc-ravi': 'Ravi', 'acc-reader': 'Olive Owner' }, personName: 'Asha', createdAt: '2026-06-14T10:00:00Z' };

describe('STORY-057 AC-6 the added-by facts', () => {
  it('STORY-057 AC-6 a member added it: the adder is named, with the person and the day it was added', () => {
    expect(addedBy({ ...base, uploadedBy: 'acc-ravi' })).toEqual({ adder: { kind: 'member', name: 'Ravi' }, person: 'Asha', on: '2026-06-14' });
  });
  it('STORY-057 AC-6 the account of the adder was deleted (uploaded_by null): "former"; no name, no null in any field', () => {
    const r = addedBy({ ...base, uploadedBy: null });
    expect(r.adder).toEqual({ kind: 'former' });
    expect(JSON.stringify(r)).not.toMatch(/null|undefined/);
  });
  it('STORY-057 AC-6 the reader is the adder: kind you (question 11)', () => {
    expect(addedBy({ ...base, uploadedBy: 'acc-reader' }).adder).toEqual({ kind: 'you' });
  });
  it('STORY-057 AC-6 an adder the reader cannot look up is "former", never an id', () => {
    const r = addedBy({ ...base, uploadedBy: 'acc-unknown' });
    expect(r.adder).toEqual({ kind: 'former' });
    expect(JSON.stringify(r)).not.toContain('acc-unknown');
  });
  it('STORY-057 AC-6 the day is the day it was added in India time, not the UTC day: 2026-06-14T19:00:00Z is 15 Jun in Kolkata', () => {
    expect(addedBy({ ...base, uploadedBy: 'acc-ravi', createdAt: '2026-06-14T19:00:00Z' }).on).toBe('2026-06-15');
  });
  it('STORY-057 AC-6 the result holds no hash, object key or file name (only the four facts)', () => {
    expect(Object.keys(addedBy({ ...base, uploadedBy: 'acc-ravi' })).sort()).toEqual(['adder', 'on', 'person']);
  });
});
