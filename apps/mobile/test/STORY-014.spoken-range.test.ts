// STORY-014 AC-1 (Android unit): "Values to check" says "report range" once, whatever the shape of the range, and still says "unverified". In the English strings. Synthetic.
import { describe, expect, it } from 'vitest';
import type { ReviewValue } from '@fhr/core';
import { createI18n } from '@fhr/i18n';
import { readLabel, readModel } from '../src/review/words.ts';

const t = createI18n({ locale: 'en-IN' }).instance.t as unknown as Parameters<typeof readModel>[0];
const val = (o: Partial<ReviewValue>): ReviewValue => ({ id: 'v1', documentId: 'd1', profileId: 'p1', pageNo: 1, bbox: null, rawText: 'Total Cholesterol', markerCode: 'CHOL_TOTAL', valueOriginal: '182', unitOriginal: 'mg/dL', valueNormalised: 182, unitNormalised: 'mg/dL', refRangeText: null, refLow: null, refHigh: null, flag: null, origin: 'parser', status: 'pending', ...o });

describe('STORY-014 the spoken range of a value to check', () => {
  it.each([
    ['an upper limit', { refRangeText: '< 200', refHigh: 200 }, 'In range, report range < 200'],
    ['a lower limit with its unit', { refRangeText: '> 40 mg/dL', refLow: 40 }, 'In range, report range > 40 mg/dL'],
    ['"Upto"', { refRangeText: 'Upto 200', refHigh: 200 }, 'In range, report range Upto 200'],
    ['two limits', { refRangeText: '150 - 200', refLow: 150, refHigh: 200 }, 'In range, report range 150 to 200'],
    ['words, with a printed flag', { refRangeText: 'Desirable < 150', flag: 'H' }, 'High, report range Desirable < 150'],
  ] as const)('STORY-014 %s is said once', (_n, o, want) => {
    const m = readModel(t, val(o));
    const word = m.state === 'high' ? 'High' : 'In range';
    expect(readLabel(t, m, word)).toBe(`Total cholesterol 182 mg/dL, ${want}, unverified`);
  });
});
