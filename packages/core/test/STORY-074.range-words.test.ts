// STORY-074 (qa-lead; SIGNED-VALUES.md 247b2f73 section 1, clinical ruling): "below N" and "less than N" are an upper limit, "above N" and "more than N" a lower limit, when the whole range text is
// that phrase with an optional unit. All four are strict. "Up to N" stays inclusive. Both the status rule and the parser. Synthetic values only.
import { describe, expect, it } from 'vitest';
import { parsePage } from '../src/extraction/parse.ts';
import { printedStatus } from '../src/insights/printed-status.ts';
import { cells, pageOf } from './helpers/page.ts';

const judge = (value: string, refText: string, side: 'high' | 'low') => printedStatus({ flag: null, valueOriginal: value, refLow: side === 'low' ? 40 : null, refHigh: side === 'high' ? 40 : null, refText });

describe('STORY-074 range words are strict limits', () => {
  it.each(['below 40', 'less than 40', 'Below 40 mg/dL', 'Less than 40 mg/dL'])('STORY-074 "%s": 40 is High, 39 is In range', (text) => {
    expect(judge('40', text, 'high')).toBe('high');
    expect(judge('39', text, 'high')).toBe('in_range');
  });
  it.each(['above 40', 'more than 40', 'Above 40 mg/dL', 'More than 40 mg/dL'])('STORY-074 "%s": 40 is Low, 41 is In range', (text) => {
    expect(judge('40', text, 'low')).toBe('low');
    expect(judge('41', text, 'low')).toBe('in_range');
  });
  it('STORY-074 "up to 40" stays inclusive', () => {
    expect(judge('40', 'up to 40', 'high')).toBe('in_range');
    expect(judge('41', 'up to 40', 'high')).toBe('high');
  });
  it('STORY-074 a signed result against these words is judged when certain', () => {
    expect(judge('<40', 'below 40', 'high')).toBe('in_range');
    expect(judge('>40', 'more than 40', 'low')).toBe('in_range');
    expect(judge('>40', 'below 40', 'high')).toBe('high');
  });
});

describe('STORY-074 the parser stores the limit', () => {
  const parsed = (range: string) => parsePage(pageOf([cells('LDL Cholesterol', '136', 'mg/dL', range)]))[0];
  it.each([['below 100', null, 100], ['less than 100', null, 100], ['Below 100 mg/dL', null, 100], ['above 40', 40, null], ['more than 40', 40, null]])('STORY-074 "%s"', (text, low, high) => {
    expect(parsed(text)).toMatchObject({ ref_low: low, ref_high: high, ref_range_text: text });
  });
  it.each(['100 or less', 'below 100 for adults', 'Desirable below 100'])('STORY-074 "%s" is not the whole phrase: no limit is stored, while "below 100" stores one', (text) => {
    expect(parsed('below 100')?.ref_high).toBe(100);
    expect(parsed(text)?.ref_high ?? null).toBeNull();
  });
});
