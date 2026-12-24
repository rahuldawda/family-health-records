// STORY-114 / STORY-059 (security CV1): the database refuses a converted value with more than six decimals, so neither path may send one. Made-up values.
import { describe, expect, it } from 'vitest';
import { markerDictionary } from '../src/markers/index.ts';
import { allowedUnits, answerPatch } from '../src/review/answer.ts';
import { checkCorrection, startFields } from '../src/corrections/check.ts';

const decimals = (n: number): number => { const [mantissa, exp = '0'] = String(n).split('e'); return Math.max(0, (mantissa!.split('.')[1]?.length ?? 0) - Number(exp)); };
const sent = (markerCode: string, value: string, unit: string): number | null => { const n = answerPatch('unreadable', { markerCode, value, unit })?.value_normalised; return typeof n === 'number' ? n : null; };

describe('STORY-114 a converted value has at most six decimals', () => {
  it('STORY-114 creatinine 0.85 umol/L: a correction', () => {
    const now = { markerCode: 'CREAT', value: '9', unit: 'umol/L' };
    const r = checkCorrection(now, { ...startFields(now), value: '0.85' });
    expect(r.ok && r.body.p_value_normalised).toBe(0.009615);
  });
  it('STORY-059 creatinine 0.85 umol/L: an answer in "Values to check"', () => {
    expect(sent('CREAT', '0.85', 'umol/L')).toBe(0.009615);
  });
  it('STORY-114 every conversion in the dictionary, with typical values', () => {
    const long: string[] = [];
    let walked = 0;
    for (const e of markerDictionary.entries) for (const unit of allowedUnits(e.code)) for (const value of ['0.85', '5.4', '97.3', '142']) {
      const n = sent(e.code, value, unit);
      if (n === null) continue;
      walked += 1;
      if (decimals(n) > 6) long.push(`${e.code} ${value} ${unit} -> ${n}`);
    }
    expect(walked).toBeGreaterThan(500);
    expect(long).toEqual([]);
  });
});
