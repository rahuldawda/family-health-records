// STORY-010 AC1, AC2, AC5: which saved report, if any, holds the same content as the one about to be saved. A developer test of the pure matcher. Synthetic values only.
import { describe, expect, it } from 'vitest';
import { findContentDuplicate } from '../src/extraction/duplicates.ts';

const values = [{ markerCode: 'LDL_C', normalised: 162 }, { markerCode: 'HDL_C', normalised: 48 }];
const candidate = { date: '2026-06-14', lab: 'City  Lab', values };
const saved = (over: Partial<typeof candidate> = {}) => ({ date: '2026-06-14', lab: 'city lab', values, ...over });

describe('STORY-010 the saved report with the same content', () => {
  it('STORY-010 AC1 gives the lab as it is stored and the date of that report', () => {
    expect(findContentDuplicate(candidate, [saved({ date: '2025-01-01' }), saved()])).toEqual({ lab: 'city lab', date: '2026-06-14' });
  });
  it('STORY-010 AC2 gives nothing when a value differs or one is missing', () => {
    expect(findContentDuplicate(candidate, [saved({ values: [values[0]!] }), saved({ values: [values[0]!, { markerCode: 'HDL_C', normalised: 49 }] })])).toBeNull();
  });
  it.each([{ date: null }, { lab: null }, { lab: '  ' }, { values: [] }])('STORY-010 AC5 a new report with %o is never flagged', (over) => {
    expect(findContentDuplicate({ ...candidate, ...over } as never, [saved(over as never)])).toBeNull();
  });
  it('STORY-010 AC5 nothing saved, nothing flagged', () => {
    expect(findContentDuplicate(candidate, [])).toBeNull();
  });
});
