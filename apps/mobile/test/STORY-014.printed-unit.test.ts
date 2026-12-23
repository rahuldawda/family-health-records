// STORY-014 AC-1: the read-as block compares and names the range in the unit the report printed, not in the converted unit (clinical ruling, 23 Dec 2026). Synthetic numbers.
import { describe, expect, it } from 'vitest';
import type { ReviewValue } from '@fhr/core';
import { readLabel, readModel } from '../src/review/words.ts';

const t = ((key: string, o?: Record<string, unknown>) => `${key}${o ? ` ${JSON.stringify(o)}` : ''}`) as unknown as Parameters<typeof readModel>[0];
const val = (o: Partial<ReviewValue> = {}): ReviewValue => ({
  id: 'v1', documentId: 'd1', profileId: 'p1', pageNo: 1, bbox: null, rawText: 'LDL Cholesterol', markerCode: 'LDL_C', valueOriginal: '3.7', unitOriginal: 'mmol/L',
  valueNormalised: 143.1, unitNormalised: 'mg/dL', refRangeText: '1.0 - 4.1', refLow: 1, refHigh: 4.1, flag: null, origin: 'parser', status: 'pending', ...o,
});

describe('STORY-014 AC-1 value and range in the printed unit', () => {
  it('STORY-014 AC-1 3.7 mmol/L with the range 1.0 to 4.1 is in range, and both are named in mmol/L', () => {
    const m = readModel(t, val());
    expect(m).toMatchObject({ value: '3.7', unit: 'mmol/L', state: 'in_range', low: '1', high: '4.1' });
    expect(m.range).toContain('"unit":"mmol/L"');
    expect(`${m.range} ${readLabel(t, m, 'In range')}`).not.toContain('mg/dL');
  });
  it('STORY-014 AC-1 the same value above the printed range is high', () => { expect(readModel(t, val({ valueOriginal: '4.4', valueNormalised: 170.1 })).state).toBe('high'); });
  it('STORY-014 AC-1 a number that is not plain leaves the status open instead of using the converted number', () => {
    expect(readModel(t, val({ valueOriginal: '<1.5' })).state).toBe('no_range'); // cannot be judged against 1.0 to 4.1; a certain one is (core STORY-026.dev-censored-values)
  });
});
